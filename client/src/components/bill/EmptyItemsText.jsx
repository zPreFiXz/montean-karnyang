// บิลที่เปิดไว้ก่อนแล้วค่อยเพิ่มรายการ แสดงแทนกล่องยอดรวม เพราะ "0 บาท" อ่านแล้วเหมือนงานฟรี
const EmptyItemsText = ({ className = "my-4" }) => (
  <p
    className={`text-subtle-light px-5 py-6 text-center text-xl md:text-[22px] ${className}`}
  >
    ไม่มีรายการซ่อม
  </p>
);

export default EmptyItemsText;
