// ต่างกันไม่เกิน 1% ถือว่าจัตุรัส (รูปที่ครอบตัดมือมักคลาดไม่กี่พิกเซล)
export const isSquareSize = (width, height) =>
  Math.abs(width - height) / Math.max(width, height) <= 0.01;

const loadImage = (url) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });

export const imageSizeOf = async (url) => {
  const image = await loadImage(url);
  return { width: image.naturalWidth, height: image.naturalHeight };
};

// ทุกรูปที่ส่งขึ้นเซิร์ฟเวอร์เป็น 720x720 เป๊ะ รูปเล็กกว่านี้ถูกขยายขึ้น แสดงบนจอเล็กกว่า 720 อยู่แล้วจึงไม่เห็นต่าง
const IMAGE_SIDE = 720;
const JPEG_QUALITY = 0.92;

// area = พิกัดบนรูปจริง ({ x, y, width }) เลยขอบรูปได้ (ค่าติดลบ) ส่วนที่เกินเป็นพื้นขาว
const drawSquare = (image, area) => {
  const scale = IMAGE_SIDE / area.width;
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_SIDE;
  canvas.height = IMAGE_SIDE;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, IMAGE_SIDE, IMAGE_SIDE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    image,
    -area.x * scale,
    -area.y * scale,
    image.naturalWidth * scale,
    image.naturalHeight * scale,
  );
  return canvas;
};

// area มาจาก react-easy-crop
export const cropToSquareFile = async ({ file, url }, area) => {
  const canvas = drawSquare(await loadImage(url), area);
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
  );
  const name = file.name.replace(/\.[^.]+$/, "") || "image";
  return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
};

const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

// base64 ขนาด 720x720 สำหรับอัปโหลด รูปที่คลาดจากจัตุรัสเล็กน้อยตัดส่วนเกินตรงกลางออก
// รูปที่ครอบตัดมาแล้วเป็น JPEG 720x720 อยู่แล้ว ส่งไฟล์เดิม ไม่บีบอัดซ้ำสองรอบ
export const toUploadImage = async (file) => {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const { naturalWidth: width, naturalHeight: height } = image;
    if (
      width === IMAGE_SIDE &&
      height === IMAGE_SIDE &&
      file.type === "image/jpeg"
    ) {
      return await readAsDataUrl(file);
    }
    const side = Math.min(width, height);
    return drawSquare(image, {
      x: (width - side) / 2,
      y: (height - side) / 2,
      width: side,
    }).toDataURL("image/jpeg", JPEG_QUALITY);
  } finally {
    URL.revokeObjectURL(url);
  }
};

// ต้องตรงกับ THUMBNAIL_TRANSFORM / PREVIEW_TRANSFORM ใน server/utils/imageCache.js
// รูปย่อ 180px ในการ์ด (เผื่อจอความละเอียด 3 เท่า), รูปเต็มเป็น webp ขนาดเดิม 720px (~35 KB แทนต้นฉบับ JPG ~300 KB)
const THUMBNAIL_TRANSFORM = "c_fill,w_180,h_180,f_webp,q_auto";
const PREVIEW_TRANSFORM = "f_webp,q_auto";

// รูปจาก Cloudinary โหลดผ่านเซิร์ฟเวอร์ในร้าน (/img เก็บสำเนาไว้) ลิงก์อื่น (blob: ตอนเลือกรูปใหม่) ใช้ตามเดิม
export const localImageOf = (src, thumbnail) => {
  const rest = src.includes("res.cloudinary.com")
    ? src.split("/image/upload/")[1]
    : null;
  if (!rest) return src;
  return `/img/${thumbnail ? THUMBNAIL_TRANSFORM : PREVIEW_TRANSFORM}/${rest}`;
};
