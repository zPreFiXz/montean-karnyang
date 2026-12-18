const fs = require("fs/promises");
const path = require("path");
const prisma = require("../config/prisma");
const { cloudinary, UPLOAD_FOLDER } = require("./cloudinaryImage");

// รูปอะไหล่อยู่บน Cloudinary แต่ละรูปใช้เวลาโหลดผ่านเน็ตร้าน 1-2 วินาที (ความหน่วง ไม่ใช่ขนาดไฟล์)
// เซิร์ฟเวอร์ในร้านเก็บสำเนาไว้ในดิสก์ มือถือโหลดผ่าน Wi-Fi ในร้านแทน เน็ตช้าหรือหลุดรูปที่เคยโหลดก็ยังขึ้น
// service worker ใช้ไม่ได้ เพราะเครื่องในร้านเปิดผ่าน http://192.168.x.x ซึ่งไม่ใช่ secure context
const CACHE_DIR = path.join(__dirname, "..", ".image-cache");

// ต้องตรงกับ client/src/utils/image.js — รูปย่อบนการ์ด กับรูปเต็มในหน้าต่าง (webp ~35 KB แทน JPG ต้นฉบับ ~300 KB)
// f_webp แทน f_auto เพราะสำเนาเดียวต้องใช้ได้ทุกเครื่อง f_auto ให้ไฟล์ต่างชนิดตามเบราว์เซอร์ที่ขอ
const THUMBNAIL_TRANSFORM = "c_fill,w_180,h_180,f_webp,q_auto";
const PREVIEW_TRANSFORM = "f_webp,q_auto";
const TRANSFORMS = [THUMBNAIL_TRANSFORM, PREVIEW_TRANSFORM];

// รับเฉพาะรูปในโฟลเดอร์ของระบบนี้ ต้นฉบับหรือแบบที่กำหนดไว้ กันใช้เป็นตัวดึงลิงก์อะไรก็ได้
const IMAGE_PATH = new RegExp(
  `^(?:(?:${TRANSFORMS.join("|")})/)?v\\d+/${UPLOAD_FOLDER}/[\\w-]+\\.(?:jpg|jpeg|png|webp)$`,
);

const TYPES = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};
const contentTypeOf = (imagePath) =>
  TRANSFORMS.some((transform) => imagePath.startsWith(`${transform}/`))
    ? "image/webp"
    : TYPES[path.extname(imagePath).toLowerCase()] ||
      "application/octet-stream";

const fileOf = (imagePath) =>
  path.join(CACHE_DIR, imagePath.replace(/[/,]/g, "_"));

// ขอรูปเดียวกันพร้อมกันหลายเครื่อง โหลดจาก Cloudinary รอบเดียว
const inFlight = new Map();

const cloudinaryUrlOf = (imagePath) =>
  `https://res.cloudinary.com/${cloudinary.config().cloud_name}/image/upload/${imagePath}`;

