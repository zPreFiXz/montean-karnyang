const { test } = require("node:test");
const assert = require("node:assert");
const {
  billTotalOf,
  syncEstimatePartPrices,
} = require("../utils/estimatePrices");

// ฐานข้อมูลจำลองในหน่วยความจำ รองรับเฉพาะคำสั่งที่ฟังก์ชันนี้ใช้
const fakeDb = () => {
  const repairs = [
    { id: 1, status: "ESTIMATE", totalPrice: 2000 },
    { id: 2, status: "IN_PROGRESS", totalPrice: 750 },
    { id: 3, status: "ESTIMATE", totalPrice: 700 },
  ];
  const items = [
    { id: 1, repairId: 1, partId: 9, unitPrice: 750, quantity: "2" },
    { id: 2, repairId: 1, partId: null, unitPrice: 500, quantity: "1" },
    { id: 3, repairId: 2, partId: 9, unitPrice: 750, quantity: "1" },
    { id: 4, repairId: 3, partId: 9, unitPrice: 700, quantity: "1" },
  ];
  const statusOf = (repairId) => repairs.find((r) => r.id === repairId).status;
  return {
    repairs,
    items,
    repairItem: {
      findMany: async ({ where }) =>
        items.filter(
          (i) =>
            i.partId === where.partId &&
            i.unitPrice !== where.unitPrice.not &&
            statusOf(i.repairId) === where.repair.status,
        ),
      updateMany: async ({ where, data }) => {
        for (const i of items) {
          if (
            i.partId === where.partId &&
            i.unitPrice !== where.unitPrice.not &&
            where.repairId.in.includes(i.repairId)
          ) {
            Object.assign(i, data);
          }
        }
      },
    },
    repair: {
      findMany: async ({ where }) =>
        repairs
          .filter((r) => where.id.in.includes(r.id))
          .map((r) => ({
            id: r.id,
            repairItems: items.filter((i) => i.repairId === r.id),
          })),
      update: async ({ where, data }) =>
        Object.assign(
          repairs.find((r) => r.id === where.id),
          data,
        ),
    },
  };
};

test("ยอดรวมบิลคิดจากราคาต่อหน่วยคูณจำนวน", () => {
  assert.equal(
    billTotalOf([
      { unitPrice: 350, quantity: "1.5" },
      { unitPrice: 100, quantity: "2" },
    ]),
    725,
  );
});

test("ใบเสนอราคาทุกใบเปลี่ยนตามราคาขายใหม่", async () => {
  const db = fakeDb();
  const changed = await syncEstimatePartPrices(db, 9, 790);
  assert.equal(changed, 2);
  assert.equal(db.items[0].unitPrice, 790);
  assert.equal(db.repairs[0].totalPrice, 790 * 2 + 500);
  // บิลที่เริ่มงานแล้วไม่แตะ
  assert.equal(db.items[2].unitPrice, 750);
  assert.equal(db.repairs[1].totalPrice, 750);
  // ราคาในบิลไม่ตรงกับราคาเดิมก็เปลี่ยนตามสต็อก
  assert.equal(db.items[3].unitPrice, 790);
  assert.equal(db.repairs[2].totalPrice, 790);
});

test("ราคาเท่าเดิม แก้เฉพาะใบที่ราคาไม่ตรง", async () => {
  const db = fakeDb();
  assert.equal(await syncEstimatePartPrices(db, 9, 750), 1);
  assert.equal(db.items[3].unitPrice, 750);
  assert.equal(db.items[0].unitPrice, 750);
});
