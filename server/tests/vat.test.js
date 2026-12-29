// ใบกำกับภาษี: ถอดภาษีจากยอดรวม ออกเลขตอนพิมพ์ แก้บิลแล้วยกเลิกใบเดิม พิมพ์ใหม่ได้เลขใหม่ที่อ้างใบเดิม
// ใช้ฐานข้อมูลจำลองในหน่วยความจำ ไม่ต้องต่อ MySQL
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  vatBreakdown,
  isValidTaxId,
  branchLabel,
  vatAppliesTo,
  taxContentHash,
} = require("../utils/vat");
const {
  ensureTaxInvoice,
  syncTaxInvoice,
  cancelActiveTaxInvoice,
  issueTaxInvoiceOnPaid,
  taxInvoiceForView,
} = require("../utils/taxInvoice");

test("ถอดภาษีจากยอดรวม ผลรวมเท่ายอดเสมอ", () => {
  assert.deepEqual(vatBreakdown(6950, 7), {
    baseAmount: 6495.33,
    vatAmount: 454.67,
  });
  assert.deepEqual(vatBreakdown(107, 7), { baseAmount: 100, vatAmount: 7 });
  for (let total = 1; total < 3000; total += 37) {
    const { baseAmount, vatAmount } = vatBreakdown(total, 7);
    assert.equal(Math.round((baseAmount + vatAmount) * 100), total * 100);
  }
});

test("ตรวจหลักสุดท้ายของเลขประจำตัวผู้เสียภาษี", () => {
  assert.equal(isValidTaxId("0105550123451"), true);
  assert.equal(isValidTaxId("3330300325021"), true);
  assert.equal(isValidTaxId("0105550123452"), false);
  assert.equal(isValidTaxId("010555012345"), false);
});

test("สาขาว่างหรือ 00000 เป็นสำนักงานใหญ่", () => {
  assert.equal(branchLabel(null), "สำนักงานใหญ่");
  assert.equal(branchLabel("00000"), "สำนักงานใหญ่");
  assert.equal(branchLabel("00002"), "สาขาที่ 00002");
});

test("ใช้ภาษีตั้งแต่วันจด ตามเวลาไทย บิลที่รับเงินก่อนวันจดเป็นใบเสร็จเดิม", () => {
  const setting = { startDate: new Date("2027-01-01T00:00:00.000Z") };
  // 31 ธ.ค. 23:30 เวลาไทย ยังไม่ถึงวันจด
  assert.equal(
    vatAppliesTo(setting, {}, new Date("2026-12-31T16:30:00.000Z")),
    false,
  );
  // 1 ม.ค. 00:30 เวลาไทย
  assert.equal(
    vatAppliesTo(setting, {}, new Date("2026-12-31T17:30:00.000Z")),
    true,
  );
  assert.equal(
    vatAppliesTo(
      setting,
      { paidAt: new Date("2026-12-30T03:00:00.000Z") },
      new Date("2027-01-05T03:00:00.000Z"),
    ),
    false,
  );
  assert.equal(vatAppliesTo({ startDate: null }, {}, new Date()), false);
});

const bill = (extra = {}) => ({
  id: 7,
  status: "PAID",
  type: "GENERAL",
  totalPrice: 6950,
  depositAmount: null,
  paidAt: new Date("2027-01-15T03:00:00.000Z"),
  customer: {
    name: "บริษัท ศรีสะเกษขนส่ง จำกัด",
    address: "99 ถนนกสิกรรม",
    taxId: "0105550123451",
    branchCode: null,
    phoneNumber: "0812345678",
  },
  vehicle: null,
  repairItems: [
    { id: 1, itemName: "ลูกหมากปีกนกล่าง", quantity: 2, unitPrice: 1200 },
    { id: 2, itemName: "ค่าแรง", quantity: 1, unitPrice: 4550 },
  ],
  ...extra,
});

