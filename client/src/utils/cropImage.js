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

// ขนาดเดียวกับที่ resizeImage ย่อก่อนส่ง ทุกรูปจึงได้ 720x720 เท่ากัน resizeImage ไม่ต้องย่อซ้ำ
// รูปเล็กกว่านี้ถูกขยายขึ้นมา แสดงบนจอเล็กกว่า 720 อยู่แล้ว จึงไม่เห็นต่าง
const SIDE = 720;

// area = พิกัดบนรูปจริงจาก react-easy-crop ซูมออกแล้วกรอบเลยขอบรูปได้ (ค่าติดลบ) ส่วนที่เกินเป็นพื้นขาว
export const cropToSquareFile = async ({ file, url }, area) => {
  const image = await loadImage(url);
  const side = SIDE;
  const scale = side / area.width;

  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, side, side);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    image,
    -area.x * scale,
    -area.y * scale,
    image.naturalWidth * scale,
    image.naturalHeight * scale,
  );

  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.92),
  );
  const name = file.name.replace(/\.[^.]+$/, "") || "image";
  return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
};
