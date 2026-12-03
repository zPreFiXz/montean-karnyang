import { useState } from "react";

// รูปต้นฉบับใหญ่หลายร้อย KB ต่อรูป กรอบ 60px ในรายการขอรูปย่อแทน (เผื่อจอความละเอียด 3 เท่า)
// (ต้องตรงกับ THUMBNAIL_TRANSFORM ใน server/utils/imageCache.js)
const THUMBNAIL_TRANSFORM = "c_fill,w_180,h_180,f_webp,q_auto";

// รูปจาก Cloudinary โหลดผ่านเซิร์ฟเวอร์ในร้าน (/img เก็บสำเนาไว้) เร็วกว่าวิ่งออกเน็ตทุกรูป เน็ตหลุดก็ยังขึ้น
// ลิงก์อื่น (blob: ตอนเลือกรูปใหม่) ใช้ตามเดิม
const localImageOf = (src, thumbnail) => {
  const rest = src.includes("res.cloudinary.com")
    ? src.split("/image/upload/")[1]
    : null;
  if (!rest) return src;
  return `/img/${thumbnail ? `${THUMBNAIL_TRANSFORM}/` : ""}${rest}`;
};

// รูปที่ถูกลบออกจาก Cloudinary ไปแล้วจะขึ้นเป็นรูปเสีย จึงสลับไปใช้ไอคอนแทนเหมือนรายการที่ไม่มีรูป
// thumbnail = รูปในการ์ดรายการ ไม่ใช่รูปขยายในหน้าต่างรายละเอียด
const ItemImage = ({ src, alt, className, fallback = null, thumbnail }) => {
  const [failedSrc, setFailedSrc] = useState(null);

  if (!src || failedSrc === src) return fallback;

  return (
    <img
      src={localImageOf(src, thumbnail)}
      alt={alt}
      className={className}
      // รายการยาวหลายร้อยการ์ด โหลดเฉพาะรูปที่ใกล้จะเลื่อนถึง
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(src)}
    />
  );
};

export default ItemImage;