const fakeDb = (repair) => {
  const invoices = [];
  const counters = new Map();
  const withReplaces = (row) =>
    row && {
      ...row,
      replaces: row.replacesId
        ? { number: invoices.find((i) => i.id === row.replacesId).number }
        : null,
    };
  const matches = (row, where) =>
    row.repairId === where.repairId &&
    (where.cancelledAt !== null || row.cancelledAt === null);
  return {
    invoices,
    repair,
    vatSetting: {
      findUnique: async () => ({
        startDate: new Date("2027-01-01T00:00:00.000Z"),
        rate: 7,
      }),
    },
    documentCounter: {
      findUnique: async ({ where }) =>
        counters.get(where.prefix_period.prefix + where.prefix_period.period) ||
        null,
      upsert: async ({ where, create }) => {
        const key = where.prefix_period.prefix + where.prefix_period.period;
        const row = counters.get(key) || { ...create, lastNo: 0 };
        row.lastNo += 1;
        counters.set(key, row);
        return row;
      },
    },
    repair: {
      findUnique: async () => repair,
      update: async ({ data }) => Object.assign(repair, data),
    },
    taxInvoice: {
      findFirst: async ({ where }) =>
        withReplaces(
          [...invoices].reverse().find((row) => matches(row, where)) || null,
        ),
      create: async ({ data }) => {
        const row = {
          id: invoices.length + 1,
          printCount: 0,
          cancelledAt: null,
          ...data,
        };
        invoices.push(row);
        return withReplaces(row);
      },
      update: async ({ where, data }) =>
        Object.assign(
          invoices.find((row) => row.id === where.id),
          data,
        ),
    },
  };
};

// ฐานข้อมูลเดียวกัน (ตัวนับเลขและใบที่ออก) แต่เป็นบิลอีกใบ
const fakeDbWith = (db, repair) => ({
  ...db,
  repair: {
    findUnique: async () => repair,
    update: async ({ data }) => Object.assign(repair, data),
  },
});

const setting = { startDate: new Date("2027-01-01T00:00:00.000Z"), rate: 7 };
const now = new Date("2027-01-15T04:00:00.000Z");

test("พิมพ์ครั้งแรกออกเลข RE ลงบิล พิมพ์ซ้ำโดยไม่แก้บิลได้ใบเดิม", async () => {
  const repair = bill();
  const db = fakeDb(repair);
  const first = await ensureTaxInvoice(db, repair, setting, now);
  assert.equal(first.number, "RE-7001-0001");
  assert.equal(repair.receiptNo, "RE-7001-0001");
  assert.equal(first.baseAmount, 6495.33);
  assert.equal(first.vatAmount, 454.67);
  assert.equal(first.buyerBranch, "00000");
  const again = await ensureTaxInvoice(db, repair, setting, now);
  assert.equal(again.id, first.id);
  assert.equal(db.invoices.length, 1);
});

test("แก้บิลหลังออกใบ ใบในระบบแก้ตาม เลขและวันที่เดิม ไม่ยกเลิก", async () => {
  const repair = bill();
  const db = fakeDb(repair);
  await ensureTaxInvoice(db, repair, setting, now);
  db.invoices[0].printCount = 1;

  // แก้ข้อความที่ไม่ได้พิมพ์บนใบ ใบไม่เปลี่ยน
  repair.description = "ลูกค้าบอกให้เช็กเสียงดัง";
  await syncTaxInvoice(db, 7);
  assert.equal(db.invoices[0].printCount, 1);

  repair.repairItems = [
    ...repair.repairItems,
    { id: 3, itemName: "ตั้งศูนย์", quantity: 1, unitPrice: 400 },
  ];
  repair.totalPrice = 7350;
  await syncTaxInvoice(db, 7);
  assert.equal(db.invoices.length, 1);
  const [invoice] = db.invoices;
  assert.equal(invoice.cancelledAt, null);
  assert.equal(invoice.number, "RE-7001-0001");
  assert.deepEqual(invoice.issuedAt, now);
  assert.equal(invoice.totalAmount, 7350);
  // พิมพ์ครั้งถัดไปเป็นต้นฉบับของใบใหม่
  assert.equal(invoice.printCount, 0);

  const next = bill({ id: 8 });
  const nextInvoice = await ensureTaxInvoice(
    fakeDbWith(db, next),
    next,
    setting,
    now,
  );
  assert.equal(nextInvoice.number, "RE-7001-0002");
});

