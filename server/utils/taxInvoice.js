const createError = require("./createError");
const { PREFIX, nextDocumentNo, peekDocumentNo } = require("./documentNumber");
const {
  HEAD_OFFICE,
  vatBreakdown,
  vatAppliesTo,
  taxContentHash,
  getVatSetting,
} = require("./vat");

// ใบกำกับภาษีออกเฉพาะบิลที่เป็นใบเสร็จ ใบเสนอราคากับใบส่งของยังไม่ใช่การขาย
const TAX_STATUSES = ["IN_PROGRESS", "COMPLETED", "PAID"];

// พอสำหรับคำนวณ taxContentHash
const TAX_REPAIR_INCLUDE = {
  customer: true,
  vehicle: {
    include: {
      licensePlate: { select: { plateNumber: true, province: true } },
      vehicleModel: { select: { brand: true, model: true } },
    },
  },
  repairItems: { orderBy: { id: "asc" } },
};

const BUYER_REQUIRED =
  "พิมพ์ใบกำกับภาษีไม่ได้ เพราะไม่มีชื่อหรือที่อยู่ลูกค้า กรุณาแก้ไขบิลเพิ่มข้อมูลลูกค้าก่อน";

const buyerMissing = (customer) =>
  !customer?.name?.trim() || !customer?.address?.trim();

// ใบเต็มรูปต้องมีชื่อที่อยู่ผู้ซื้อ ใบอย่างย่อต้องได้อนุมัติ ภ.พ.06 ไม่ได้ทั้งคู่ = null
// มีชื่อที่อยู่และใช้ใบอย่างย่อได้ เลือกเองตอนพิมพ์ (สวิตช์แสดงข้อมูลลูกค้า)
// ค่าเริ่มต้นเต็มรูปเฉพาะลูกค้าที่มีเลขผู้เสียภาษีหรือเป็นหน่วยงาน/ร้านค้า (ต้องตรงกับหน้าตัวอย่าง)
const canChooseTaxKind = (setting, customer) =>
  !!setting?.abbreviatedEnabled && !buyerMissing(customer);

const defaultTaxKind = (setting, customer) => {
  if (buyerMissing(customer)) {
    return setting?.abbreviatedEnabled ? "ABBREVIATED" : null;
  }
  if (!setting?.abbreviatedEnabled) return "FULL";
  return customer.taxId || customer.organizationType ? "FULL" : "ABBREVIATED";
};

const taxInvoiceKindFor = (setting, customer, preferred) =>
  canChooseTaxKind(setting, customer) &&
  ["FULL", "ABBREVIATED"].includes(preferred)
    ? preferred
    : defaultTaxKind(setting, customer);

const activeTaxInvoice = (db, repairId) =>
  db.taxInvoice.findFirst({
    where: { repairId, cancelledAt: null },
    orderBy: { id: "desc" },
  });

const latestTaxInvoice = (db, repairId) =>
  db.taxInvoice.findFirst({
    where: { repairId },
    orderBy: { id: "desc" },
  });

const cancelTaxInvoice = (tx, invoice, reason) =>
  tx.taxInvoice.update({
    where: { id: invoice.id },
    data: { cancelledAt: new Date(), cancelReason: reason },
  });

// ข้อมูลที่ใบเสร็จต้องใช้วาดใบกำกับภาษี (ต้องตรงกับที่ client/src/utils/receipt.js อ่าน)
const taxInvoiceView = (invoice, extra = {}) => ({
  number: invoice.number,
  kind: invoice.kind || "FULL",
  issuedAt: invoice.issuedAt,
  vatRate: Number(invoice.vatRate),
  baseAmount: Number(invoice.baseAmount),
  vatAmount: Number(invoice.vatAmount),
  isCopy: invoice.printCount > 0,
  ...extra,
});

const cancelActiveTaxInvoice = async (tx, repairId, reason) => {
  const active = await activeTaxInvoice(tx, repairId);
  if (active) await cancelTaxInvoice(tx, active, reason);
};

// ข้อมูลบนใบตามบิลตอนนี้ repair ต้องมีข้อมูลตาม TAX_REPAIR_INCLUDE
const taxInvoiceContent = (repair, setting, kind) => {
  const vatRate = Number(setting.rate);
  const total = Number(repair.totalPrice || 0);
  const customer = repair.customer;
  const isFull = kind === "FULL";
  return {
    kind,
    // ใบอย่างย่อไม่ต้องมีผู้ซื้อ รายงานภาษีขายรวมเป็นขายปลีก
    buyerName: isFull ? customer.name.trim() : null,
    buyerAddress: isFull ? customer.address.trim() : null,
    buyerTaxId: isFull ? customer.taxId || null : null,
    buyerBranch:
      isFull && customer.taxId ? customer.branchCode || HEAD_OFFICE : null,
    totalAmount: total,
    ...vatBreakdown(total, vatRate),
    vatRate,
    contentHash: taxContentHash(repair),
    // เก็บทั้งบิลตอนออกใบ บิลที่ยกเลิกแล้วยังพิมพ์ใบเดิมได้
    snapshot: JSON.parse(JSON.stringify(repair)),
  };
};

