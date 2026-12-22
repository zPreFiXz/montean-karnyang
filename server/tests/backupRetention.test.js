const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  backupBaseName,
  backupPrefixesOf,
  dayFolderOf,
  filesToRemove,
  removeOldBackups,
} = require("../utils/backupRetention");

const DB = "montean_karnyang";
const SUFFIX = ".zip";
// stamp = YYYYMMDDHHmm แปลงเป็นชื่อแบบใหม่ ส่วน legacy() เป็นชื่อแบบเดิม
const file = (stamp) => {
  const [, y, mo, d, h, mi] = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/
    .exec(stamp)
    .map(Number);
  return `${backupBaseName(DB, new Date(y, mo - 1, d, h, mi))}${SUFFIX}`;
};
const legacy = (stamp) => `dump-${DB}-${stamp}${SUFFIX}`;
const options = {
  prefixes: backupPrefixesOf(DB),
  suffix: SUFFIX,
  now: new Date(2026, 11, 22, 12, 0),
  keepAllDays: 7,
  keepDays: 30,
};

test("7 วันล่าสุดเก็บทุกไฟล์", () => {
  const names = [
    file("202612220900"),
    file("202612221100"),
    file("202612160900"),
  ];
  assert.deepEqual(filesToRemove(names, options), []);
});

test("เก่ากว่า 7 วัน เหลือไฟล์ล่าสุดของวัน", () => {
  const names = [
    file("202612100900"),
    file("202612101100"),
    file("202612101900"),
    file("202612090900"),
  ];
  assert.deepEqual(filesToRemove(names, options).sort(), [
    file("202612100900"),
    file("202612101100"),
  ]);
});

test("เก่ากว่า 30 วันลบทิ้ง ไฟล์อื่นในโฟลเดอร์ไม่แตะ", () => {
  const names = [
    file("202611150900"),
    file("202611250900"),
    "backup.log",
    `${file("202611150900")}.part`,
  ];
  assert.deepEqual(filesToRemove(names, options), [file("202611150900")]);
});

test("โฟลเดอร์รายวันตั้งชื่อ ปี-เดือน-วัน เติมศูนย์", () => {
  assert.equal(dayFolderOf(new Date(2026, 0, 5, 9, 0)), "2026-01-05");
});

test("ลบไฟล์หมดอายุในโฟลเดอร์รายวันและชั้นบนสุด โฟลเดอร์ว่างหายตาม", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "backup-test-"));
  try {
    const put = (folder, name) => {
      fs.mkdirSync(path.join(dir, folder), { recursive: true });
      fs.writeFileSync(path.join(dir, folder, name), "x");
    };
    put("2026-12-22", file("202612220900"));
    put("2026-12-10", file("202612100900"));
    put("2026-12-10", file("202612101900"));
    put("2026-11-15", file("202611150900"));
    put("", legacy("202611140900"));
    put("", "backup.log");

    const removed = await removeOldBackups(dir, options);
    assert.equal(removed, 3);
    assert.deepEqual(fs.readdirSync(dir).sort(), [
      "2026-12-10",
      "2026-12-22",
      "backup.log",
    ]);
    assert.deepEqual(fs.readdirSync(path.join(dir, "2026-12-10")), [
      file("202612101900"),
    ]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("ชื่อไฟล์อ่านวันเวลาได้ เวลาไม่มี ':' ที่วินโดวส์ห้าม", () => {
  assert.equal(
    backupBaseName(DB, new Date(2026, 11, 22, 9, 5)),
    "montean_karnyang_2026-12-22_09-05",
  );
});

test("ไฟล์ชื่อแบบเดิมยังหมดอายุตามกฎเดียวกัน", () => {
  const names = [legacy("202612100900"), file("202612101900")];
  assert.deepEqual(filesToRemove(names, options), [legacy("202612100900")]);
});
