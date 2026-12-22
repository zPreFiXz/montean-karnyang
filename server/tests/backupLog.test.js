const { test } = require("node:test");
const assert = require("node:assert");
const { dayHeaderFor, lineOf } = require("../utils/backupLog");

const now = new Date(2026, 11, 23, 7, 0, 5);

test("บรรทัดมีแค่เวลา", () => {
  assert.equal(
    lineOf("สำรองข้อมูลสำเร็จ", now),
    `${now.toLocaleTimeString("th-TH")} สำรองข้อมูลสำเร็จ\n`,
  );
  assert.ok(!lineOf("x", now).includes("2569"));
});

test("เขียนล่าสุดเมื่อวาน คั่นด้วยบรรทัดว่างและหัววันเดือนเต็ม", () => {
  assert.equal(
    dayHeaderFor(new Date(2026, 11, 22, 23, 0), now),
    "\n----- 23 ธันวาคม 2569 -----\n",
  );
});

test("วันเดียวกันไม่ต้องมีหัววัน", () => {
  assert.equal(dayHeaderFor(new Date(2026, 11, 23, 0, 30), now), "");
});

test("ยังไม่มีไฟล์ ใส่หัววันไม่มีบรรทัดว่างนำหน้า", () => {
  assert.equal(dayHeaderFor(null, now), "----- 23 ธันวาคม 2569 -----\n");
});
