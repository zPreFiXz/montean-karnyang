-- น้ำมันตั้งขั้นต่ำเป็นลิตรทศนิยมได้ ค่าเดิมเป็นจำนวนเต็มแปลงได้ไม่เสียข้อมูล
ALTER TABLE `Part` MODIFY `minStockLevel` DECIMAL(10, 2) NOT NULL;

-- ยาว 10 เผื่อล็อต "ไม่ระบุ" ของยางเก่า
ALTER TABLE `TireLot` MODIFY `dotCode` VARCHAR(10) NOT NULL;

-- รับยางจากร้านค้าไม่ถามสัปดาห์/ปีผลิตแล้ว ไม่มีที่เขียนค่านี้
ALTER TABLE `ShopPurchase` DROP COLUMN `dotCode`;