test("ออกใบเต็มรูปแล้ว ลบที่อยู่ลูกค้าออกก็แก้บิลได้ ยอดตามบิล พิมพ์ต้องใส่ที่อยู่ก่อน", async () => {
  const repair = bill();
  const db = fakeDb(repair);
  await ensureTaxInvoice(db, repair, setting, now);
  repair.customer = { ...repair.customer, address: "" };
  repair.totalPrice = 7000;
  await syncTaxInvoice(db, 7);
  assert.equal(db.invoices[0].totalAmount, 7000);
  assert.equal(db.invoices[0].cancelledAt, null);
  const view = await taxInvoiceForView(db, repair, now);
  assert.equal(view.needsBuyer, true);
  await assert.rejects(ensureTaxInvoice(db, repair, setting, now), /ที่อยู่/);
});

test("ไม่มีชื่อหรือที่อยู่ผู้ซื้อ ออกใบเต็มรูปไม่ได้", async () => {
  const repair = bill({ customer: { name: "สมชาย", address: "" } });
  const db = fakeDb(repair);
  await assert.rejects(ensureTaxInvoice(db, repair, setting, now), /ที่อยู่/);
  // รับเงินแล้วข้ามไปก่อน ไม่ให้การรับเงินล้ม
  await issueTaxInvoiceOnPaid(db, 7, now);
  assert.equal(db.invoices.length, 0);
});

test("รับเงินแล้วยังไม่เคยพิมพ์ ออกเลขไว้ให้ พิมพ์ครั้งแรกยังเป็นต้นฉบับ", async () => {
  const repair = bill();
  const db = fakeDb(repair);
  await issueTaxInvoiceOnPaid(db, 7, now);
  assert.equal(db.invoices.length, 1);
  const view = await taxInvoiceForView(db, repair, now);
  assert.equal(view.isCopy, false);
  assert.equal(view.isPreview, undefined);
});

test("บิลที่รับเงินก่อนวันจดเป็นใบเสร็จแบบเดิม", async () => {
  const repair = bill({ paidAt: new Date("2026-12-20T03:00:00.000Z") });
  const db = fakeDb(repair);
  assert.equal(await taxInvoiceForView(db, repair, now), null);
  await issueTaxInvoiceOnPaid(db, 7, now);
  assert.equal(db.invoices.length, 0);
});

test("ลำดับรายการในบิลไม่ทำให้ใบเปลี่ยน แต่ข้อมูลผู้ซื้อเปลี่ยนแล้วต้องออกใหม่", () => {
  const repair = bill();
  const reversed = {
    ...repair,
    repairItems: [...repair.repairItems].reverse(),
  };
  assert.equal(taxContentHash(repair), taxContentHash(reversed));
  const moved = bill({ customer: { ...repair.customer, branchCode: "00003" } });
  assert.notEqual(taxContentHash(repair), taxContentHash(moved));
});

const walkIn = () =>
  bill({ customer: { name: null, address: null, phoneNumber: "0812345678" } });
const abbreviatedSetting = { ...setting, abbreviatedEnabled: true };

test("ไม่มีชื่อที่อยู่ลูกค้า ได้อนุมัติ ภ.พ.06 แล้ว ออกใบอย่างย่อเลขชุดเดียวกับใบเต็มรูป", async () => {
  const repair = walkIn();
  const db = fakeDb(repair);
  const invoice = await ensureTaxInvoice(db, repair, abbreviatedSetting, now);
  assert.equal(invoice.kind, "ABBREVIATED");
  assert.equal(invoice.number, "RE-7001-0001");
  assert.equal(invoice.buyerName, null);
  // ใบเต็มรูปใบถัดไปนับเลขต่อกัน
  const company = bill({ id: 8 });
  const full = await ensureTaxInvoice(
    fakeDbWith(db, company),
    company,
    abbreviatedSetting,
    now,
  );
  assert.equal(full.number, "RE-7001-0002");
});

