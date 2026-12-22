// สำรองฐานข้อมูลเป็น .zip ใส่รหัส (AES-256) ข้างในเป็นไฟล์ .sql ตั้ง Task Scheduler ให้รันทุก 2 ชั่วโมงช่วงร้านเปิด
// เปิดด้วย 7-Zip หรือ WinRAR แล้วนำเข้า DBeaver ได้เลย เก็บในเครื่อง และคัดลอกไปโฟลเดอร์ Google Drive แยกโฟลเดอร์ตามวัน
// ตั้งค่าใน .env: BACKUP_PASSWORD (จำเป็น), BACKUP_DIR, BACKUP_DRIVE_DIR, BACKUP_KEEP_DAYS, BACKUP_KEEP_ALL_DAYS, MYSQLDUMP_PATH
// สำรองไม่สำเร็จส่ง Telegram ผ่านบอทเดียวกับลงเวลา (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_IDS)
const fs = require("fs");
const os = require("os");
const fsp = require("fs/promises");
const path = require("path");
const { spawn } = require("child_process");
const {
  backupBaseName,
  backupPrefixesOf,
  dayFolderOf,
  removeOldBackups,
} = require("../utils/backupRetention");
const { dayHeaderFor, lineOf } = require("../utils/backupLog");

// อ่าน .env จากโฟลเดอร์ server เสมอ ไม่ขึ้นกับว่า Task Scheduler เปิดสคริปต์จากโฟลเดอร์ไหน
require("dotenv").config({
  path: path.join(__dirname, "..", ".env"),
  quiet: true,
});

const FILE_SUFFIX = ".zip";
// ค่าเริ่มต้นอยู่นอกโปรเจค ไฟล์สำรองมีข้อมูลลูกค้า ห้ามหลุดขึ้น git
const BACKUP_DIR =
  process.env.BACKUP_DIR || path.join(os.homedir(), "montean-backups");
const DRIVE_DIR = process.env.BACKUP_DRIVE_DIR || "";
const KEEP_DAYS = Number(process.env.BACKUP_KEEP_DAYS || 30);
// ช่วงนี้เก็บทุกรอบ เก่ากว่านั้นเหลือวันละไฟล์ (ไฟล์ล่าสุดของวัน) จนครบ KEEP_DAYS
// ค่าเริ่มต้นเก็บทุกรอบตลอด KEEP_DAYS ไฟล์ละราว 300 KB วันละ 9 รอบ 30 วันยังไม่ถึง 100 MB
const KEEP_ALL_DAYS = Number(process.env.BACKUP_KEEP_ALL_DAYS || KEEP_DAYS);

// วินโดวส์มักไม่ได้ใส่ MySQL ไว้ใน PATH จึงไล่หาตำแหน่งติดตั้งปกติด้วย
const findMysqldump = () => {
  if (process.env.MYSQLDUMP_PATH) return process.env.MYSQLDUMP_PATH;
  if (process.platform !== "win32") return "mysqldump";
  const base = "C:\\Program Files\\MySQL";
  const found = fs.existsSync(base)
    ? fs
        .readdirSync(base)
        .filter((name) => name.startsWith("MySQL Server"))
        .sort()
        .reverse()
        .map((name) => path.join(base, name, "bin", "mysqldump.exe"))
        .find((file) => fs.existsSync(file))
    : null;
  const xampp = "C:\\xampp\\mysql\\bin\\mysqldump.exe";
  return found || (fs.existsSync(xampp) ? xampp : "mysqldump");
};

const LOG_FILE = path.join(BACKUP_DIR, "backup.log");

const log = async (message) => {
  const now = new Date();
  const lastWrittenAt = await fsp
    .stat(LOG_FILE)
    .then((stat) => stat.mtime)
    .catch(() => null);
  const text = dayHeaderFor(lastWrittenAt, now) + lineOf(message, now);
  process.stdout.write(text);
  await fsp.appendFile(LOG_FILE, text);
};

const removeOld = (dir, database) =>
  removeOldBackups(dir, {
    prefixes: backupPrefixesOf(database),
    suffix: FILE_SUFFIX,
    keepAllDays: KEEP_ALL_DAYS,
    keepDays: KEEP_DAYS,
  });

