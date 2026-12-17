// ขนาดในชื่อ เช่น "(12L) ชุดน้ำมันเครื่อง", "น้ำมันเครื่อง (6+3/9L)" เอาตัวเลขที่ติด L ตัวท้าย
const SIZE_PATTERN = /(\d+(?:\.\d+)?)\s*L\s*\)/i;
// ชื่อมีคำว่าน้ำมันเครื่องแต่ไม่ใช่ตัวน้ำมัน
const NOT_OIL_PATTERN = /กรอง|น็อต|โอริง|แหวน|ฟลัชชิ่ง/;

// ลิตรน้ำมันเครื่องของบรรทัดในบิล ไม่ใช่น้ำมันเครื่องหรืออ่านขนาดไม่ได้ = 0
// ชุดน้ำมัน (oilLiters) คิดตามลิตรต่อชุด, ขายเป็นลิตร (น้ำมันขวดลิตรลงบิลเป็น "น้ำมันเครื่อง") คิดตามจำนวน
const engineOilLitersOf = ({
  itemName,
  itemUnit,
  quantity,
  part,
  serviceId,
}) => {
  if (serviceId) return 0;
  const qty = Number(quantity) || 0;
  if (part?.oilLiters) return qty * Number(part.oilLiters);
  const name = itemName || part?.name || "";
  if (!name.includes("น้ำมันเครื่อง") || NOT_OIL_PATTERN.test(name)) return 0;
  if ((itemUnit || part?.unit) === "ลิตร") return qty;
  const size = SIZE_PATTERN.exec(name);
  return size ? qty * Number(size[1]) : 0;
};

// บิลที่รวมแล้วไม่เกิน 1 ลิตรเป็นการเติม ไม่ใช่เปลี่ยนถ่าย ไม่นับ
const MIN_CHANGE_LITERS = 1;

// items = บรรทัดของหลายบิล (ต้องมี repairId) ได้ช่วงลิตรต่อบิล { min, max, billCount }
const engineOilRangeOf = (items) => {
  const perBill = new Map();
  for (const item of items) {
    const liters = engineOilLitersOf(item);
    if (!liters) continue;
    perBill.set(item.repairId, (perBill.get(item.repairId) || 0) + liters);
  }
  const totals = [...perBill.values()].filter((l) => l > MIN_CHANGE_LITERS);
  if (totals.length === 0) return { min: null, max: null, billCount: 0 };
  return {
    min: Math.min(...totals),
    max: Math.max(...totals),
    billCount: totals.length,
  };
};

module.exports = { engineOilLitersOf, engineOilRangeOf };
