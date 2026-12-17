import { useState } from "react";
import { localImageOf } from "@/utils/image";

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