const download = async (imagePath) => {
  const res = await fetch(cloudinaryUrlOf(imagePath), {
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    throw Object.assign(new Error(`Cloudinary ${res.status}`), {
      status: res.status,
    });
  }
  const data = Buffer.from(await res.arrayBuffer());
  await fs.mkdir(CACHE_DIR, { recursive: true });
  // เขียนไฟล์ชั่วคราวแล้วค่อยเปลี่ยนชื่อ ไฟล์ที่เขียนค้างครึ่งเดียวจะไม่ถูกส่งไปเป็นรูปเสีย
  const file = fileOf(imagePath);
  const temp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(temp, data);
  await fs.rename(temp, file);
  return data;
};

const downloadOnce = (imagePath) => {
  if (!inFlight.has(imagePath)) {
    inFlight.set(
      imagePath,
      download(imagePath).finally(() => inFlight.delete(imagePath)),
    );
  }
  return inFlight.get(imagePath);
};

const readCached = (imagePath) =>
  fs.readFile(fileOf(imagePath)).catch(() => null);

// GET /img/<ส่วนหลัง /upload/ ของลิงก์ Cloudinary>
const serveCachedImage = async (req, res) => {
  const imagePath = req.path.replace(/^\//, "");
  if (!IMAGE_PATH.test(imagePath)) {
    return res.status(404).json({ message: "ไม่พบรูปภาพ" });
  }
  const data = await readCached(imagePath);
  if (data) {
    // ลิงก์มีเลขเวอร์ชัน เปลี่ยนรูปแล้วลิงก์ก็เปลี่ยน จึงให้เบราว์เซอร์จำได้ยาว
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    return res.type(contentTypeOf(imagePath)).send(data);
  }
  // ยังไม่มีสำเนา: ให้เบราว์เซอร์โหลดจาก Cloudinary เองเลย (HTTP/2 โหลดหลายรูปพร้อมกันได้)
  // ถ้ารอเซิร์ฟเวอร์ดึงทีละรูป คำขอค้างกิน connection ที่เบราว์เซอร์เปิดได้แค่ 6 เส้น รูปอื่นและ API ต้องต่อคิว
  // no-store ให้ครั้งหน้ากลับมาถามเซิร์ฟเวอร์ ซึ่งตอนนั้นมีสำเนาแล้ว
  downloadOnce(imagePath).catch(() => {});
  res.set("Cache-Control", "no-store");
  return res.redirect(302, cloudinaryUrlOf(imagePath));
};

const pathsOf = (secureUrl, transforms) => {
  const rest = secureUrl?.split("/image/upload/")[1];
  if (!rest) return [];
  return transforms
    .map((transform) => `${transform}/${rest}`)
    .filter((imagePath) => IMAGE_PATH.test(imagePath));
};

// ดึงเก็บไว้ทีละไม่กี่รูป ไม่มีเน็ตหรือรูปถูกลบก็ข้ามไป มีคนเปิดดูเมื่อไหร่ค่อยลองใหม่
const fetchMissing = async (paths) => {
  let fetched = 0;
  const queue = [...paths];
  const worker = async () => {
    while (queue.length) {
      const imagePath = queue.shift();
      try {
        await fs.access(fileOf(imagePath));
      } catch {
        try {
          await downloadOnce(imagePath);
          fetched += 1;
        } catch {
          // ข้าม
        }
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return fetched;
};

// รูปที่ไม่มีบน Cloudinary แล้ว (404) มีสำเนาในเครื่องถือว่ายังใช้ได้ เน็ตหลุดไม่นับว่าหาย
const isImageGone = async (secureUrl) => {
  const [imagePath] = pathsOf(secureUrl, [PREVIEW_TRANSFORM]);
  if (!imagePath) return false;
  try {
    await fs.access(fileOf(imagePath));
    return false;
  } catch {
    try {
      await downloadOnce(imagePath);
      return false;
    } catch (error) {
      return error.status === 404;
    }
  }
};

// [{ secureUrl, ... }] → รายการที่รูปหาย ตรวจทีละไม่กี่รูป รูปที่มีสำเนาแล้วไม่ต้องถาม Cloudinary
const filterGoneImages = async (items) => {
  const gone = [];
  const queue = [...items];
  const worker = async () => {
    while (queue.length) {
      const item = queue.shift();
      if (await isImageGone(item.secureUrl)) gone.push(item);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return gone;
};

// รูปที่เพิ่งอัปโหลด เก็บสำเนาทันที ไม่ต้องรอเปิดเซิร์ฟเวอร์ใหม่
const cacheImage = (secureUrl) =>
  fetchMissing(pathsOf(secureUrl, TRANSFORMS)).catch(() => {});

// เก็บสำเนาทุกรายการตอนเปิดเซิร์ฟเวอร์ (รูปย่อทั้งร้านราว 2 MB รูปเต็มราว 20 MB) เปิดหน้าไหนรูปก็ขึ้นทันที
// รูปย่อก่อนเพราะหน้ารายการเห็นก่อน ทำเบื้องหลัง ไม่ถ่วงการเปิดเซิร์ฟเวอร์
const warmImageCache = async () => {
  const [parts, services] = await Promise.all([
    prisma.part.findMany({
      where: { secureUrl: { not: null } },
      select: { secureUrl: true },
    }),
    prisma.service.findMany({
      where: { secureUrl: { not: null } },
      select: { secureUrl: true },
    }),
  ]);
  const urls = [...parts, ...services].map(({ secureUrl }) => secureUrl);

  for (const transform of TRANSFORMS) {
    const fetched = await fetchMissing(
      urls.flatMap((url) => pathsOf(url, [transform])),
    );
    if (fetched) console.log(`Cached ${fetched} item images (${transform})`);
  }
};

module.exports = {
  serveCachedImage,
  warmImageCache,
  cacheImage,
  filterGoneImages,
  _test: { IMAGE_PATH },
};
