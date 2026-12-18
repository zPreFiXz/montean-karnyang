const { test } = require("node:test");
const assert = require("node:assert");
const {
  laborTypesOf,
  similarityOf,
  suggestLabor,
} = require("../utils/laborSuggestion");

test("นับชนิดอะไหล่จากคำแรกของชื่อ เฉพาะหมวดช่วงล่างและโช้คอัพ", () => {
  assert.deepEqual(
    laborTypesOf([
      { name: "ลูกหมากแร็ค Vigo", categoryName: "ช่วงล่าง", quantity: 1 },
      { name: "ลูกหมากแร็ค Vigo", categoryName: "ช่วงล่าง", quantity: "1" },
      { name: "โช้คหน้า Vigo", categoryName: "โช้คอัพ", quantity: 1 },
      { name: "ผ้าเบรกหน้า Vigo", categoryName: "เบรก", quantity: 1 },
    ]),
    { ลูกหมากแร็ค: 2, โช้คหน้า: 1 },
  );
});

test("ชุดเดียวกันได้ 1 ซ้อนกันครึ่งเดียวได้ 0.5", () => {
  assert.equal(similarityOf({ a: 2 }, { a: 2 }), 1);
  assert.equal(similarityOf({ a: 2 }, { a: 1 }), 0.5);
  assert.equal(similarityOf({ a: 2 }, { a: 2, b: 2 }), 0.5);
  assert.equal(similarityOf({ a: 2 }, { b: 2 }), 0);
});

const bill = (repairId, labor, types, model = "Vigo", date = "2026-11-01") => ({
  repairId,
  labor,
  types,
  brand: "Toyota",
  model,
  date,
});

const ask = (history) =>
  suggestLabor(
    { types: { ลูกหมากแร็ค: 2 }, brand: "Toyota", model: "Vigo" },
    history,
  );
const ids = (result) => result.bills.map((b) => b.repairId);

test("รถรุ่นนี้อะไหล่ชุดเดียวกันมาก่อน", () => {
  const result = ask([
    bill(1, 450, { ลูกหมากแร็ค: 2 }, "Revo"),
    bill(2, 650, { ลูกหมากแร็ค: 2 }, "Vigo"),
    bill(3, 950, { ลูกหมากแร็ค: 2, คันชักนอก: 2 }, "Vigo"),
    bill(4, 1250, { โช้คหน้า: 2 }, "Vigo"),
    bill(5, 0, { ลูกหมากแร็ค: 2 }, "Vigo"),
  ]);
  assert.deepEqual(ids(result), [2]);
  assert.equal(result.sameModel, true);
  assert.equal(result.exact, true);
  assert.equal(result.min, 650);
  assert.equal(result.max, 650);
});

test("รถรุ่นนี้งานใกล้เคียง มาก่อนรุ่นอื่นที่อะไหล่ชุดเดียวกัน", () => {
  const result = ask([
    bill(1, 450, { ลูกหมากแร็ค: 2 }, "Revo"),
    bill(3, 950, { ลูกหมากแร็ค: 2, คันชักนอก: 2 }, "Vigo"),
  ]);
  assert.deepEqual(ids(result), [3]);
  assert.equal(result.sameModel, true);
  assert.equal(result.exact, false);
});

test("ไม่มีรถรุ่นนี้ ใช้รุ่นอื่นที่อะไหล่ชุดเดียวกันก่อน", () => {
  const result = ask([
    bill(1, 450, { ลูกหมากแร็ค: 2 }, "Revo"),
    bill(6, 750, { ลูกหมากแร็ค: 1 }, "Navara"),
  ]);
  assert.deepEqual(ids(result), [1]);
  assert.equal(result.sameModel, false);
  assert.equal(result.exact, true);
});

test("บิลที่ไม่มีอะไหล่ช่วงล่างไม่แนะนำ", () => {
  assert.deepEqual(suggestLabor({ types: {} }, [bill(1, 650, { a: 1 })]), {
    min: null,
    max: null,
    sameModel: false,
    exact: false,
    bills: [],
  });
});