// บิลหนึ่งมีใบกำกับภาษีใบเดียว แก้บิลแล้วใบแก้ตาม เลขและวันที่เดิม
// ร้านพิมพ์ใบใหม่ให้ลูกค้าแล้วเรียกใบเดิมคืน ไม่ยกเลิกในระบบ
// ใบที่ยกเลิกเพราะยกเลิกบิลหรือกลับเป็นใบเสนอราคา กลับมาขายอีกก็ใช้ใบเดิม
// preferredKind = แบบที่เลือกตอนพิมพ์ ไม่ระบุ = แบบเดิมของใบ
const ensureTaxInvoice = async (
  tx,
  repair,
  setting,
  now = new Date(),
  preferredKind,
) => {
  const current = await latestTaxInvoice(tx, repair.id);
  const kind = taxInvoiceKindFor(
    setting,
    repair.customer,
    preferredKind ?? current?.kind,
  );
  if (
    current &&
    !current.cancelledAt &&
    current.contentHash === taxContentHash(repair) &&
    current.kind === kind
  ) {
    return current;
  }

  if (!kind) createError(400, BUYER_REQUIRED);
  const content = taxInvoiceContent(repair, setting, kind);

  if (current) {
    return tx.taxInvoice.update({
      where: { id: current.id },
      data: {
        ...content,
        cancelledAt: null,
        cancelReason: null,
        // ข้อมูลบนใบเปลี่ยน ใบที่พิมพ์ครั้งถัดไปคือต้นฉบับใบใหม่
        ...(current.contentHash !== content.contentHash || current.kind !== kind
          ? { printCount: 0 }
          : {}),
      },
    });
  }

  const number = await nextDocumentNo(tx, PREFIX.taxInvoice, now);
  await tx.repair.update({
    where: { id: repair.id },
    data: { receiptNo: number },
  });
  return tx.taxInvoice.create({
    data: { ...content, number, issuedAt: now, repairId: repair.id },
  });
};

// แก้บิลที่ออกใบแล้ว ใบในระบบแก้ตามทันที รายงานภาษีขายจะได้ตรงกับบิล
const syncTaxInvoice = async (tx, repairId) => {
  const active = await activeTaxInvoice(tx, repairId);
  if (!active) return;
  const repair = await tx.repair.findUnique({
    where: { id: repairId },
    include: TAX_REPAIR_INCLUDE,
  });
  if (!repair || taxContentHash(repair) === active.contentHash) return;
  const setting = await getVatSetting(tx);
  if (taxInvoiceKindFor(setting, repair.customer, active.kind)) {
    await ensureTaxInvoice(tx, repair, setting, new Date(), active.kind);
    return;
  }
  // ลบชื่อที่อยู่ลูกค้าออกก็บันทึกได้ ยอดในรายงานตามบิล ผู้ซื้อคงเดิม
  // hash ไม่เปลี่ยน ตอนพิมพ์จึงยังให้เพิ่มชื่อที่อยู่ก่อน (needsBuyer)
  const total = Number(repair.totalPrice || 0);
  await tx.taxInvoice.update({
    where: { id: active.id },
    data: { totalAmount: total, ...vatBreakdown(total, Number(setting.rate)) },
  });
};

// รับเงินแล้วยังไม่เคยพิมพ์ใบ ออกเลขไว้ให้ครบในรายงานภาษีขาย
// ไม่มีชื่อที่อยู่ลูกค้าและยังออกใบอย่างย่อไม่ได้ก็ข้าม (รายงานแจ้งให้ตามเก็บ)
const issueTaxInvoiceOnPaid = async (tx, repairId, now = new Date()) => {
  const repair = await tx.repair.findUnique({
    where: { id: repairId },
    include: TAX_REPAIR_INCLUDE,
  });
  if (repair?.status !== "PAID") return;
  const setting = await getVatSetting(tx);
  if (!taxInvoiceKindFor(setting, repair.customer)) return;
  const active = await activeTaxInvoice(tx, repairId);
  if (!active && !vatAppliesTo(setting, repair, now)) return;
  await ensureTaxInvoice(tx, repair, setting, now);
};

// ใบกำกับภาษีของบิลนี้สำหรับหน้าตัวอย่าง: ใบที่ออกแล้วและยังตรงกับบิล หรือเลขที่จะได้ถ้าพิมพ์ตอนนี้
// บิลที่ยกเลิกแสดงใบล่าสุดที่เคยออก null = ใบเสร็จแบบเดิม
const taxInvoiceForView = async (db, repair, now = new Date()) => {
  if (repair.status === "CANCELLED") {
    const latest = await latestTaxInvoice(db, repair.id);
    return latest ? taxInvoiceView(latest, { isCopy: false }) : null;
  }
  if (!TAX_STATUSES.includes(repair.status)) return null;

  const active = await activeTaxInvoice(db, repair.id);
  const setting = await getVatSetting(db);
  const canChooseKind = canChooseTaxKind(setting, repair.customer);
  if (active && active.contentHash === taxContentHash(repair)) {
    return taxInvoiceView(active, { canChooseKind });
  }
  if (!active && !vatAppliesTo(setting, repair, now)) return null;

  // ใบที่ยกเลิกไปเพราะกลับเป็นใบเสนอราคา กลับมาขายอีกจะได้ใบเดิม
  const previous = active || (await latestTaxInvoice(db, repair.id));
  const vatRate = Number(setting.rate);
  const kind = taxInvoiceKindFor(setting, repair.customer, previous?.kind);
  return {
    number:
      previous?.number ?? (await peekDocumentNo(db, PREFIX.taxInvoice, now)),
    kind: kind || "FULL",
    issuedAt: previous?.issuedAt ?? now,
    vatRate,
    ...vatBreakdown(repair.totalPrice, vatRate),
    isCopy: false,
    isPreview: true,
    needsBuyer: !kind,
    canChooseKind,
  };
};

module.exports = {
  TAX_STATUSES,
  TAX_REPAIR_INCLUDE,
  BUYER_REQUIRED,
  buyerMissing,
  taxInvoiceKindFor,
  activeTaxInvoice,
  latestTaxInvoice,
  taxInvoiceView,
  syncTaxInvoice,
  cancelActiveTaxInvoice,
  ensureTaxInvoice,
  issueTaxInvoiceOnPaid,
  taxInvoiceForView,
};