test("ลูกค้าขอใบเต็มรูปทีหลัง แก้บิลใส่ชื่อที่อยู่ ใบอย่างย่อเปลี่ยนเป็นเต็มรูปเลขเดิม", async () => {
  const repair = walkIn();
  const db = fakeDb(repair);
  await ensureTaxInvoice(db, repair, abbreviatedSetting, now);
  repair.customer = bill().customer;
  // บันทึกบิลแล้วใบยังเป็นแบบเดิม เลือกเต็มรูปตอนพิมพ์
  await syncTaxInvoice(fakeDbWith(db, repair), 7);
  const full = await ensureTaxInvoice(
    db,
    repair,
    abbreviatedSetting,
    now,
    "FULL",
  );
  assert.equal(full.kind, "FULL");
  assert.equal(full.number, "RE-7001-0001");
  assert.equal(full.buyerName, repair.customer.name);
  assert.equal(db.invoices.length, 1);
});

test("ยังไม่ได้อนุมัติใบอย่างย่อ บิลไม่มีชื่อที่อยู่ยังพิมพ์ใบไม่ได้", async () => {
  const repair = walkIn();
  const db = fakeDb(repair);
  const view = await taxInvoiceForView(db, repair, now);
  assert.equal(view.needsBuyer, true);
  await assert.rejects(ensureTaxInvoice(db, repair, setting, now), /ที่อยู่/);
});

test("กลับเป็นใบเสนอราคาแล้วกลับมาขาย ได้ใบเดิม ไม่ออกเลขใหม่", async () => {
  const repair = bill();
  const db = fakeDb(repair);
  const first = await ensureTaxInvoice(db, repair, setting, now);
  await cancelActiveTaxInvoice(db, 7, "เปลี่ยนเป็นใบเสนอราคา");
  assert.ok(db.invoices[0].cancelledAt);
  const again = await ensureTaxInvoice(db, repair, setting, now);
  assert.equal(again.id, first.id);
  assert.equal(again.cancelledAt, null);
  assert.equal(db.invoices.length, 1);
});

test("ใช้ใบอย่างย่อได้ ค่าเริ่มต้นเต็มรูปเฉพาะลูกค้ามีเลขผู้เสียภาษีหรือหน่วยงาน เลือกเองตอนพิมพ์ได้", async () => {
  const company = bill();
  const person = bill({
    id: 8,
    customer: { name: "สมศรี", address: "1 ม.2", taxId: null },
  });
  const db = fakeDb(company);
  const full = await ensureTaxInvoice(db, company, abbreviatedSetting, now);
  assert.equal(full.kind, "FULL");
  const short = await ensureTaxInvoice(
    fakeDbWith(db, person),
    person,
    abbreviatedSetting,
    now,
  );
  assert.equal(short.kind, "ABBREVIATED");
  // บริษัทขอใบอย่างย่อ เลขเดิม พิมพ์ใหม่เป็นต้นฉบับ
  db.invoices[0].printCount = 2;
  const switched = await ensureTaxInvoice(
    db,
    company,
    abbreviatedSetting,
    now,
    "ABBREVIATED",
  );
  assert.equal(switched.kind, "ABBREVIATED");
  assert.equal(switched.number, "RE-7001-0001");
  assert.equal(switched.printCount, 0);
  // ไม่ได้เปิดใช้ใบอย่างย่อ เลือกอย่างย่อไม่ได้
  const forced = await ensureTaxInvoice(
    fakeDbWith(db, person),
    person,
    setting,
    now,
    "ABBREVIATED",
  );
  assert.equal(forced.kind, "FULL");
});
