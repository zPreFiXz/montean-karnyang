const prisma = require("../config/prisma");
const createError = require("../utils/createError");
const { getVatSetting, startKeyOf, thaiMonthRange } = require("../utils/vat");

const settingView = (setting) => ({
  startDate: startKeyOf(setting),
  rate: Number(setting.rate),
  abbreviatedEnabled: !!setting.abbreviatedEnabled,
});

exports.getVatSetting = async (req, res) => {
  res.json(settingView(await getVatSetting(prisma)));
};

exports.updateVatSetting = async (req, res) => {
  const { startDate, rate, abbreviatedEnabled } = req.body;
  // คอลัมน์เก็บแค่วันที่ แปลงเป็นเที่ยงคืน UTC วันจะได้ไม่เลื่อนตามเขตเวลา
  const data = {
    startDate: startDate ? new Date(`${startDate}T00:00:00.000Z`) : null,
    rate,
    abbreviatedEnabled,
  };
  const setting = await prisma.vatSetting.upsert({
    where: { id: 1 },
    create: { id: 1, ...data },
    update: data,
  });
  res.json({
    message: "บันทึกการตั้งค่าภาษีมูลค่าเพิ่มเรียบร้อยแล้ว",
    setting: settingView(setting),
  });
};

// รายงานภาษีขาย: ใบกำกับภาษีทุกใบที่ออกในเดือนนั้นเรียงตามเลข รวมใบที่ยกเลิก (ไม่นับยอด)
// พร้อมบิลที่รับเงินแล้วแต่ยังไม่มีใบ (ไม่มีชื่อที่อยู่ลูกค้า) ให้ตามออกใบให้ครบ
exports.getSalesTaxReport = async (req, res) => {
  const range = thaiMonthRange(req.query.month);
  if (!range) createError(400, "กรุณาเลือกเดือน");
  const { from, to } = range;
  const setting = await getVatSetting(prisma);

  const invoices = await prisma.taxInvoice.findMany({
    where: { issuedAt: { gte: from, lt: to } },
    orderBy: { number: "asc" },
    select: {
      id: true,
      number: true,
      issuedAt: true,
      repairId: true,
      buyerName: true,
      buyerTaxId: true,
      buyerBranch: true,
      totalAmount: true,
      baseAmount: true,
      vatAmount: true,
      vatRate: true,
      kind: true,
      cancelledAt: true,
      cancelReason: true,
    },
  });

  const startDate = setting.startDate ? new Date(setting.startDate) : null;
  const missing = startDate
    ? await prisma.repair.findMany({
        where: {
          status: "PAID",
          paidAt: { gte: from > startDate ? from : startDate, lt: to },
          taxInvoices: { none: { cancelledAt: null } },
        },
        orderBy: { paidAt: "asc" },
        select: {
          id: true,
          receiptNo: true,
          jobNo: true,
          totalPrice: true,
          paidAt: true,
          customer: { select: { name: true } },
          vehicle: {
            select: {
              licensePlate: { select: { plateNumber: true, province: true } },
            },
          },
        },
      })
    : [];

  res.json({
    setting: settingView(setting),
    invoices: invoices.map((invoice) => ({
      ...invoice,
      baseAmount: Number(invoice.baseAmount),
      vatAmount: Number(invoice.vatAmount),
      vatRate: Number(invoice.vatRate),
    })),
    missing,
  });
};
