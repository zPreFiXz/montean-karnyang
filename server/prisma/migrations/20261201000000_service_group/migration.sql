-- กลุ่มบริการหลายรายการ (ปะยาง, ค่าแรง, ...) ตอนลงบิลรวมเป็นการ์ดหลักใบเดียว ว่าง = ไม่อยู่กลุ่ม
ALTER TABLE `Service`
  ADD COLUMN `groupName` VARCHAR(50) NULL AFTER `perSide`;

-- ตั้งกลุ่มให้บริการเดิมตามชื่อที่ขึ้นต้นเหมือนกัน ได้กลุ่มเท่ากับที่หน้าเว็บเคยดูจากชื่อ
UPDATE `Service` SET `groupName` = 'ค่าแรง' WHERE `name` LIKE 'ค่าแรง%';
UPDATE `Service` SET `groupName` = 'ปะยาง' WHERE `name` LIKE 'ปะยาง%';
UPDATE `Service` SET `groupName` = 'ถอด-ใส่ยาง' WHERE `name` LIKE 'ถอด-ใส่ยาง%';
UPDATE `Service` SET `groupName` = 'ปะจุ๊บลม' WHERE `name` LIKE 'ปะจุ๊บลม%';
UPDATE `Service` SET `groupName` = 'อัดกาวขอบแมกซ์' WHERE `name` LIKE 'อัดกาวขอบแมกซ์%';
UPDATE `Service` SET `groupName` = 'ตั้งศูนย์' WHERE `name` LIKE 'ตั้งศูนย์%';
