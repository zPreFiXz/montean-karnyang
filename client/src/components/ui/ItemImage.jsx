import { useState } from "react";
import { localImageOf } from "@/utils/image";

// รูปที่ถูกลบออกจาก Cloudinary ไปแล้วจะขึ้นเป็นรูปเสีย จึงสลับไปใช้ไอคอนแทนเหมือนรายการที่ไม่มีรูป
// thumbnail = รูปในการ์ดรายการ ไม่ใช่รูปขยายในหน้าต่างรายละเอียด
const ItemImage = ({ src, alt, className, fallback = null, thumbnail }) => {
  const [failedSrc, setFailedSrc] = useState(null);
  const [loadedSrc, setLoadedSrc] = useState(null);

  if (!src || failedSrc === src) return fallback;

  // รูปเต็มเปิดครั้งแรกต้องรอโหลด ระหว่างนั้นโชว์รูปย่อที่การ์ดโหลดไว้แล้วแทนช่องขาว
  const placeholder =
    !thumbnail && loadedSrc !== src
      ? {
          backgroundImage: `url("${localImageOf(src, true)}")`,
          backgroundSize: "contain",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }
      : undefined;

  return (
    <img
      src={localImageOf(src, thumbnail)}
      alt={alt}
      className={className}
      style={placeholder}
      // รายการยาวหลายร้อยการ์ด โหลดเฉพาะรูปที่ใกล้จะเลื่อนถึง
      loading="lazy"
      decoding="async"
      onLoad={() => setLoadedSrc(src)}
      onError={() => setFailedSrc(src)}
    />
  );
};

export default ItemImage;
