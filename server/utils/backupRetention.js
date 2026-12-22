const fsp = require("fs/promises");
const path = require("path");

const pad = (n) => String(n).padStart(2, "0");

// ชื่อไฟล์ (ไม่รวมนามสกุล) เช่น montean_karnyang_2026-12-22_09-00 อ่านวันเวลาได้ทันที
// เวลาใช้ขีดแทน ":" เพราะวินโดวส์ห้ามใช้ ":" ในชื่อไฟล์
const backupBaseName = (database, date) =>
  `${database}_${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}`;

// ชื่อแบบใหม่ และแบบเดิม dump-<db>-YYYYMMDDHHmm ที่ยังค้างอยู่ ให้หมดอายุตามกันไป
const backupPrefixesOf = (database) => [`${database}_`, `dump-${database}-`];

// อ่านเวลาจากชื่อ ไม่ใช้เวลาไฟล์ เพราะสำเนาใน Google Drive เวลาไฟล์อาจเปลี่ยน
const timeOf = (name, prefixes, suffix) => {
  if (!name.endsWith(suffix)) return null;
  const prefix = prefixes.find((candidate) => name.startsWith(candidate));
  if (!prefix) return null;
  const matched = /^(\d{4})-?(\d{2})-?(\d{2})_?(\d{2})-?(\d{2})$/.exec(
    name.slice(prefix.length, -suffix.length),
  );
  if (!matched) return null;
  const [, y, mo, d, h, mi] = matched.map(Number);
  return new Date(y, mo - 1, d, h, mi);
};

// โฟลเดอร์ของแต่ละวัน ปี ค.ศ. แบบเดียวกับชื่อไฟล์ เรียงตามชื่อแล้วได้ลำดับวันพอดี
const DAY_FOLDER_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const dayFolderOf = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const dayKeyOf = (date) =>
  `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

// ไม่เกิน keepAllDays วันเก็บทุกไฟล์ เก่ากว่านั้นเหลือไฟล์ล่าสุดของแต่ละวันจนครบ keepDays วัน แล้วลบทิ้ง
const filesToRemove = (
  names,
  { prefixes, suffix, now = new Date(), keepAllDays, keepDays },
) => {
  const allCutoff = now.getTime() - keepAllDays * 86_400_000;
  const dailyCutoff = now.getTime() - keepDays * 86_400_000;
  const backups = names
    .map((name) => ({ name, time: timeOf(name, prefixes, suffix) }))
    .filter((backup) => backup.time)
    .sort((a, b) => b.time - a.time);

  const keptDays = new Set();
  const remove = [];
  for (const backup of backups) {
    const time = backup.time.getTime();
    if (time >= allCutoff) continue;
    if (time < dailyCutoff) {
      remove.push(backup.name);
      continue;
    }
    const day = dayKeyOf(backup.time);
    if (keptDays.has(day)) remove.push(backup.name);
    else keptDays.add(day);
  }
  return remove;
};

// ไฟล์อยู่ในโฟลเดอร์รายวัน ไฟล์รุ่นก่อนที่วางไว้ชั้นบนสุดก็นับด้วย จะได้หมดอายุตามกันไป
// options เหมือน filesToRemove คืนจำนวนไฟล์ที่ลบ
const removeOldBackups = async (dir, options) => {
  const entries = await fsp
    .readdir(dir, { withFileTypes: true })
    .catch(() => []);
  const locations = new Map();
  const dayFolders = [];
  for (const entry of entries) {
    if (entry.isFile()) locations.set(entry.name, path.join(dir, entry.name));
    if (entry.isDirectory() && DAY_FOLDER_PATTERN.test(entry.name)) {
      const folder = path.join(dir, entry.name);
      dayFolders.push(folder);
      for (const name of await fsp.readdir(folder).catch(() => [])) {
        locations.set(name, path.join(folder, name));
      }
    }
  }
  const stale = filesToRemove([...locations.keys()], options);
  for (const name of stale) await fsp.unlink(locations.get(name));
  // โฟลเดอร์วันที่ไม่เหลือไฟล์แล้วลบทิ้ง rmdir ไม่ลบโฟลเดอร์ที่ยังมีของ
  for (const folder of dayFolders) await fsp.rmdir(folder).catch(() => {});
  return stale.length;
};

module.exports = {
  backupBaseName,
  backupPrefixesOf,
  dayFolderOf,
  filesToRemove,
  removeOldBackups,
};
