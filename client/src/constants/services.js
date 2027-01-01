// อ้างด้วยชื่อ ไม่ใช่ id เพราะ id ของแต่ละเครื่องไม่ตรงกัน
export const DEFAULT_LABOR_SERVICE_NAME = "ค่าแรง";

// บริการหลายรายการที่ตั้งกลุ่มเดียวกันไว้ (ช่องกลุ่มในฟอร์มบริการ) ตอนลงบิลรวมเป็นการ์ดหลักใบเดียว
// กดแล้วเลือกรายการในหน้าต่างของกลุ่ม ค่าแรงตัวกลาง (ชื่อ "ค่าแรง" เฉยๆ) คือแบบกรอกราคาเอง
export const serviceFamilyOf = (item) =>
  item?.type === "service" ? String(item.groupName || "").trim() || null : null;
export const isDefaultLaborItem = (item) =>
  item?.type === "service" && item.name === DEFAULT_LABOR_SERVICE_NAME;

// อะไหล่ที่ซื้อมาใช้เลย ไม่มีในคลัง ใช้รายการนี้แล้วพิมพ์ชื่อทับ
export const PART_PLACEHOLDER_SERVICE_NAME = "อะไหล่อื่นๆ";

export const SERVICE_PLACEHOLDER_SERVICE_NAME = "บริการอื่นๆ";

export const PLACEHOLDER_SERVICE_NAMES = [
  DEFAULT_LABOR_SERVICE_NAME,
  SERVICE_PLACEHOLDER_SERVICE_NAME,
  PART_PLACEHOLDER_SERVICE_NAME,
];

// ชื่อของรายการในฟอร์มที่ยังไม่ได้บันทึก บรรทัดในบิลที่บันทึกแล้ว (มีช่อง service เสมอ) ชื่ออาจถูกพิมพ์ทับ จึงไม่นับ
const formItemName = (item) =>
  item?.partNumber || item?.service !== undefined ? undefined : item?.name;

// ชื่อบนบรรทัดถูกพิมพ์ทับได้ จึงดูจากธงที่ติดตอนลงบิลหรือชื่อบริการต้นทาง
export const isPartPlaceholderItem = (item) =>
  !!item?.isPartLine ||
  item?.service?.name === PART_PLACEHOLDER_SERVICE_NAME ||
  formItemName(item) === PART_PLACEHOLDER_SERVICE_NAME;

// เก็บเป็นบริการเพราะไม่นับสต็อกและระบบของแถมหาจากบริการ แต่หน้าจอเรียกว่าอะไหล่
// "เปลี่ยนจุ๊บลม" กับ "อัดจาระบี" ไม่อยู่ในนี้ เพราะเป็นค่าแรง (ต้องตรงกับ report.js ฝั่งเซิร์ฟเวอร์)
export const PART_LIKE_SERVICE_NAMES = ["จุ๊บลม", "จาระบี"];

export const canHaveServiceImage = (name) =>
  PART_LIKE_SERVICE_NAMES.includes(String(name || "").trim());

// ใช้ตัดสินหน้าตาอย่างเดียว ต่างจาก isPartPlaceholderItem ที่ใช้จัดกลุ่มด้วย
export const isPartLikeItem = (item) =>
  isPartPlaceholderItem(item) ||
  PART_LIKE_SERVICE_NAMES.includes(item?.service?.name) ||
  PART_LIKE_SERVICE_NAMES.includes(formItemName(item));

// เรียงตามลำดับในบิล เครื่องไหนไม่มีก็ข้ามไป
export const SUSPENSION_DEFAULT_SERVICE_NAMES = [
  DEFAULT_LABOR_SERVICE_NAME,
  "ตั้งศูนย์",
];

// ราคาติดลบ ยอดรวมจึงบวกกันตรงๆ ได้ ไม่ต้องมีช่องส่วนลดแยก
export const DISCOUNT_SERVICE_NAME = "ส่วนลด";
// รับยางเก่าลูกค้ามาหักราคา ทำงานแบบส่วนลด (ต้องตรงกับ DISCOUNT_SERVICE_NAMES ฝั่งเซิร์ฟเวอร์)
export const TRADE_IN_SERVICE_NAME = "เทิร์นยางเก่า";
export const DISCOUNT_SERVICE_NAMES = [
  DISCOUNT_SERVICE_NAME,
  TRADE_IN_SERVICE_NAME,
];

// แก้ชื่อได้ จึงดูจากธงหรือชื่อบริการต้นทางเหมือน isPartPlaceholderItem
export const isTradeInItem = (item) =>
  !!item?.isTradeInLine ||
  item?.service?.name === TRADE_IN_SERVICE_NAME ||
  formItemName(item) === TRADE_IN_SERVICE_NAME;

