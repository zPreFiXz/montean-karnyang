const prisma = require("../config/prisma");
const createError = require("../utils/createError");
const { thaiMonthRange } = require("../utils/vat");

const view = (row) => ({
  ...row,
  // คอลัมน์ DATE อ่านออกมาเป็นเที่ยงคืน UTC ของวันนั้น
  issuedAt: new Date(row.issuedAt).toISOString().slice(0, 10),
  baseAmount: Number(row.baseAmount),
  vatAmount: Number(row.vatAmount),
});

const dataOf = (body) => ({
  taxMonth: body.taxMonth,
  issuedAt: new Date(`${body.issuedAt}T00:00:00.000Z`),
  number: body.number,
  sellerName: body.sellerName,
  sellerTaxId: body.sellerTaxId,
  sellerBranchCode: body.sellerBranchCode,
  baseAmount: body.baseAmount,
  vatAmount: body.vatAmount,
});

const idOf = (req) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) createError(400, "ไม่พบใบกำกับภาษีซื้อ");
  return id;
};

// เลขที่ใบซ้ำได้ถ้าคนละผู้ขาย ซ้ำในผู้ขายเดียวกัน = บันทึกใบเดิมสองครั้ง
const saveOrDuplicate = async (save, body) => {
  try {
    return await save();
  } catch (error) {
    if (error?.code === "P2002") {
      createError(
        409,
        `ใบกำกับภาษีเลขที่ ${body.number} ของผู้ขายรายนี้บันทึกไว้แล้ว`,
      );
    }
    throw error;
  }
};

exports.getPurchaseTaxReport = async (req, res) => {
  const month = req.query.month;
  if (!thaiMonthRange(month)) createError(400, "กรุณาเลือกเดือน");

  const [invoices, sellers] = await Promise.all([
    prisma.purchaseTaxInvoice.findMany({
      where: { taxMonth: month },
      orderBy: [{ issuedAt: "asc" }, { id: "asc" }],
    }),
    // ผู้ขายที่เคยบันทึก ให้เลือกซ้ำได้โดยไม่ต้องพิมพ์เลขผู้เสียภาษีใหม่
    prisma.purchaseTaxInvoice.findMany({
      distinct: ["sellerTaxId", "sellerBranchCode"],
      orderBy: { updatedAt: "desc" },
      select: { sellerName: true, sellerTaxId: true, sellerBranchCode: true },
      take: 200,
    }),
  ]);

  res.json({
    invoices: invoices.map(view),
    sellers,
  });
};

exports.createPurchaseTaxInvoice = async (req, res) => {
  const invoice = await saveOrDuplicate(
    () => prisma.purchaseTaxInvoice.create({ data: dataOf(req.body) }),
    req.body,
  );
  res.status(201).json({
    message: "บันทึกใบกำกับภาษีซื้อเรียบร้อยแล้ว",
    invoice: view(invoice),
  });
};

exports.updatePurchaseTaxInvoice = async (req, res) => {
  const id = idOf(req);
  const found = await prisma.purchaseTaxInvoice.findUnique({ where: { id } });
  if (!found) createError(404, "ไม่พบใบกำกับภาษีซื้อ");
  const invoice = await saveOrDuplicate(
    () =>
      prisma.purchaseTaxInvoice.update({
        where: { id },
        data: dataOf(req.body),
      }),
    req.body,
  );
  res.json({
    message: "บันทึกใบกำกับภาษีซื้อเรียบร้อยแล้ว",
    invoice: view(invoice),
  });
};

exports.deletePurchaseTaxInvoice = async (req, res) => {
  const id = idOf(req);
  const found = await prisma.purchaseTaxInvoice.findUnique({ where: { id } });
  if (!found) createError(404, "ไม่พบใบกำกับภาษีซื้อ");
  await prisma.purchaseTaxInvoice.delete({ where: { id } });
  res.json({ message: "ลบใบกำกับภาษีซื้อเรียบร้อยแล้ว" });
};
