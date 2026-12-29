// ตรรกะชุดนี้ต้องตรงกับ server/utils/receiptHtml.js ที่ใช้พิมพ์จริง
import { formatDate, formatQuantity, formatPlate } from "@/utils/formats";
import { getDisplayBrand, isSaleRepair } from "@/utils/repairDisplay";
import { getPartType, isPerSide } from "@/utils/suspension";
import { splitSuspensionBlocks } from "@/utils/repairItemGroups";
import { getOilSize, ALL_OIL_USES, oilUseLineName } from "@/utils/oil";
import { VEHICLE_COMPATIBLE_CATEGORIES } from "@/constants/categories";
import {
  alignmentNoteOf,
  DEFAULT_LABOR_SERVICE_NAME,
  isDiscountItem,
  isSingleQuantityItem,
  lineUnit,
} from "@/constants/services";
import { branchLabel } from "@/utils/vat";

export const SHOP = {
  name: "ร้านมณเฑียรการยาง",
  address: "543 หมู่ที่ 5 ตำบลน้ำอ้อม อำเภอกันทรลักษ์ จังหวัดศรีสะเกษ 33110",
  phone: "โทร. 089-849-2861, 093-326-1705",
  taxId: "เลขประจำตัวผู้เสียภาษี 3 3303 00325 02 1",
};
SHOP.contact = `${SHOP.phone}  ${SHOP.taxId}`;

export const MIN_ROWS = 10;

// ใบกำกับภาษี: ชื่อใบ เลขที่ และวันที่มาจากใบที่ออก (repair.taxInvoice ที่เซิร์ฟเวอร์ส่งมา) ไม่ใช่เลขใบเสร็จของบิล
// (ต้องตรงกับ server/utils/receiptHtml.js)
export const TAX_INVOICE_TITLE = "ใบเสร็จรับเงิน/ใบกำกับภาษี";
export const ABBREVIATED_TAX_INVOICE_TITLE =
  "ใบเสร็จรับเงิน/ใบกำกับภาษีอย่างย่อ";
// ใบอย่างย่อไม่ต้องมีผู้ซื้อและไม่แยกภาษี เขียนแค่ว่าราคารวมภาษีแล้ว
export const VAT_INCLUDED_TEXT = "(รวมภาษีมูลค่าเพิ่มแล้ว)";
// มีชื่อที่อยู่ลูกค้าและใช้ใบอย่างย่อได้ สวิตช์แสดงข้อมูลลูกค้าเลือกแบบใบ (ต้องตรงกับ taxInvoiceKindFor ฝั่งเซิร์ฟเวอร์)
// เปลี่ยนแบบแล้วเซิร์ฟเวอร์นับพิมพ์ใหม่ ใบที่จะพิมพ์จึงเป็นต้นฉบับ
export const withChosenTaxKind = (repair, kind) => {
  const tax = repair?.taxInvoice;
  if (!tax?.canChooseKind) return repair;
  return kind === tax.kind
    ? repair
    : { ...repair, taxInvoice: { ...tax, kind, isCopy: false } };
};
export const isAbbreviatedTaxInvoice = (repair) =>
  repair?.taxInvoice?.kind === "ABBREVIATED";
export const taxSubtitleOf = (repair) => {
  const tax = repair?.taxInvoice;
  if (!tax) return "";
  return [tax.isCopy ? "(สำเนา)" : ""].filter(Boolean).join(" ");
};
// บรรทัดสาขาของร้านกับบรรทัดใต้ชื่อใบกินที่ตาราง แผ่นจึงรับรายการได้น้อยลง
const taxExtraLines = (repair) =>
  repair?.taxInvoice ? 1 + (taxSubtitleOf(repair) ? 1 : 0) : 0;
export const rowsLimitOf = (repair) => MIN_ROWS - taxExtraLines(repair);
// ใบกำกับภาษีต้องบอกว่าผู้ขายเป็นสำนักงานใหญ่หรือสาขา นำหน้าที่อยู่ เพราะบรรทัดติดต่อเต็มกระดาษแล้ว
export const shopAddressOf = (repair) =>
  repair?.taxInvoice ? `สำนักงานใหญ่ ${SHOP.address}` : SHOP.address;
// ใบเต็มรูปต้องมีสาขาของผู้ซื้อที่มีเลขผู้เสียภาษี ต่อท้ายชื่อ ถ้าพิมพ์ไว้ในชื่อแล้วไม่ซ้ำ
export const customerNameOf = (repair) => {
  const name = repair?.customer?.name || "";
  if (
    !name ||
    !repair?.taxInvoice ||
    isAbbreviatedTaxInvoice(repair) ||
    !repair.customer?.taxId
  )
    return name;
  const branch = branchLabel(repair.customer.branchCode);
  return name.includes(branch) ? name : `${name} (${branch})`;
};

// ชื่อบัญชีที่ขึ้นเมื่อสแกน QR รับเงิน (ไฟล์ public/payment-qr.svg ต้องตรงกับ server/assets/payment-qr.svg)
export const PAYMENT_QR_NAME = "มณเฑียรการยาง";

// เช็คไม่มีในระบบ เว้นไว้ให้ติ๊กมือ
export const PAYMENT_BOXES = [
  { label: "เงินสด/โอน", method: "CASH" },
  { label: "บัตรเครดิต", method: "CREDIT_CARD" },
  { label: "เช็ค", method: "CHEQUE" },
];

// ของช่วงล่างตัดเหลือคำแรกของชื่อในคลัง ซึ่งเป็นชนิดอะไหล่
// หมวดเหล่านี้ต้องมียี่ห้อเสมอ (ตรงกับ FULL_NAME_CATEGORIES ฝั่งเซิร์ฟเวอร์)
const FULL_NAME_CATEGORIES = ["ยาง", "ยางเปอร์เซ็นต์", "แบตเตอรี่"];

// ชื่อบรรทัดน้ำมันที่เลือกงานถูกระบบประกอบใหม่ ไม่ใช่ชื่อที่พิมพ์ทับ
const isOilUseLine = (item) =>
  !!item.part &&
  ALL_OIL_USES.some((use) => item.itemName === oilUseLineName(item.part, use));

// ยางในลูกค้าดูแค่ขนาด ชนิดจุ๊บในวงเล็บ ("ยางใน 750-16 (จุ๊บเหล็ก)") เป็นเรื่องของช่าง ใบจึงตัดออก
// (ต้องตรงกับ workName ใน server/utils/receiptHtml.js)
const INNER_TUBE_CATEGORY = "ยางใน";
const withoutParentheses = (name) =>
  String(name || "")
    .replace(/\s*\([^)]*\)/g, "")
    .trim();