export const isDiscountItem = (item) =>
  !!item?.isDiscountLine ||
  DISCOUNT_SERVICE_NAMES.includes(item?.service?.name) ||
  DISCOUNT_SERVICE_NAMES.includes(formItemName(item)) ||
  // ราคาติดลบมีแต่ส่วนลดเท่านั้น ใช้เป็นตาข่ายรองรับบรรทัดที่ถูกเปลี่ยนชื่อ
  // หรือร่างเก่าที่บันทึกไว้ก่อนระบบจะติดธงบอกชนิดบรรทัด
  Number(item?.sellingPrice ?? item?.unitPrice ?? 0) < 0;

export const SINGLE_QUANTITY_SERVICE_NAMES = [
  DEFAULT_LABOR_SERVICE_NAME,
  "ตั้งศูนย์",
  "สลับยาง+ถ่วงล้อ",
];

// ค่าแรงมักถูกพิมพ์ชื่อทับ จึงดูธงที่ติดตอนหยิบลงบิลหรือชื่อบริการต้นทางก่อนชื่อบนบรรทัด
export const isSingleQuantityItem = (item) =>
  !!item?.isSingleLine ||
  SINGLE_QUANTITY_SERVICE_NAMES.includes(item?.service?.name) ||
  SINGLE_QUANTITY_SERVICE_NAMES.includes(formItemName(item));

// รายการเปล่าที่พิมพ์ชื่อเองไม่มีหน่วยในคลัง จึงมีช่องพิมพ์หน่วยบนการ์ด
const TYPED_UNIT_SERVICE_NAMES = [
  PART_PLACEHOLDER_SERVICE_NAME,
  SERVICE_PLACEHOLDER_SERVICE_NAME,
];

export const hasTypedUnit = (item) =>
  !!item?.isTypedUnitLine ||
  TYPED_UNIT_SERVICE_NAMES.includes(item?.service?.name) ||
  TYPED_UNIT_SERVICE_NAMES.includes(formItemName(item));

// ใช้หน่วยที่พิมพ์ไว้ในบิลก่อน ไม่มีค่อยใช้หน่วยในคลังตอนนี้
// รายการเปล่าไม่ใช้หน่วยของตัวบริการ เพราะแต่ละบรรทัดเป็นของคนละอย่าง
export const lineUnit = (item) =>
  item?.unit ||
  item?.part?.unit ||
  (TYPED_UNIT_SERVICE_NAMES.includes(item?.service?.name)
    ? ""
    : item?.service?.unit) ||
  "";

export const isNoCategoryItem = (item) =>
  isPartPlaceholderItem(item) || isDiscountItem(item);

export const NO_CATEGORY_ORDER = [
  PART_PLACEHOLDER_SERVICE_NAME,
  DISCOUNT_SERVICE_NAME,
  TRADE_IN_SERVICE_NAME,
];

export const PER_SIDE_SERVICE_NAME = "ตั้งลูกปืนล้อ";

const serviceCollator = new Intl.Collator("th");

// ลำดับที่ร้านจัดไว้ (หน้าเรียงลำดับบริการ) บริการใหม่ได้ 999 ตกไปท้ายเรียงตามตัวอักษร
export const sortServices = (items = []) =>
  [...items].sort(
    (a, b) =>
      (a.sortOrder ?? 999) - (b.sortOrder ?? 999) ||
      serviceCollator.compare(a.name, b.name),
  );

// อ้างด้วยชื่อ เพราะรหัสของแต่ละเครื่องไม่ตรงกัน
export const TIRE_FREEBIE_NAMES = ["จุ๊บลม", "ถ่วงล้อ"];
export const TIRE_ALIGNMENT_FREEBIE_NAME = "ตั้งศูนย์";
// ตั้งศูนย์ฟรีจากยางสี่เส้นที่ค้างไว้ (ช่วงล่างหลวม) กับบรรทัดที่มาตั้งทีหลัง
// ป้ายในแอปกับใบเสร็จใช้คำเดียวกัน (ต้องตรงกับ receiptHtml.js)
export const ALIGNMENT_DEFERRED_NOTE = "ค้างตั้งศูนย์";
export const ALIGNMENT_REDEEMED_NOTE = "ฟรีจากยางใหม่ 4 เส้น";
export const alignmentNoteOf = (item) =>
  item?.alignmentDeferred
    ? ALIGNMENT_DEFERRED_NOTE
    : item?.alignmentFromRepairId
      ? ALIGNMENT_REDEEMED_NOTE
      : "";
export const ALIGNMENT_FREE_TIRE_COUNT = 4;
// ถ่วงล้อแถมได้มากสุดสองล้อ ต่อให้ซื้อยางสี่เส้น
export const MAX_FREE_BALANCING = 2;

export const freebieQuantityFor = (name, tireCount) => {
  if (name === TIRE_ALIGNMENT_FREEBIE_NAME) {
    return tireCount >= ALIGNMENT_FREE_TIRE_COUNT ? 1 : 0;
  }
  if (name === "ถ่วงล้อ") return Math.min(tireCount, MAX_FREE_BALANCING);
  return tireCount;
};
