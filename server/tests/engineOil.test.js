const { test } = require("node:test");
const assert = require("node:assert");
const { engineOilLitersOf, engineOilRangeOf } = require("../utils/engineOil");

test("นับลิตรจากชุดน้ำมัน ขายเป็นลิตร และขนาดในชื่อ", () => {
  assert.equal(
    engineOilLitersOf({
      itemName: "(8L) ชุดน้ำมันเครื่อง",
      quantity: 1,
      part: { oilLiters: "8" },
    }),
    8,
  );
  assert.equal(
    engineOilLitersOf({
      itemName: "VALVOLINE น้ำมันเครื่อง DIESEL300 (15W40)",
      itemUnit: "ลิตร",
      quantity: "6.5",
    }),
    6.5,
  );
  assert.equal(
    engineOilLitersOf({
      itemName: "น้ำมันเครื่อง (6+3/9L)",
      itemUnit: "ชุด",
      quantity: 1,
    }),
    9,
  );
});

test("ไม่นับกรอง น็อต ค่าแรง และน้ำมันอื่น", () => {
  for (const item of [
    { itemName: "กรองน้ำมันเครื่อง", itemUnit: "ลิตร", quantity: 1 },
    { itemName: "SST น็อตถ่ายน้ำมันเครื่อง TFR", itemUnit: "ตัว", quantity: 1 },
    { itemName: "ค่าแรงเปลี่ยนน้ำมันเครื่อง", serviceId: 3, quantity: 1 },
    {
      itemName: "VALVOLINE น้ำมันเกียร์ (80W90)",
      itemUnit: "ลิตร",
      quantity: 2,
    },
  ]) {
    assert.equal(engineOilLitersOf(item), 0, item.itemName);
  }
});

test("ช่วงลิตรต่อบิล ไม่นับบิลที่เติมแค่ 1 ลิตร", () => {
  const range = engineOilRangeOf([
    { repairId: 1, itemName: "น้ำมันเครื่อง", itemUnit: "ลิตร", quantity: 6 },
    { repairId: 1, itemName: "น้ำมันเครื่อง", itemUnit: "ลิตร", quantity: 1 },
    {
      repairId: 2,
      itemName: "(8L) ชุดน้ำมันเครื่อง",
      quantity: 1,
      part: { oilLiters: 8 },
    },
    { repairId: 3, itemName: "น้ำมันเครื่อง", itemUnit: "ลิตร", quantity: 1 },
  ]);
  assert.deepEqual(range, { min: 7, max: 8, billCount: 2 });
  assert.deepEqual(engineOilRangeOf([]), {
    min: null,
    max: null,
    billCount: 0,
  });
});
