// รหัสที่น่าจะพิมพ์ใส่ไว้แทนเพราะอะไหล่ไม่มีรหัส ตั้งเกณฑ์แคบไว้ รหัสสั้นของจริง (F-18, K-435, 3228) ต้องไม่โดน
export const suspiciousPartNumberReason = (partNumber) => {
  const code = String(partNumber || "").trim();
  if (/^MT-\d{4,}$/.test(code)) return null;
  const letters = code.replace(/[^A-Za-z0-9]/g, "");
  if (!letters) return "ไม่มีตัวอักษรหรือตัวเลข";
  if (/^x{3,}/i.test(letters)) return "ใช้ตัว X แทนรหัส";
  if (/^(.)\1+$/i.test(letters)) return "ตัวอักษรซ้ำกันทั้งหมด";
  if (/^MT-[A-Z]\d+$/i.test(code)) return "รหัสร้านแบบเก่า";
  if (letters.length <= 2) return "รหัสสั้นเกินไป";
  if (letters.length <= 4 && !/\d/.test(letters)) {
    return "รหัสสั้นและไม่มีตัวเลข";
  }
  return null;
};
