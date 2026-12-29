-- จดภาษีแล้ว บิลงานซ่อมได้เลข JO ตั้งแต่เปิดบิล เลข RE ออกตอนออกใบเสร็จรับเงิน/ใบกำกับภาษี
ALTER TABLE `Repair` ADD COLUMN `jobNo` VARCHAR(20) NULL;

CREATE UNIQUE INDEX `Repair_jobNo_key` ON `Repair`(`jobNo`);