// สำรองพลาดต้องมีคนรู้ทันที ไม่งั้นไม่มีไฟล์สำรองมาหลายวันโดยไม่มีใครเห็น
// ส่งครั้งเดียวไม่ลองซ้ำ สคริปต์รอบถัดไปจะแจ้งอีกถ้ายังพลาดอยู่
const notifyTelegram = async (text) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatIds = (process.env.TELEGRAM_CHAT_IDS || "")
    .split(/[\s,]+/)
    .filter(Boolean);
  if (!token || !chatIds.length) return false;
  await Promise.all(
    chatIds.map(async (chatId) => {
      const response = await fetch(
        `https://api.telegram.org/bot${token}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text }),
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!response.ok) throw new Error(`Telegram HTTP ${response.status}`);
    }),
  );
  return true;
};

const main = async () => {
  // โหลดตรงนี้ ไม่ใช่บนสุด ลืม npm install แล้วจะได้มีบรรทัดบอกใน backup.log ไม่ใช่ปิดไปเงียบๆ
  const archiver = require("archiver");
  if (!archiver.isRegisteredFormat("zip-encrypted")) {
    archiver.registerFormat("zip-encrypted", require("archiver-zip-encrypted"));
  }

  const password = process.env.BACKUP_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error("ตั้ง BACKUP_PASSWORD ใน .env อย่างน้อย 8 ตัวอักษรก่อน");
  }
  const url = new URL(process.env.DATABASE_URL || "");
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!database) throw new Error("อ่านชื่อฐานข้อมูลจาก DATABASE_URL ไม่ได้");

  const startedAt = new Date();
  const dayFolder = dayFolderOf(startedAt);
  await fsp.mkdir(path.join(BACKUP_DIR, dayFolder), { recursive: true });
  const baseName = backupBaseName(database, startedAt);
  const fileName = `${baseName}${FILE_SUFFIX}`;
  const target = path.join(BACKUP_DIR, dayFolder, fileName);
  const partial = `${target}.part`;

  // รหัสผ่านส่งทางตัวแปรสภาพแวดล้อม ไม่ใส่ในบรรทัดคำสั่ง จะได้ไม่โผล่ในรายการโปรเซส
  const dump = spawn(
    findMysqldump(),
    [
      `--host=${url.hostname}`,
      `--port=${url.port || 3306}`,
      `--user=${decodeURIComponent(url.username)}`,
      // อ่านสแนปช็อตเดียว ไม่ล็อกตาราง ร้านยังใช้งานได้ระหว่างสำรอง
      "--single-transaction",
      "--routines",
      "--triggers",
      "--no-tablespaces",
      "--default-character-set=utf8mb4",
      database,
    ],
    {
      env: { ...process.env, MYSQL_PWD: decodeURIComponent(url.password) },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let stderr = "";
  dump.stderr.on("data", (chunk) => (stderr += chunk));
  const exited = new Promise((resolve, reject) => {
    dump.on("error", reject);
    dump.on("close", resolve);
  });

  try {
    // ส่งผลจาก mysqldump เข้า zip ตรงๆ ไฟล์ .sql ที่อ่านได้ไม่เคยถูกเขียนลงดิสก์
    const output = fs.createWriteStream(partial);
    const archive = archiver.create("zip-encrypted", {
      zlib: { level: 9 },
      encryptionMethod: "aes256",
      password,
    });
    const written = new Promise((resolve, reject) => {
      output.on("close", resolve);
      archive.on("error", reject);
    });
    archive.pipe(output);
    archive.append(dump.stdout, { name: `${baseName}.sql` });
    await archive.finalize();
    await written;
    const code = await exited;
    if (code !== 0) {
      throw new Error(`mysqldump ไม่สำเร็จ: ${stderr.trim().slice(0, 300)}`);
    }
    await fsp.rename(partial, target);
  } catch (error) {
    await fsp.unlink(partial).catch(() => {});
    throw error;
  }

  const size = (await fsp.stat(target)).size;
  await log(`สำรองข้อมูลสำเร็จ ${fileName} (${(size / 1024).toFixed(0)} KB)`);

  if (DRIVE_DIR) {
    await fsp.mkdir(path.join(DRIVE_DIR, dayFolder), { recursive: true });
    await fsp.copyFile(target, path.join(DRIVE_DIR, dayFolder, fileName));
    await log("คัดลอกไปยัง Google Drive สำเร็จ");
  }

  const removed =
    (await removeOld(BACKUP_DIR, database)) +
    (DRIVE_DIR ? await removeOld(DRIVE_DIR, database) : 0);
  if (removed) await log(`ลบไฟล์สำรองเก่า ${removed} ไฟล์`);
};

main().catch(async (error) => {
  await fsp.mkdir(BACKUP_DIR, { recursive: true }).catch(() => {});
  await log(`สำรองข้อมูลไม่สำเร็จ: ${error.message}`).catch(() => {});
  try {
    const sent = await notifyTelegram(
      // ส่งทันทีตอนพลาด เวลาของข้อความใน Telegram คือเวลาที่พลาด สาเหตุดูใน backup.log
      "⚠️ สำรองข้อมูลไม่สำเร็จ",
    );
    if (sent) await log("ส่งแจ้งเตือนทาง Telegram สำเร็จ");
  } catch (notifyError) {
    await log(
      `ส่งแจ้งเตือนทาง Telegram ไม่สำเร็จ: ${notifyError.message}`,
    ).catch(() => {});
  }
  process.exitCode = 1;
});