// ใบเสร็จเขียนแค่คำแรกของชื่อในคลัง (สายพาน 12.5x1000 -> สายพาน) ใบสั่งซ่อมยังเต็มเพราะช่างต้องรู้รุ่น
// หมวดเหล่านี้คำแรกไม่ได้บอกว่าเป็นของอะไร (ยางเป็นชื่อรุ่น น้ำมันเป็นขนาดลิตร ใบปัดต้องรู้ขนาดนิ้ว) จึงใช้วิธีเดิม
// (ต้องตรงกับ KEEP_NAME_CATEGORIES ฝั่งเซิร์ฟเวอร์)
const KEEP_NAME_CATEGORIES = [
  ...FULL_NAME_CATEGORIES,
  "น้ำมัน",
  INNER_TUBE_CATEGORY,
  "ใบปัดน้ำฝน",
];

export const shortWorkName = (item) => {
  const isTypedName = !String(item.itemName || "").includes(
    item.part?.name || "",
  );
  if (
    item.part?.name &&
    !isTypedName &&
    !KEEP_NAME_CATEGORIES.includes(item.part.category?.name)
  ) {
    return getPartType(item.part.name);
  }

  const name = shortWorkNameBase(item);
  return item.part?.category?.name === INNER_TUBE_CATEGORY && !isTypedName
    ? withoutParentheses(name)
    : name;
};

export const shortWorkNameBase = (item) => {
  // ชื่อที่ระบบประกอบมีชื่อในคลังอยู่ข้างในเสมอ ถ้าไม่มีแปลว่าถูกพิมพ์ทับ ไม่ต้องย่อ
  if (
    item.part?.name &&
    !String(item.itemName || "").includes(item.part.name) &&
    !isOilUseLine(item)
  ) {
    return item.itemName;
  }
  // บริการที่พิมพ์ชื่อทับ (เช่น ค่าแรงที่พิมพ์ว่าน้ำมันเกียร์ MTF) ขึ้นตามที่พิมพ์ ไม่ย่อแบบชื่อน้ำมัน
  // (ต้องตรงกับ workName ใน receiptHtml.js)
  if (
    !item.part &&
    item.service?.name &&
    item.itemName &&
    item.itemName !== item.service.name
  ) {
    return item.itemName;
  }

  if (
    VEHICLE_COMPATIBLE_CATEGORIES.includes(item.part?.category?.name) &&
    item.part?.name
  ) {
    return getPartType(item.part.name);
  }

  // น้ำมันส่วนใหญ่เป็นบรรทัดที่พิมพ์ชื่อเอง ดูจากชื่อแทนหมวดหมู่
  // เอาแค่ขนาดลิตรกับชื่อของ ตัดยี่ห้อ เกรด และของแถมพ่วงท้ายออกให้หมด
  // "VALVOLINE (3L) น้ำมันเครื่อง+กรอง SYNPOWER ECO (0W30)" -> "(3L) น้ำมันเครื่อง+กรอง"
  // "VALVOLINE น้ำมันเบรค (DOT3)" -> "น้ำมันเบรค"
  const name = String(item.itemName || "");
  if (name.includes("น้ำมัน")) {
    const thai = name.match(/[ก-๙][ก-๙+\s-]*[ก-๙]/);
    if (thai) {
      const base = thai[0].trim();
      const size = getOilSize(name);
      if (base) return size ? `(${size}) ${base}` : base;
    }
  }

  // ยางกับแบตเตอรี่เขียนเต็มเสมอ เพราะรับประกันผูกกับยี่ห้อ
  const brand = String(item.part?.brand || "").trim();
  if (
    brand &&
    !FULL_NAME_CATEGORIES.includes(item.part?.category?.name) &&
    name.startsWith(`${brand} `)
  ) {
    return name.slice(brand.length + 1).trim();
  }

  return item.itemName;
};

export const hasShortenableName = (items = []) =>
  items.some((item) => shortWorkName(item) !== item.itemName);

export const formatMoneyFixed = (value) =>
  Number(value || 0).toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const formatMoney = (value) =>
  Number(value || 0).toLocaleString("th-TH", { maximumFractionDigits: 2 });

// ของแถมคิดราคา 0 ในเล่มกระดาษร้านขีด - ไว้ ไม่ได้เขียนเลขศูนย์
export const formatAmount = (value) =>
  Number(value) === 0 ? "-" : formatMoney(value);

export const unitOf = lineUnit;

// เกินหนึ่งต้องเขียน ไม่งั้นราคาต่อหน่วยกับจำนวนเงินจะไม่ตรงกัน
export const quantityLabel = (item, quantity) => {
  const unit = unitOf(item);
  return (!unit || isSingleQuantityItem(item)) && quantity === 1
    ? ""
    : `${formatQuantity(quantity)} ${unit}`.trim();
};

