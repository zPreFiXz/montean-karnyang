const fs = require("fs/promises");
const path = require("path");
const prisma = require("../config/prisma");
const { cloudinary, UPLOAD_FOLDER } = require("./cloudinaryImage");

// รูปอะไหล่อยู่บน Cloudinary แต่ละรูปใช้เวลาโหลดผ่านเน็ตร้าน 1-2 วินาที (ความหน่วง ไม่ใช่ขนาดไฟล์)
// เซิร์ฟเวอร์ในร้านเก็บสำเนาไว้ในดิสก์ มือถือโหลดผ่าน Wi-Fi ในร้านแทน เน็ตช้าหรือหลุดรูปที่เคยโหลดก็ยังขึ้น
// service worker ใช้ไม่ได้ เพราะเครื่องในร้านเปิดผ่าน http://192.168.x.x ซึ่งไม่ใช่ secure context
const CACHE_DIR = path.join(__dirname, "..", ".image-cache");

// รูปย่อบนการ์ด (ต้องตรงกับ THUMBNAIL_TRANSFORM ใน ItemImage) f_webp แทน f_auto
// เพราะสำเนาเดียวต้องใช้ได้ทุกเครื่อง f_auto ให้ไฟล์ต่างชนิดตามเบราว์เซอร์ที่ขอ
const THUMBNAIL_TRANSFORM = "c_fill,w_180,h_180,f_webp,q_auto";

// รับเฉพาะรูปในโฟลเดอร์ของระบบนี้ ต้นฉบับหรือรูปย่อแบบเดียว กันใช้เป็นตัวดึงลิงก์อะไรก็ได้
const IMAGE_PATH = new RegExp(
  `^(?:${THUMBNAIL_TRANSFORM}/)?v\\d+/${UPLOAD_FOLDER}/[\\w-]+\\.(?:jpg|jpeg|png|webp)$`,
);

const TYPES = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};
const contentTypeOf = (imagePath) =>
  imagePath.startsWith(`${THUMBNAIL_TRANSFORM}/`)
    ? "image/webp"
    : TYPES[path.extname(imagePath).toLowerCase()] ||
      "application/octet-stream";

const fileOf = (imagePath) =>
  path.join(CACHE_DIR, imagePath.replace(/[/,]/g, "_"));

// ขอรูปเดียวกันพร้อมกันหลายเครื่อง โหลดจาก Cloudinary รอบเดียว
const inFlight = new Map();

const download = async (imagePath) => {
  const url = `https://res.cloudinary.com/${cloudinary.config().cloud_name}/image/upload/${imagePath}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) {
    const error = new Error(`Cloudinary ${res.status}`);
    error.status = res.status === 404 ? 404 : 502;
    throw error;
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

const loadImage = async (imagePath) => {
  try {
    return await fs.readFile(fileOf(imagePath));
  } catch {
    if (!inFlight.has(imagePath)) {
      inFlight.set(
        imagePath,
        download(imagePath).finally(() => inFlight.delete(imagePath)),
      );
    }
    return inFlight.get(imagePath);
  }
};

// GET /img/<ส่วนหลัง /upload/ ของลิงก์ Cloudinary>
const serveCachedImage = async (req, res) => {
  const imagePath = req.path.replace(/^\//, "");
  if (!IMAGE_PATH.test(imagePath)) {
    return res.status(404).json({ message: "ไม่พบรูปภาพ" });
  }
  try {
    const data = await loadImage(imagePath);
    // ลิงก์มีเลขเวอร์ชัน เปลี่ยนรูปแล้วลิงก์ก็เปลี่ยน จึงให้เบราว์เซอร์จำได้ยาว
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.type(contentTypeOf(imagePath)).send(data);
  } catch (error) {
    res.status(error.status || 502).json({ message: "โหลดรูปภาพไม่สำเร็จ" });
  }
};

// โหลดรูปย่อของทุกรายการเก็บไว้ตอนเปิดเซิร์ฟเวอร์ (ทั้งร้านราว 2 MB) เปิดหน้าสต็อกครั้งแรกรูปก็ขึ้นทันที
// ทำเบื้องหลังทีละไม่กี่รูป ไม่ถ่วงการเปิดเซิร์ฟเวอร์ ไม่มีเน็ตก็แค่ข้ามไป
const warmThumbnails = async () => {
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
  const paths = [...parts, ...services]
    .map(({ secureUrl }) => secureUrl.split("/image/upload/")[1])
    .filter(Boolean)
    .map((rest) => `${THUMBNAIL_TRANSFORM}/${rest}`)
    .filter((imagePath) => IMAGE_PATH.test(imagePath));

  let fetched = 0;
  const queue = [...paths];
  const worker = async () => {
    while (queue.length) {
      const imagePath = queue.shift();
      try {
        await fs.access(fileOf(imagePath));
      } catch {
        try {
          await loadImage(imagePath);
          fetched += 1;
        } catch {
          // ไม่มีเน็ตหรือรูปถูกลบ ข้ามไป มีคนเปิดดูเมื่อไหร่ค่อยลองใหม่
        }
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  if (fetched) console.log(`Cached ${fetched} item thumbnails`);
};

module.exports = { serveCachedImage, warmThumbnails, _test: { IMAGE_PATH } };
