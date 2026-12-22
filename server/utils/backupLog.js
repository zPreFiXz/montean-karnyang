// หัววันบอกวันที่แล้ว แต่ละบรรทัดมีแค่เวลา เช่น "21:34:49 สำรองข้อมูลสำเร็จ ..."
const lineOf = (message, now = new Date()) =>
  `${now.toLocaleTimeString("th-TH")} ${message}\n`;

const isSameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

// lastWrittenAt = เวลาที่เขียน log ครั้งล่าสุด (null = ยังไม่มีไฟล์)
// คนละวันกับตอนนี้ = เพิ่งขึ้นวันใหม่ คั่นด้วยบรรทัดว่างและหัววัน (เดือนเต็ม) ไฟล์ใหม่ไม่ต้องมีบรรทัดว่างนำหน้า
const dayHeaderFor = (lastWrittenAt, now = new Date()) => {
  if (lastWrittenAt && isSameDay(lastWrittenAt, now)) return "";
  const title = now.toLocaleDateString("th-TH", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return `${lastWrittenAt ? "\n" : ""}----- ${title} -----\n`;
};

module.exports = { dayHeaderFor, lineOf };
