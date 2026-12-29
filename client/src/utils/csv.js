// BOM ให้ Excel อ่านภาษาไทยถูก
const BOM = "﻿";

const csvCell = (value) => {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const toCsv = (rows) =>
  `${BOM}${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;

// ไม่ใช้ภาษาไทยในชื่อไฟล์ เพราะบางระบบอ่านเพี้ยน
export const downloadCsv = (rows, fileName) => {
  const url = URL.createObjectURL(
    new Blob([toCsv(rows)], { type: "text/csv" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