export const mergeBySide = (items) => {
  const rows = [];
  const byKey = new Map();

  for (const item of items) {
    const side = item.side === "LEFT" ? "L" : item.side === "RIGHT" ? "R" : "";
    if (!side) {
      rows.push({ item, quantity: Number(item.quantity), sides: [] });
      continue;
    }

    const key = `${item.itemName}|${item.unitPrice}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.quantity += Number(item.quantity);
      if (!existing.sides.includes(side)) existing.sides.push(side);
      continue;
    }

    const row = { item, quantity: Number(item.quantity), sides: [side] };
    byKey.set(key, row);
    rows.push(row);
  }

  return rows.map((row) => ({
    ...row,
    sideLabel:
      row.sides.includes("L") && row.sides.includes("R")
        ? "L-R"
        : row.sides[0] || "",
  }));
};

// บิลที่ยกเลิกพิมพ์เป็นใบเดิมก่อนยกเลิก (เลขเดิม ชื่อใบเดิม) แล้วติดคำว่ายกเลิกที่ชื่อใบ
// (ต้องตรงกับ asIssued ใน server/utils/receiptHtml.js)
export const asIssued = (repair) =>
  repair?.status === "CANCELLED"
    ? { ...repair, status: repair.cancelledStatus || "PAID", isCancelled: true }
    : repair;

// บิลเครดิตที่จ่ายแล้วพิมพ์ใบส่งของซ้ำได้ ใบส่งของออกตอนยังไม่รู้ว่าจ่ายด้วยอะไร ช่องวิธีจ่ายจึงว่าง
// (ต้องตรงกับ asDeliveryNote ใน receiptHtml.js)
export const canReprintDeliveryNote = (repair) =>
  repair?.status === "PAID" && !!repair?.deliveryNo;
export const asDeliveryNote = (repair) => ({
  ...repair,
  taxInvoice: null,
  status: "CREDIT",
  paymentMethod: null,
  chequeBank: null,
  chequeNo: null,
  chequeDate: null,
});

// เงินก้อนแรกที่รับตอนเป็นใบเสนอราคาคือมัดจำ รับหลังเริ่มซ่อมแล้วคือแบ่งจ่ายสองก้อน ใช้ช่องเดียวกัน ต่างแค่คำ
// (ต้องตรงกับ depositKindOf ใน receiptHtml.js)
export const depositKindOf = (repair) => {
  // บิลที่ยกเลิกดูจากสถานะก่อนยกเลิก
  const status =
    repair?.status === "CANCELLED" ? repair.cancelledStatus : repair?.status;
  if (status === "ESTIMATE") return "deposit";
  if (!repair?.depositPaidAt) return "partial";
  // ตกลงซ่อมจากใบเสนอราคาแล้ว createdAt เป็นเวลาเริ่มซ่อม รับก่อนหน้านั้นคือมัดจำ
  return new Date(repair.depositPaidAt) < new Date(repair.createdAt)
    ? "deposit"
    : "partial";
};

export const DEPOSIT_TERMS = {
  deposit: {
    action: "รับมัดจำ",
    edit: "แก้ไขมัดจำ",
    row: "มัดจำ:",
    timeline: "รับมัดจำ:",
    refund: "คืนมัดจำ",
    keep: "ริบมัดจำ",
    chip: "มัดจำ",
    amountLabel: "มัดจำ (บาท)",
    required: "กรุณากรอกจำนวนเงินมัดจำ",
    max: "มัดจำต้องไม่เกินยอดบิล",
    deleteTitle: "ยืนยันการลบมัดจำ",
    saved: "บันทึกมัดจำเรียบร้อยแล้ว",
    deleted: "ลบมัดจำเรียบร้อยแล้ว",
    docTitle: "ใบรับเงินมัดจำ",
    tabLabel: "ใบรับเงินมัดจำ",
    line: "เงินมัดจำค่าอะไหล่",
    deduct: "หักมัดจำ",
  },
  partial: {
    action: "รับชำระบางส่วน",
    edit: "แก้ไขการชำระบางส่วน",
    row: "ชำระแล้ว:",
    timeline: "ชำระบางส่วน:",
    refund: "คืนเงิน",
    keep: "ไม่คืนเงิน",
    chip: "ชำระบางส่วน",
    amountLabel: "ชำระบางส่วน (บาท)",
    required: "กรุณากรอกจำนวนเงินที่ชำระ",
    max: "ยอดชำระต้องไม่เกินยอดบิล",
    deleteTitle: "ยืนยันการลบการชำระบางส่วน",
    saved: "บันทึกการชำระบางส่วนเรียบร้อยแล้ว",
    deleted: "ลบการชำระบางส่วนเรียบร้อยแล้ว",
    docTitle: "ใบรับเงิน (ชำระบางส่วน)",
    // ชื่อเต็มยาวเกินปุ่มแท็บบนมือถือ บนกระดาษยังพิมพ์ชื่อเต็ม
    tabLabel: "ใบรับเงิน",
    line: "ชำระค่าซ่อมบางส่วน",
    deduct: "หักชำระล่วงหน้า",
  },
};
export const depositTermsOf = (repair) => DEPOSIT_TERMS[depositKindOf(repair)];

// ใบรับเงินมัดจำที่ตั้งกำหนดชำระไว้ บอกวันครบกำหนดกับเงื่อนไขริบมัดจำข้างแถวคงเหลือชำระ
// ชำระบางส่วนเริ่มซ่อมแล้วไม่มีเรื่องริบมัดจำ (ต้องตรงกับ depositDueDateText ฝั่งเซิร์ฟเวอร์ใน receiptHtml.js)
export const depositDueDateText = (repair) =>
  repair?.isDeposit &&
  repair.depositKind === "deposit" &&
  !repair.isCancelled &&
  repair.paymentDueDate
    ? new Date(repair.paymentDueDate).toLocaleDateString("th-TH", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : null;

// ใบรับเงินของเงินก้อนแรก (มัดจำหรือชำระบางส่วน) ใช้เลขของบิลเดิมอ้างอิง ลงวันที่รับเงิน
// (ต้องตรงกับ asDepositReceipt ใน receiptHtml.js)
export const asDepositReceipt = (repair) => {
  const deposit = Number(repair?.depositAmount || 0);
  const kind = depositKindOf(repair);
  const terms = DEPOSIT_TERMS[kind];
  // ชำระบางส่วนหลังเริ่มซ่อม แสดงรายการครบเหมือนใบเสร็จ มัดจำยังไม่ได้ซ่อม รายการอาจเปลี่ยน จึงเป็นบรรทัดเดียว
  if (kind === "partial") {
    return {
      ...repair,
      taxInvoice: null,
      isDeposit: true,
      depositKind: kind,
      depositDocTitle: terms.docTitle,
      receiptNo: receiptDocNo(repair),
      deliveryNo: null,
      status: "PAID",
      paidAt: repair?.depositPaidAt,
      paymentMethod: repair?.depositMethod,
      depositPaid: deposit,
      depositAmount: null,
    };
  }
  return {
    ...repair,
    taxInvoice: null,
    isDeposit: true,
    depositKind: kind,
    depositDocTitle: terms.docTitle,
    type: "GENERAL",
    status: "PAID",
    receiptNo: receiptDocNo(repair),
    deliveryNo: null,
    paidAt: repair?.depositPaidAt,
    paymentMethod: repair?.depositMethod,
    totalPrice: deposit,
    billTotal: Number(repair?.totalPrice || 0),
    depositAmount: null,
    repairItems: [
      {
        id: "deposit",
        itemName: repair.depositNote || terms.line,
        quantity: 1,
        unitPrice: deposit,
      },
    ],
  };
};

// ยังไม่ซ่อม = ใบเสนอราคา, เครดิต = ใบส่งของ, เรียกใบเสร็จได้เฉพาะตอนรับเงินแล้ว
export const receiptDocTitle = (repair) => {
  if (repair?.isDeposit) return repair.depositDocTitle;
  if (repair?.status === "ESTIMATE") return "ใบเสนอราคา";
  if (repair?.status === "CREDIT") return "ใบส่งของ";
  if (repair?.taxInvoice)
    return isAbbreviatedTaxInvoice(repair)
      ? ABBREVIATED_TAX_INVOICE_TITLE
      : TAX_INVOICE_TITLE;
  return "ใบเสร็จรับเงิน";
};

// ต้องตรงกับ receiptDocNo ใน server/utils/receiptHtml.js
export const receiptDocNo = (repair) => {
  if (repair?.status === "ESTIMATE") return repair.quotationNo || repair.id;
  if (repair?.status === "CREDIT") return repair.deliveryNo || repair.id;
  if (repair?.taxInvoice) return repair.taxInvoice.number;
  return repair?.receiptNo || repair?.jobNo || repair?.id;
};

// เลขชุดเดียวกับใบเสร็จ เปลี่ยนแค่คำนำหน้าเป็น JO (ต้องตรงกับ jobSheetNo ฝั่งเซิร์ฟเวอร์)
// จดภาษีแล้วงานซ่อมมีเลข JO ของตัวเอง บิลก่อนจดใช้เลข RE เปลี่ยนคำนำหน้า
export const jobSheetNo = (repair) =>
  repair?.jobNo ||
  (repair?.receiptNo ? repair.receiptNo.replace(/^RE-/, "JO-") : repair?.id);

// ต้องตรงกับ shortProvince ใน server/utils/receiptHtml.js
export const shortProvince = (province) =>
  province === "กรุงเทพมหานคร" ? "กรุงเทพฯ" : province || "";

// ใบเสร็จที่รับเงินแล้วลงวันที่รับเงิน บิลเครดิตที่มาจ่ายทีหลังจะได้ตรงกับวันที่หน่วยงานจ่ายจริง
// ใบส่งของลงวันที่ส่งมอบ (ซ่อมเสร็จหรือขาย) ซึ่งเป็นตอนที่ได้เลข DO วันที่จึงเรียงไปทางเดียวกับเลข
// ใบเสร็จของบิลที่ซ่อมเสร็จแต่ยังไม่จ่ายก็ลงวันที่ซ่อมเสร็จ ส่วนใหญ่จ่ายวันเดียวกัน ใบที่พิมพ์ก่อนจ่ายจะได้ตรงกับหลังจ่าย
// ใบอื่นและใบเสร็จที่ยังไม่จ่าย (พิมพ์ให้ก่อนเก็บเงิน) ลงวันเปิดบิล พิมพ์ซ้ำกี่ครั้งก็ได้วันเดิม
// (ต้องตรงกับ receiptDateOf ใน receiptHtml.js)
export const receiptDateOf = (repair) => {
  if (repair?.taxInvoice) return repair.taxInvoice.issuedAt;
  if (repair?.status === "PAID" && repair?.paidAt) return repair.paidAt;
  if (
    (repair?.status === "CREDIT" || repair?.status === "COMPLETED") &&
    repair?.completedAt
  ) {
    return repair.completedAt;
  }
  return repair?.createdAt;
};

export const receiptHeaderInfo = (repair) => {
  const issuedAt = new Date(receiptDateOf(repair) || Date.now());
  const plate = repair.vehicle?.licensePlate;

  return {
    day: issuedAt.getDate(),
    month: issuedAt.toLocaleDateString("th-TH", { month: "long" }),
    year: String(issuedAt.getFullYear() + 543),
    vehicleName: getDisplayBrand(repair.vehicle?.vehicleModel) || "",
    plateText: plate?.plateNumber
      ? `${formatPlate(plate.plateNumber)} ${shortProvince(plate.province)}`.trim()
      : "",
    fleetNo: repair.vehicle?.fleetNo || "",
  };
};

// ชื่อยาวตกเป็นสองบรรทัด ถ้านับทุกแถวเป็นหนึ่ง แผ่นจะล้นจนช่องลงชื่อหาย
// จึงประมาณบรรทัดจากความกว้างตัวอักษร (ช่องรายการกว้างราว 222 จุด) เผื่อไว้ราวหนึ่งในสิบ
// สระบน-ล่างกับวรรณยุกต์ไม่กินความกว้าง
const NAME_LINE_WIDTH = 204;
const THAI_COMBINING = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/;
const charWidth = (ch) => {
  if (THAI_COMBINING.test(ch)) return 0;
  if (/[\u0E00-\u0E7F]/.test(ch)) return 6;
  if (/[A-Z]/.test(ch)) return 9;
  if (/[a-z]/.test(ch)) return 7;
  if (/[0-9]/.test(ch)) return 8;
  if (ch === " ") return 4;
  return 6;
};
export const estimateNameLines = (text) => {
  const width = [...String(text || "")].reduce(
    (sum, ch) => sum + charWidth(ch),
    0,
  );
  return Math.max(1, Math.ceil(width / NAME_LINE_WIDTH));
};

const paginateRows = (rows, linesOf, maxLines = MIN_ROWS) => {
  const pages = [[]];
  let used = 0;
  for (const row of rows) {
    const lines = linesOf(row);
    if (used + lines > maxLines && pages[pages.length - 1].length > 0) {
      pages.push([]);
      used = 0;
    }
    pages[pages.length - 1].push(row);
    used += lines;
  }
  return pages;
};

// QR ท้ายแผ่นสุดท้ายกินที่ แผ่นที่รายการเต็มจึงยกรายการท้ายไปแผ่นใหม่
// ค่าวัดจากหน้าเอกสารจริงใน Chrome
const QR_PAGE_LINES = 11;
// รายละเอียดในใบวางบิล ยี่ห้อรุ่น / ทะเบียน (เบอร์รถ) ค่าอะไหล่กับค่าบริการมีบรรทัดเดียว
// (ต้องตรงกับ billLines ใน receiptHtml.js)
export const billLines = (repair) => {
  // ใบวางบิลเขียนจากฝั่งคนจ่าย จึงเป็น "ค่า…" ไม่ใช่ชื่อบิลแบบในแอป
  if (isSaleRepair(repair)) return ["ค่าอะไหล่", ""];
  if (!repair.vehicle) return ["ค่าบริการ", ""];

  const fleet = repair.vehicle.fleetNo
    ? `เบอร์รถ ${repair.vehicle.fleetNo}`
    : "";
  const model = getDisplayBrand(repair.vehicle.vehicleModel) || "งานซ่อม";
  const plate = repair.vehicle.licensePlate;
  if (plate?.plateNumber && plate?.province) {
    const plateText =
      `${formatPlate(plate.plateNumber)} ${shortProvince(plate.province)}`.trim();
    // เบอร์รถอยู่บรรทัดที่สามเสมอ ต่อท้ายทะเบียนแล้วจังหวัดชื่อยาวจะเกินช่อง
    return [model, plateText, fleet];
  }
  return [model, fleet];
};

// แถวสูงตามจำนวนบรรทัดรายละเอียด จึงแบ่งแผ่นด้วยความสูงแทนจำนวนบิล
// ค่าวัดจากหน้าเอกสารจริงใน Chrome: แผ่นกลางมีที่ให้แถวราว 493px แผ่นสุดท้ายต้องเหลือที่ให้ยอดรวม
// ช่องเซ็น และ QR 28 มม. เต็มขนาด ต้องตรงกับ billPages ใน server/utils/receiptHtml.js
const BILL_ROW_HEIGHT = { 1: 23.4, 2: 41.7, 3: 60 };
const BILL_PAGE_HEIGHT = 490;
const BILL_LAST_PAGE_HEIGHT = 230;
const billRowHeight = (repair) =>
  BILL_ROW_HEIGHT[billLines(repair).filter(Boolean).length] ??
  BILL_ROW_HEIGHT[2];
export const billPageHeight = (repairs) =>
  repairs.reduce((sum, repair) => sum + billRowHeight(repair), 0);
export const BILL_PAGE_LIMITS = {
  page: BILL_PAGE_HEIGHT,
  lastPage: BILL_LAST_PAGE_HEIGHT,
};
// ร้านค้า: อะไหล่ที่เรารับจากร้านต่อท้ายบิลในตารางเดียวกัน แถวละสองบรรทัด (ชื่อ / จำนวน × ราคา)
// แถวแรกมีแถวหัวข้อนำหน้า แผ่นสุดท้ายมีแถวสรุปเพิ่มอีกสองแถว (รวมค่าบิล หักค่าอะไหล่)
const PURCHASE_ROW_HEIGHT = BILL_ROW_HEIGHT[2];
const PURCHASE_HEADER_HEIGHT = BILL_ROW_HEIGHT[1];
const NET_ROWS_HEIGHT = BILL_ROW_HEIGHT[1] * 2;
export const purchaseAmountOf = (purchase) =>
  Math.round(Number(purchase.quantity || 0) * Number(purchase.unitPrice || 0));
export const purchaseTotalOf = (purchases = []) =>
  purchases.reduce((sum, purchase) => sum + purchaseAmountOf(purchase), 0);
// ใบวางบิลแบบแสดงรายการอะไหล่: แต่ละรายการในบิลเป็นแถวของตัวเอง ชื่อ / จำนวน × ราคา
// ชื่อและราคาเดียวกันรวมเป็นแถวเดียว (ซ้ายขวาของช่วงล่างเก็บแยกบรรทัด) แถวแรกของบิลบอกเลขใบส่งของกับวันที่
// (ต้องตรงกับ billItemRows ฝั่งเซิร์ฟเวอร์ใน receiptHtml.js)
export const billItemRows = (repair) => {
  const rows = [];
  const byKey = new Map();
  for (const item of repair.repairItems || []) {
    const key = `${item.itemName}|${item.unitPrice}`;
    const row = byKey.get(key);
    if (row) {
      row.quantity += Number(item.quantity || 0);
      continue;
    }
    const next = {
      key,
      name: item.itemName,
      quantity: Number(item.quantity || 0),
      unitPrice: Number(item.unitPrice || 0),
      unit: lineUnit(item),
    };
    byKey.set(key, next);
    rows.push(next);
  }
  return rows.map((row) => ({
    ...row,
    amount: Math.round(row.quantity * row.unitPrice),
    lines: [
      row.name,
      `${formatQuantity(row.quantity)}${row.unit ? ` ${row.unit}` : ""} × ${formatMoney(row.unitPrice)}`,
    ],
  }));
};

// แผ่นละรายการ [{ kind: "bill" | "purchase", item, index, row? }] index = ลำดับในหมวดของตัวเอง
// itemized = แสดงรายการอะไหล่ แถวบิลแตกเป็นแถวละรายการ (row) บิลที่ไม่มีรายการยังเป็นแถวเดียว
export const billSheets = (
  repairs,
  purchases = [],
  { itemized = false } = {},
) => {
  const billEntries = (item, index) => {
    // บิลที่มีรถแสดงแบบเดิม (ยี่ห้อรุ่นกับทะเบียน) ลูกค้าเทียบกับรถที่ส่งเข้ามาซ่อม
    const rows = itemized && !item.vehicle ? billItemRows(item) : [];
    return rows.length
      ? rows.map((row, i) => ({
          kind: "bill",
          item,
          index,
          row,
          isFirst: i === 0,
          height: BILL_ROW_HEIGHT[2],
        }))
      : [{ kind: "bill", item, index, height: billRowHeight(item) }];
  };
  const entries = [
    ...repairs.flatMap(billEntries),
    ...purchases.map((item, index) => ({
      kind: "purchase",
      item,
      index,
      height: PURCHASE_ROW_HEIGHT + (index === 0 ? PURCHASE_HEADER_HEIGHT : 0),
    })),
  ];
  const heightOf = (page) => page.reduce((sum, entry) => sum + entry.height, 0);
  const pages = [];
  let used = Infinity;
  for (const entry of entries) {
    if (used + entry.height > BILL_PAGE_HEIGHT) {
      pages.push([]);
      used = 0;
    }
    pages[pages.length - 1].push(entry);
    used += entry.height;
  }
  if (pages.length === 0) return [[]];
  // แผ่นสุดท้ายเกินที่ยอดรวม ช่องเซ็น และ QR รับได้ แผ่นนี้ยังอยู่ในความสูงแผ่นกลาง
  // จึงยกไปแค่แถวสุดท้ายแถวเดียว (แถวเดียวเตี้ยกว่าที่แผ่นสุดท้ายรับได้เสมอ)
  const lastLimit =
    BILL_LAST_PAGE_HEIGHT - (purchases.length ? NET_ROWS_HEIGHT : 0);
  const last = pages[pages.length - 1];
  if (heightOf(last) > lastLimit) {
    pages[pages.length - 1] = last.slice(0, -1);
    pages.push(last.slice(-1));
  }
  return pages;
};
export const billPages = (repairs) =>
  billSheets(repairs).map((page) => page.map((entry) => entry.item));
const DELIVERY_PAGE_LINES = 14;
// เงินก้อนแรกที่หักจากยอด บิลที่ยกเลิกแล้วคืนเงินก็ยังหัก ใบที่พิมพ์ซ้ำต้องเหมือนใบที่ออกให้ลูกค้าไปแล้ว
// การคืนเงินดูได้ที่กรอบการชำระเงินกับรายงาน (ต้องตรงกับ depositOf ใน receiptHtml.js)
export const depositOf = (repair) => Number(repair?.depositAmount || 0);
// ป้ายบนการ์ดบิลที่รับเงินก้อนแรกไว้แล้ว ยกเลิกแล้วไม่ต้องบอก
// จ่ายครบแล้วยังติดป้าย เพราะการ์ดโชว์ยอดทั้งบิล แต่รายงานยอดขายวันจ่ายนับแค่ที่เหลือ ป้ายบอกว่ารับไปก่อนเท่าไหร่
export const depositBadgeOf = (repair) => {
  const deposit = depositOf(repair);
  if (!deposit || repair?.status === "CANCELLED") return undefined;
  const isPartial = depositKindOf(repair) === "partial";
  const label =
    repair.status === "PAID"
      ? isPartial
        ? "ชำระล่วงหน้า"
        : "หักมัดจำ"
      : isPartial
        ? "ชำระแล้ว"
        : "มัดจำ";
  return `${label} ${deposit.toLocaleString()}`;
};

// แถวสรุปท้ายตาราง: แถวเหนือแถวเทา แถวเทา (มีจำนวนเงินเป็นตัวอักษร) และแถวใต้แถวเทา
// แถวเทาคือยอดที่ลูกค้าจ่ายจริง ส่วนลดและมัดจำหักอยู่เหนือแถวนี้ ใบรับเงินมัดจำบอกยอดทั้งบิลไว้ข้างใต้
// (ต้องตรงกับ receiptSummaryOf ใน receiptHtml.js)
export const receiptSummaryOf = (repair, discountItems = []) => {
  const total = Number(repair.totalPrice || 0);
  const discountTotal = discountItems.reduce(
    (sum, item) => sum + Number(item.unitPrice) * Number(item.quantity),
    0,
  );
  const hasDiscount = discountTotal !== 0;
  const deposit = repair.isDeposit ? 0 : depositOf(repair);
  // ใบรับเงินชำระบางส่วน: รายการครบ แถวเทาคือเงินที่จ่ายครั้งนี้ ยอดคงเหลืออยู่ข้างใต้
  if (repair.isDeposit && repair.depositKind === "partial") {
    const partialAbove = hasDiscount
      ? [
          {
            key: "subtotal",
            label: "รวมเป็นเงิน",
            amount: total - discountTotal,
          },
          ...discountItems.map((item) => ({
            key: `discount-${item.id}`,
            label: item.itemName,
            amount: Number(item.unitPrice) * Number(item.quantity),
          })),
        ]
      : [];
    partialAbove.push({
      key: "bill-total",
      label: "จำนวนเงินรวม",
      amount: total,
    });
    const below = [
      {
        key: "remaining",
        label: "คงเหลือชำระ",
        amount: total - repair.depositPaid,
        bold: true,
      },
    ];
    return {
      above: partialAbove,
      sum: { label: "ชำระครั้งนี้", amount: repair.depositPaid },
      below,
      lines: partialAbove.length + 1 + below.length,
    };
  }

  const tax = repair.taxInvoice;
  const above = [];
  // ใบกำกับภาษีมีแถวจำนวนเงินรวมก่อนหักมัดจำอยู่แล้ว ไม่ต้องมีรวมเป็นเงินซ้ำ
  if (hasDiscount || (deposit && !tax)) {
    // ยอดในบิลหักส่วนลดไปแล้ว ยอดก่อนหักจึงต้องบวกกลับ (ส่วนลดเก็บเป็นเลขติดลบ)
    above.push({
      key: "subtotal",
      label: "รวมเป็นเงิน",
      amount: total - discountTotal,
    });
  }
  if (hasDiscount) {
    for (const item of discountItems) {
      above.push({
        key: `discount-${item.id}`,
        label: item.itemName,
        amount: Number(item.unitPrice) * Number(item.quantity),
      });
    }
  }
  // ใบอย่างย่อไม่แยกภาษี กฎหมายให้บอกแค่ว่าราคารวมภาษีแล้ว ต่อท้ายจำนวนเงินตัวหนังสือ ไม่ต้องมีแถวแยก
  const vatIncluded = !!tax && isAbbreviatedTaxInvoice(repair);
  if (tax && !vatIncluded) {
    above.push(
      {
        key: "vat-base",
        label: "ราคาก่อน VAT",
        amount: tax.baseAmount,
      },
      {
        key: "vat",
        label: `VAT ${Number(tax.vatRate)}%`,
        amount: tax.vatAmount,
      },
    );
    if (deposit) {
      above.push({ key: "bill-total", label: "จำนวนเงินรวม", amount: total });
    }
  }
  if (deposit) {
    above.push({
      key: "deposit",
      label: depositTermsOf(repair).deduct,
      amount: -deposit,
    });
  }

  const sum = {
    ...(deposit
      ? { label: "ยอดสุทธิ", amount: total - deposit }
      : { label: "จำนวนเงินรวม", amount: total }),
    vatIncluded,
  };

  const below = repair.isDeposit
    ? [
        { key: "bill-total", label: "ยอดรวมทั้งบิล", amount: repair.billTotal },
        {
          key: "remaining",
          label: "คงเหลือชำระ",
          amount: repair.billTotal - total,
          bold: true,
        },
      ]
    : [];

  return {
    above,
    sum,
    below,
    lines: above.length + 1 + below.length,
    // ใบกำกับภาษีเขียนสตางค์ทุกแถวสรุป
    ...(tax ? { fixed: true } : {}),
  };
};
const makeRoomForQr = (pages, linesOf, summaryRows, limit) => {
  const last = [...pages[pages.length - 1]];
  const moved = [];
  let used = last.reduce((sum, row) => sum + linesOf(row), 0);

  while (used + summaryRows > limit && last.length > 1) {
    const row = last.pop();
    moved.unshift(row);
    used -= linesOf(row);
  }

  return moved.length ? [...pages.slice(0, -1), last, moved] : pages;
};

// ตั้งศูนย์ที่ค้างสิทธิ์ไว้หรือมาใช้สิทธิ์ บอกในวงเล็บ ลูกค้าจะได้มีหลักฐานว่ายังตั้งฟรีได้อีกครั้ง
export const receiptRowName = (
  { item, sideLabel, note, noteRef },
  showBrand,
) => {
  if (note) return `${note} ${noteRef}`;
  const base = showBrand ? item.itemName : shortWorkName(item);
  const alignment = alignmentNoteOf(item);
  const named = alignment ? `${base} (${alignment})` : base;
  return sideLabel ? `${named} (${sideLabel})` : named;
};
const rowName = receiptRowName;

export const rowLines = (row, showBrand) =>
  estimateNameLines(rowName(row, showBrand));

// ยอดรวมกับส่วนลดต่อท้ายแผ่นสุดท้ายเสมอ ไม่นับเป็นหนึ่งใน MIN_ROWS
// บิลช่วงล่างเรียงแบบหน้ารายละเอียดการซ่อม: รายการเพิ่มเติมคงลำดับที่บันทึก (บิลเก่าบางใบก้อนแท็บไม่ได้อยู่บนสุด)
// ก้อนแท็บเรียงเป็นกลุ่ม ซ้าย-ขวา ซ้าย ขวา อื่นๆ (ดู groupSuspensionDetailItems) ของสองข้างอยู่ตำแหน่งของข้างซ้าย
// ต้องตรงกับ receiptOrder ฝั่งเซิร์ฟเวอร์
const orderTabItems = (items) => {
  const keyOf = (item) => `${item.itemName}|${item.unitPrice}`;
  const sidesOf = new Map();
  const firstLeft = new Map();
  items.forEach((item, index) => {
    if (item.side !== "LEFT" && item.side !== "RIGHT") return;
    const key = keyOf(item);
    if (!sidesOf.has(key)) sidesOf.set(key, new Set());
    sidesOf.get(key).add(item.side);
    if (item.side === "LEFT" && !firstLeft.has(key)) firstLeft.set(key, index);
  });
  const groupOf = (item) => {
    if (item.side === "LEFT" || item.side === "RIGHT") {
      if (sidesOf.get(keyOf(item)).size === 2) return 0;
      return item.side === "LEFT" ? 1 : 2;
    }
    // บิลเก่าที่ของแยกข้างไม่ได้ระบุฝั่ง หน้าเว็บจับเป็นคู่ซ้าย-ขวา
    if (!item.side && isPerSide(item.part?.attributes)) return 0;
    return 3;
  };
  return items
    .map((item, index) => {
      const group = groupOf(item);
      const pos = group === 0 ? (firstLeft.get(keyOf(item)) ?? index) : index;
      return { item, group, pos };
    })
    .sort((a, b) => a.group - b.group || a.pos - b.pos)
    .map(({ item }) => item);
};
const receiptOrder = (repair, items) => {
  if (repair?.type !== "SUSPENSION") return items;
  const { before, tabItems, after } = splitSuspensionBlocks(
    items,
    repair.vehicle?.vehicleModel,
  );
  return [...before, ...orderTabItems(tabItems), ...after];
};

// ใบเสร็จของบิลเครดิตที่จ่ายด้วยเช็ค มีบรรทัดเดียวอ้างใบส่งของ ยอดเท่ายอดบิล รายการดูได้จากใบส่งของ
// (ต้องตรงกับ chequeNoteRow ใน receiptHtml.js)
export const chequeNoteRow = (repair) =>
  !repair?.taxInvoice &&
  repair?.status === "PAID" &&
  repair?.paymentMethod === "CHEQUE" &&
  repair?.deliveryNo
    ? {
        note: "ได้รับเงินตามใบส่งของเลขที่",
        noteRef: repair.deliveryNo,
        amount: Number(repair.totalPrice || 0),
      }
    : null;

export const buildReceiptPages = (repair, { showBrand = true } = {}) => {
  const allItems = repair?.repairItems || [];
  const noteRow = chequeNoteRow(repair);
  const discountItems = noteRow ? [] : allItems.filter(isDiscountItem);
  const rows = noteRow
    ? [noteRow]
    : mergeBySide(
        receiptOrder(
          repair,
          allItems.filter((item) => !isDiscountItem(item)),
        ),
      );
  const linesOf = (row) => rowLines(row, showBrand);
  const discountTotal = discountItems.reduce(
    (sum, item) => sum + Number(item.unitPrice) * Number(item.quantity),
    0,
  );
  // ต้องตรงกับ receiptPagesHtml ฝั่งเซิร์ฟเวอร์
  const rowsLimit = rowsLimitOf(repair);
  const lastPageLimit = hasPaymentQr(repair)
    ? QR_PAGE_LINES - taxExtraLines(repair)
    : isCreditDocument(repair)
      ? // บรรทัดธนาคารมีสองบรรทัด แผ่นสุดท้ายจึงรับรายการได้น้อยลงหนึ่ง
        DELIVERY_PAGE_LINES -
        (showsPaymentBoxes(repair) ? paymentLineRows(repair).length : 0) +
        1
      : null;
  const pages = lastPageLimit
    ? makeRoomForQr(
        paginateRows(rows, linesOf, rowsLimit),
        linesOf,
        receiptSummaryOf(repair, discountTotal ? discountItems : []).lines,
        lastPageLimit,
      )
    : paginateRows(rows, linesOf, rowsLimit);

  return { pages, discountItems };
};

// ใบส่งของ และใบเสร็จของบิลเครดิตที่มาจ่ายแล้ว (ต้องตรงกับ receiptHtml.js)
const isCreditDocument = (repair) =>
  repair?.status === "CREDIT" ||
  (repair?.status === "PAID" && !!repair?.deliveryNo);

// ช่องวิธีจ่ายกับบรรทัดธนาคารมีเฉพาะเอกสารเครดิตของหน่วยงาน ร้านค้ากับลูกค้าทั่วไปเหลือแค่บรรทัดลงชื่อ
// (ต้องตรงกับ showsPaymentBoxes ใน receiptHtml.js)
export const showsPaymentBoxes = (repair) =>
  isCreditDocument(repair) &&
  repair?.customer?.organizationType === "GOVERNMENT";

// QR มีเฉพาะใบเสร็จ ใบเสนอราคายังไม่ถึงตอนจ่าย ใบส่งของลูกค้าจ่ายทีหลังตามใบวางบิล
// บิลเครดิตที่จ่ายแล้วไม่ต้องสแกนอีก
export const hasPaymentQr = (repair) =>
  !repair?.isCancelled &&
  !["ESTIMATE", "CREDIT"].includes(repair?.status) &&
  !isCreditDocument(repair);

// ค่าในบรรทัดใต้ช่องวิธีจ่าย มีเฉพาะจ่ายด้วยเช็ค จำนวนเงินเท่ายอดบิล (ต้องตรงกับ receiptHtml.js)
export const paymentLineFields = (repair) => {
  const isCheque = repair?.paymentMethod === "CHEQUE";
  const value = (text) => (isCheque ? text || "" : "");
  return [
    { label: "ธนาคาร", value: value(repair?.chequeBank) },
    { label: "เลขที่", value: value(repair?.chequeNo) },
    {
      label: "ลงวันที่",
      value: value(repair?.chequeDate && formatDate(repair.chequeDate)),
    },
    // หน่วยอยู่หลังเส้นประชิดขวาเสมอ ใบส่งของที่ยังว่างก็เขียนแค่ตัวเลข
    {
      label: "จำนวนเงิน",
      value: value(formatMoney(repair?.totalPrice)),
      suffix: "บาท",
    },
  ];
};

// จ่ายด้วยเช็คแบ่งเป็นสองบรรทัด ธนาคารกับเลขที่ / วันที่กับจำนวนเงิน ชื่อยาวจะได้ไม่ถูกตัด ใบที่ยังว่างคงบรรทัดเดียว
// (ต้องตรงกับ bankRows ใน receiptHtml.js)
// สองบรรทัดแบ่งครึ่งเป็นสองคอลัมน์ เลขที่กับจำนวนเงินเริ่มตรงกลางบรรทัด ใบที่ยังว่างก็วางแบบเดียวกับเช็ค
export const paymentLineRows = (repair) => {
  const fields = paymentLineFields(repair);
  return [fields.slice(0, 2), fields.slice(2)];
};

// ใบส่งของมีต้นฉบับให้ลูกค้า สำเนาให้ลูกค้าเซ็นรับแล้วร้านเก็บไว้ เลือกพิมพ์ทีละใบหรือทั้งคู่ก็ได้
// id ต้องตรงกับ COPY_CHOICES ใน server/utils/receiptHtml.js
export const COPY_CHOICES = [
  { id: "both", label: "ต้นฉบับและสำเนา", copies: ["ต้นฉบับ", "สำเนา"] },
  { id: "original", label: "ต้นฉบับ", copies: ["ต้นฉบับ"] },
  { id: "copy", label: "สำเนา", copies: ["สำเนา"] },
];

export const receiptCopyLabels = (repair, copyChoice = "both") =>
  repair?.status === "CREDIT"
    ? (
        COPY_CHOICES.find((choice) => choice.id === copyChoice) ??
        COPY_CHOICES[0]
      ).copies
    : [null];

export const receiptPageCount = (repair, options) =>
  buildReceiptPages(repair, options).pages.length;

export const JOB_SHEET = {
  // วัดจากกระดาษจริง ความกว้างชื่อหักที่เสียไปตอนตัดคำขึ้นบรรทัดใหม่แล้ว
  page: 714,
  head: 112,
  noteBase: 51,
  noteLine: 28,
  // ข้อความรายละเอียดตัว 16pt ใช้ที่มากกว่าตัว 12pt ราวหนึ่งในสาม
  noteWidth: 340,
  gap: 10,
  sideHead: 34,
  listHead: 34,
  fullName: 350,
  halfName: 150,
  blankRows: 2,
};
const jobCharWidth = (ch) => {
  if (THAI_COMBINING.test(ch)) return 0;
  if (/[\u0E00-\u0E7F]/.test(ch)) return 10;
  if (/[A-Z]/.test(ch)) return 9.5;
  if (/[a-z]/.test(ch)) return 8;
  if (/[0-9]/.test(ch)) return 9;
  if (ch === " ") return 4.5;
  return 7.5;
};
const jobLines = (text, width) =>
  String(text || "")
    .split("\n")
    .reduce(
      (sum, line) =>
        sum +
        Math.max(
          1,
          Math.ceil(
            [...line].reduce((w, ch) => w + jobCharWidth(ch), 0) / width,
          ),
        ),
      0,
    );
const jobRowHeight = (lines) => Math.max(34, 11 + lines * 20);

// ชื่อแถวของใบสั่งซ่อม (ต้องตรงกับ nameOf ใน buildJobSheetHtml)
export const jobRowName = ({ item, sideLabel }) => {
  const base = shortWorkNameBase(item);
  return sideLabel ? `${base} (${sideLabel})` : base;
};

// ค่าแรงกับส่วนลดไม่ต้องขึ้น ใบนี้ไม่เกี่ยวกับเงิน
export const jobSheetPages = (repair, nameOf = jobRowName) => {
  const allItems = (repair?.repairItems || []).filter(
    (item) =>
      !isDiscountItem(item) &&
      item.service?.name !== DEFAULT_LABOR_SERVICE_NAME &&
      item.itemName !== DEFAULT_LABOR_SERVICE_NAME &&
      // ตั้งศูนย์ที่ค้างไว้ยังไม่ได้ทำวันนี้ ช่างไม่ต้องเห็น
      !item.alignmentDeferred,
  );
  const hasSides = allItems.some(
    (item) => item.side === "LEFT" || item.side === "RIGHT",
  );
  // เรียงแบบใบเสร็จและหน้ารายละเอียด: ของที่ใส่ทั้งสองข้างก่อน ตามด้วยข้างเดียว แล้วงานอื่นๆ
  // ของชิ้นเดียวกันสองข้างอยู่แถวเดียวกัน ที่เหลือของแต่ละข้างเรียงต่อกันในคอลัมน์ของตัวเอง
  const ordered = receiptOrder(repair, allItems);
  const keyOf = ({ item }) => `${item.itemName}|${item.unitPrice}`;
  // อยู่ในคอลัมน์ของข้างนั้นแล้ว ชื่อไม่ต้องมี (L) (R) ต่อท้าย
  const sideRows = (side) =>
    hasSides
      ? mergeBySide(ordered.filter((item) => item.side === side)).map(
          (row) => ({ ...row, sideLabel: "" }),
        )
      : [];
  const left = sideRows("LEFT");
  const right = sideRows("RIGHT");
  const rightKeys = new Set(right.map(keyOf));
  const leftKeys = new Set(left.map(keyOf));
  const leftOnly = left.filter((row) => !rightKeys.has(keyOf(row)));
  const rightOnly = right.filter((row) => !leftKeys.has(keyOf(row)));
  const pairs = [
    ...left
      .filter((row) => rightKeys.has(keyOf(row)))
      .map((row) => [row, right.find((other) => keyOf(other) === keyOf(row))]),
    ...Array.from({ length: Math.max(leftOnly.length, rightOnly.length) }).map(
      (_, i) => [leftOnly[i] || null, rightOnly[i] || null],
    ),
  ];
  const others = mergeBySide(
    hasSides
      ? ordered.filter((i) => i.side !== "LEFT" && i.side !== "RIGHT")
      : ordered,
  );

  const pages = [];
  let page;
  let used = 0;
  const newPage = () => {
    page = { sides: [], others: [], extra: false };
    pages.push(page);
    used =
      JOB_SHEET.head +
      (pages.length === 1 && repair?.description
        ? JOB_SHEET.noteBase +
          JOB_SHEET.noteLine * jobLines(repair.description, JOB_SHEET.noteWidth)
        : 0);
  };
  // ไม่พอที่ก็ขึ้นแผ่นใหม่ ยกเว้นแผ่นนี้ยังไม่มีรายการเลย ขึ้นใหม่ก็ไม่ช่วย
  const place = (costOn, add) => {
    if (
      used + costOn(page) > JOB_SHEET.page &&
      (page.sides.length || page.others.length)
    ) {
      newPage();
    }
    used += costOn(page);
    add(page);
  };
  newPage();

  for (const pair of pairs) {
    const lines = Math.max(
      ...pair.map((row) =>
        row ? jobLines(nameOf(row), JOB_SHEET.halfName) : 1,
      ),
    );
    place(
      (p) =>
        (p.sides.length ? 0 : JOB_SHEET.gap + JOB_SHEET.sideHead) +
        jobRowHeight(lines),
      (p) => p.sides.push(pair),
    );
  }
  for (const row of others) {
    place(
      (p) =>
        (p.others.length ? 0 : JOB_SHEET.gap + JOB_SHEET.listHead) +
        jobRowHeight(jobLines(nameOf(row), JOB_SHEET.fullName)),
      (p) => p.others.push(row),
    );
  }
  // แถวเพิ่มเติมไม่พอที่ในแผ่นสุดท้าย ก็ไม่ต้องมี ไม่ขึ้นแผ่นใหม่ที่มีแค่แถวว่าง
  const extraCost =
    (page.others.length
      ? JOB_SHEET.listHead
      : JOB_SHEET.gap + JOB_SHEET.listHead) +
    JOB_SHEET.blankRows * jobRowHeight(1);
  if (used + extraCost <= JOB_SHEET.page) page.extra = true;

  return { pages, hasSides };
};

// ใบวางบิลกับหน้าหน่วยงานเรียงบิลตามเลขใบส่งของ (ต้องตรงกับ byDeliveryNo ใน receiptHtml.js)
// เลขเป็น DO-ปปดด-ลำดับ เทียบเป็นข้อความได้ บิลที่ไม่มีเลขต่อท้ายตามลำดับที่เปิด
export const byDeliveryNo = (a, b) =>
  !a.deliveryNo !== !b.deliveryNo
    ? a.deliveryNo
      ? -1
      : 1
    : String(a.deliveryNo || "").localeCompare(String(b.deliveryNo || "")) ||
      a.id - b.id;
