-- ใบกำกับภาษีแก้ในใบเดิม (เลขเดิม วันเดิม) ไม่ออกใบแทน จึงไม่ต้องอ้างใบที่ถูกแทน
ALTER TABLE `TaxInvoice` DROP FOREIGN KEY `TaxInvoice_replacesId_fkey`;

DROP INDEX `TaxInvoice_replacesId_key` ON `TaxInvoice`;

ALTER TABLE `TaxInvoice` DROP COLUMN `replacesId`;
