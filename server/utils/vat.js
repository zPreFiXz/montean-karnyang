const crypto = require("crypto");

const HEAD_OFFICE = "00000";

// ราคาในร้านรวมภาษีแล้ว ถอดภาษีจากยอดทั้งบิลครั้งเดียว ปัดที่สตางค์ แล้วภาษี = ยอด - มูลค่า ผลรวมจะตรงยอดเสมอ
// (ต้องตรงกับ vatBreakdown ใน client/src/utils/vat.js)
const vatBreakdown = (total, rate) => {
  const totalSatang = Math.round(Number(total || 0) * 100);
  const rateBasis = Math.round(Number(rate || 0) * 100);
  const baseSatang = Math.round((totalSatang * 10000) / (10000 + rateBasis));
  return {
    baseAmount: baseSatang / 100,
    vatAmount: (totalSatang - baseSatang) / 100,
  };
};

// หลักที่ 13 ของเลขประจำตัวผู้เสียภาษีเป็นเลขตรวจสอบ (ต้องตรงกับ isValidTaxId ฝั่งหน้าเว็บ)
const isValidTaxId = (taxId) => {
  if (!/^\d{13}$/.test(String(taxId || ""))) return false;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(taxId[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(taxId[12]);
};

// (ต้องตรงกับ branchLabel ฝั่งหน้าเว็บ)
const branchLabel = (code) =>
  !code || code === HEAD_OFFICE ? "สำนักงานใหญ่" : `สาขาที่ ${code}`;

// วันที่ตามเวลาไทย YYYY-MM-DD
const thaiDateKey = (date) =>
  new Date(new Date(date).getTime() + 7 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

// คอลัมน์ DATE อ่านออกมาเป็นเที่ยงคืน UTC ของวันนั้น
const startKeyOf = (setting) =>
  setting?.startDate
    ? new Date(setting.startDate).toISOString().slice(0, 10)
    : null;

// ขายหลังวันจดต้องออกใบกำกับภาษี บิลที่รับเงินไปก่อนวันจดเป็นใบเสร็จแบบเดิม
const vatAppliesTo = (setting, repair, now = new Date()) => {
  const startKey = startKeyOf(setting);
  if (!startKey || thaiDateKey(now) < startKey) return false;
  if (repair?.paidAt && thaiDateKey(repair.paidAt) < startKey) return false;
  return true;
};

// สิ่งที่พิมพ์อยู่บนใบ เปลี่ยนเมื่อไหร่ใบที่ลูกค้าถืออยู่ไม่ตรงกับบิลแล้ว ต้องยกเลิกแล้วออกใบใหม่
const taxContentHash = (repair) => {
  const plate = repair.vehicle?.licensePlate;
  const model = repair.vehicle?.vehicleModel;
  const customer = repair.customer;
  const content = {
    total: Number(repair.totalPrice || 0),
    deposit: Number(repair.depositAmount || 0),
    type: repair.type,
    customer: customer
      ? [
          customer.name || "",
          customer.address || "",
          customer.taxId || "",
          customer.taxId ? customer.branchCode || HEAD_OFFICE : "",
          customer.phoneNumber || "",
        ]
      : null,
    vehicle: repair.vehicle
      ? [
          plate?.plateNumber || "",
          plate?.province || "",
          model?.brand || "",
          model?.model || "",
          repair.vehicle.fleetNo || "",
        ]
      : null,
    items: [...(repair.repairItems || [])]
      .sort((a, b) => a.id - b.id)
      .map((item) => [
        item.itemName,
        Number(item.quantity),
        Number(item.unitPrice),
        item.itemUnit || "",
        item.side || "",
        item.partId || null,
        item.serviceId || null,
      ]),
  };
  return crypto
    .createHash("sha1")
    .update(JSON.stringify(content))
    .digest("hex");
};

const getVatSetting = async (db) =>
  (await db.vatSetting.findUnique({ where: { id: 1 } })) || {
    startDate: null,
    rate: 7,
    abbreviatedEnabled: false,
  };

// เดือนภาษีตามเวลาไทย month = "2027-01" (ไม่ถูกรูปแบบ = null)
const thaiMonthRange = (month) => {
  const match = /^(\d{4})-(\d{2})$/.exec(String(month || ""));
  if (!match) return null;
  const [, year, mon] = match.map(Number);
  const offset = 7 * 60 * 60 * 1000;
  return {
    from: new Date(Date.UTC(year, mon - 1, 1) - offset),
    to: new Date(Date.UTC(year, mon, 1) - offset),
  };
};

// ภาษีซื้อใช้ได้ในเดือนที่ออกใบหรือภายใน 6 เดือนถัดไป (ต้องตรงกับ taxMonthGap ฝั่งหน้าเว็บ)
const PURCHASE_TAX_CLAIM_MONTHS = 6;
const taxMonthGap = (issuedKey, taxMonth) => {
  const [iy, im] = String(issuedKey || "")
    .split("-")
    .map(Number);
  const [ty, tm] = String(taxMonth || "")
    .split("-")
    .map(Number);
  return ty * 12 + tm - (iy * 12 + im);
};

module.exports = {
  HEAD_OFFICE,
  thaiMonthRange,
  PURCHASE_TAX_CLAIM_MONTHS,
  taxMonthGap,
  vatBreakdown,
  isValidTaxId,
  branchLabel,
  thaiDateKey,
  startKeyOf,
  vatAppliesTo,
  taxContentHash,
  getVatSetting,
};
