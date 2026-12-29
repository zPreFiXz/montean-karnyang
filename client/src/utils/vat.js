import { formatDateWithWeekday } from "@/utils/formats";

// ต้องตรงกับ server/utils/vat.js
export const HEAD_OFFICE = "00000";

export const vatBreakdown = (total, rate) => {
  const totalSatang = Math.round(Number(total || 0) * 100);
  const rateBasis = Math.round(Number(rate || 0) * 100);
  const baseSatang = Math.round((totalSatang * 10000) / (10000 + rateBasis));
  return {
    baseAmount: baseSatang / 100,
    vatAmount: (totalSatang - baseSatang) / 100,
  };
};

export const isValidTaxId = (taxId) => {
  if (!/^\d{13}$/.test(String(taxId || ""))) return false;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(taxId[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(taxId[12]);
};

export const branchLabel = (code) =>
  !code || code === HEAD_OFFICE ? "สำนักงานใหญ่" : `สาขาที่ ${code}`;

// ภาษีซื้อใช้ได้ในเดือนที่ออกใบหรือภายใน 6 เดือนถัดไป
export const PURCHASE_TAX_CLAIM_MONTHS = 6;
export const taxMonthGap = (issuedKey, taxMonth) => {
  const [iy, im] = String(issuedKey || "")
    .split("-")
    .map(Number);
  const [ty, tm] = String(taxMonth || "")
    .split("-")
    .map(Number);
  return ty * 12 + tm - (iy * 12 + im);
};

// รวมเป็นสตางค์ก่อน ทศนิยมจะไม่เพี้ยน
export const satangSum = (rows, key) =>
  rows.reduce((total, row) => total + Math.round(row[key] * 100), 0) / 100;

// จัดกลุ่มตามวันที่ใบ หัวกลุ่มเป็นวันเต็มแบบหน้ารายงานยอดขาย
export const groupByDay = (rows, key) =>
  rows.reduce((groups, row) => {
    const day = formatDateWithWeekday(row[key]);
    (groups[day] ||= []).push(row);
    return groups;
  }, {});
