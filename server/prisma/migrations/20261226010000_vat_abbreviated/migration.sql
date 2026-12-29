-- ได้รับอนุมัติ ภ.พ.06 แล้ว บิลที่ไม่มีชื่อที่อยู่ลูกค้าออกใบกำกับภาษีอย่างย่อได้
ALTER TABLE `VatSetting` ADD COLUMN `abbreviatedEnabled` BOOLEAN NOT NULL DEFAULT false;
