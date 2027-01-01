-- ย้ายลำดับคอลัมน์ในฐานข้อมูลให้ตรงกับ schema.prisma ข้อมูลไม่เปลี่ยน (นิยามคอลัมน์คัดจาก SHOW CREATE TABLE ตรงตัว)

ALTER TABLE `Customer`
  MODIFY COLUMN `id` int NOT NULL AUTO_INCREMENT FIRST,
  MODIFY COLUMN `organizationType` enum('GOVERNMENT','SHOP') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `id`,
  MODIFY COLUMN `name` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `organizationType`,
  MODIFY COLUMN `phoneNumber` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `name`,
  MODIFY COLUMN `address` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `phoneNumber`,
  MODIFY COLUMN `taxId` varchar(13) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `address`,
  MODIFY COLUMN `branchCode` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `taxId`,
  MODIFY COLUMN `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER `branchCode`,
  MODIFY COLUMN `updatedAt` datetime(3) NOT NULL AFTER `createdAt`;

ALTER TABLE `Vehicle`
  MODIFY COLUMN `id` int NOT NULL AUTO_INCREMENT FIRST,
  MODIFY COLUMN `vehicleModelId` int NOT NULL AFTER `id`,
  MODIFY COLUMN `licensePlateId` int DEFAULT NULL AFTER `vehicleModelId`,
  MODIFY COLUMN `fleetNo` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `licensePlateId`,
  MODIFY COLUMN `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER `fleetNo`,
  MODIFY COLUMN `updatedAt` datetime(3) NOT NULL AFTER `createdAt`;

ALTER TABLE `Part`
  MODIFY COLUMN `id` int NOT NULL AUTO_INCREMENT FIRST,
  MODIFY COLUMN `categoryId` int NOT NULL AFTER `id`,
  MODIFY COLUMN `partNumber` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL AFTER `categoryId`,
  MODIFY COLUMN `brand` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `partNumber`,
  MODIFY COLUMN `name` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL AFTER `brand`,
  MODIFY COLUMN `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci AFTER `name`,
  MODIFY COLUMN `unit` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL AFTER `description`,
  MODIFY COLUMN `costPrice` int DEFAULT NULL AFTER `unit`,
  MODIFY COLUMN `sellingPrice` int NOT NULL AFTER `costPrice`,
  MODIFY COLUMN `stockQuantity` decimal(10,2) NOT NULL AFTER `sellingPrice`,
  MODIFY COLUMN `minStockLevel` decimal(10,2) NOT NULL AFTER `stockQuantity`,
  MODIFY COLUMN `unlimitedStock` tinyint(1) NOT NULL DEFAULT '0' AFTER `minStockLevel`,
  MODIFY COLUMN `attributes` json DEFAULT NULL AFTER `unlimitedStock`,
  MODIFY COLUMN `compatibleVehicles` json DEFAULT NULL AFTER `attributes`,
  MODIFY COLUMN `publicId` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `compatibleVehicles`,
  MODIFY COLUMN `secureUrl` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `publicId`,
  MODIFY COLUMN `oilSourceId` int DEFAULT NULL AFTER `secureUrl`,
  MODIFY COLUMN `oilLiters` decimal(6,2) DEFAULT NULL AFTER `oilSourceId`,
  MODIFY COLUMN `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER `oilLiters`,
  MODIFY COLUMN `updatedAt` datetime(3) NOT NULL AFTER `createdAt`;

ALTER TABLE `PartOemNumber`
  MODIFY COLUMN `id` int NOT NULL AUTO_INCREMENT FIRST,
  MODIFY COLUMN `partId` int NOT NULL AFTER `id`,
  MODIFY COLUMN `number` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL AFTER `partId`;

ALTER TABLE `TireLot`
  MODIFY COLUMN `id` int NOT NULL AUTO_INCREMENT FIRST,
  MODIFY COLUMN `partId` int NOT NULL AFTER `id`,
  MODIFY COLUMN `dotCode` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL AFTER `partId`,
  MODIFY COLUMN `quantity` int NOT NULL AFTER `dotCode`,
  MODIFY COLUMN `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER `quantity`,
  MODIFY COLUMN `updatedAt` datetime(3) NOT NULL AFTER `createdAt`;

ALTER TABLE `Service`
  MODIFY COLUMN `id` int NOT NULL AUTO_INCREMENT FIRST,
  MODIFY COLUMN `categoryId` int NOT NULL AFTER `id`,
  MODIFY COLUMN `name` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL AFTER `categoryId`,
  MODIFY COLUMN `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci AFTER `name`,
  MODIFY COLUMN `sellingPrice` int NOT NULL AFTER `description`,
  MODIFY COLUMN `unit` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `sellingPrice`,
  MODIFY COLUMN `perSide` tinyint(1) NOT NULL DEFAULT '0' AFTER `unit`,
  MODIFY COLUMN `groupName` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `perSide`,
  MODIFY COLUMN `sortOrder` int NOT NULL DEFAULT '999' AFTER `groupName`,
  MODIFY COLUMN `publicId` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `sortOrder`,
  MODIFY COLUMN `secureUrl` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `publicId`,
  MODIFY COLUMN `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER `secureUrl`,
  MODIFY COLUMN `updatedAt` datetime(3) NOT NULL AFTER `createdAt`;

ALTER TABLE `Repair`
  MODIFY COLUMN `id` int NOT NULL AUTO_INCREMENT FIRST,
  MODIFY COLUMN `type` enum('GENERAL','SUSPENSION','SALE') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'GENERAL' AFTER `id`,
  MODIFY COLUMN `status` enum('ESTIMATE','IN_PROGRESS','COMPLETED','CREDIT','PAID','CANCELLED') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'IN_PROGRESS' AFTER `type`,
  MODIFY COLUMN `totalPrice` int NOT NULL AFTER `status`,
  MODIFY COLUMN `description` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `totalPrice`,
  MODIFY COLUMN `mileage` int DEFAULT NULL AFTER `description`,
  MODIFY COLUMN `userId` int NOT NULL AFTER `mileage`,
  MODIFY COLUMN `vehicleId` int DEFAULT NULL AFTER `userId`,
  MODIFY COLUMN `customerId` int DEFAULT NULL AFTER `vehicleId`,
  MODIFY COLUMN `jobNo` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `customerId`,
  MODIFY COLUMN `quotationNo` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `jobNo`,
  MODIFY COLUMN `receiptNo` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `quotationNo`,
  MODIFY COLUMN `deliveryNo` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `receiptNo`,
  MODIFY COLUMN `paymentMethod` enum('CASH','CREDIT_CARD','CHEQUE') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `deliveryNo`,
  MODIFY COLUMN `paidAt` datetime(3) DEFAULT NULL AFTER `paymentMethod`,
  MODIFY COLUMN `paymentDueDate` date DEFAULT NULL AFTER `paidAt`,
  MODIFY COLUMN `chequeBank` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `paymentDueDate`,
  MODIFY COLUMN `chequeNo` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `chequeBank`,
  MODIFY COLUMN `chequeDate` date DEFAULT NULL AFTER `chequeNo`,
  MODIFY COLUMN `depositAmount` int DEFAULT NULL AFTER `chequeDate`,
  MODIFY COLUMN `depositMethod` enum('CASH','CREDIT_CARD','CHEQUE') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `depositAmount`,
  MODIFY COLUMN `depositPaidAt` datetime(3) DEFAULT NULL AFTER `depositMethod`,
  MODIFY COLUMN `depositRefundedAt` datetime(3) DEFAULT NULL AFTER `depositPaidAt`,
  MODIFY COLUMN `depositNote` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `depositRefundedAt`,
  MODIFY COLUMN `cancelledAt` datetime(3) DEFAULT NULL AFTER `depositNote`,
  MODIFY COLUMN `cancelledStatus` enum('ESTIMATE','IN_PROGRESS','COMPLETED','CREDIT','PAID','CANCELLED') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `cancelledAt`,
  MODIFY COLUMN `completedAt` datetime(3) DEFAULT NULL AFTER `cancelledStatus`,
  MODIFY COLUMN `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER `completedAt`,
  MODIFY COLUMN `updatedAt` datetime(3) NOT NULL AFTER `createdAt`;

ALTER TABLE `RepairItem`
  MODIFY COLUMN `id` int NOT NULL AUTO_INCREMENT FIRST,
  MODIFY COLUMN `repairId` int NOT NULL AFTER `id`,
  MODIFY COLUMN `partId` int DEFAULT NULL AFTER `repairId`,
  MODIFY COLUMN `serviceId` int DEFAULT NULL AFTER `partId`,
  MODIFY COLUMN `name` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `serviceId`,
  MODIFY COLUMN `unit` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `name`,
  MODIFY COLUMN `side` enum('LEFT','RIGHT','OTHER') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `unit`,
  MODIFY COLUMN `quantity` decimal(10,2) NOT NULL DEFAULT '1.00' AFTER `side`,
  MODIFY COLUMN `unitPrice` int NOT NULL AFTER `quantity`,
  MODIFY COLUMN `soldLots` json DEFAULT NULL AFTER `unitPrice`,
  MODIFY COLUMN `alignmentDeferred` tinyint(1) NOT NULL DEFAULT '0' AFTER `soldLots`,
  MODIFY COLUMN `alignmentFromRepairId` int DEFAULT NULL AFTER `alignmentDeferred`,
  MODIFY COLUMN `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER `alignmentFromRepairId`,
  MODIFY COLUMN `updatedAt` datetime(3) NOT NULL AFTER `createdAt`;

ALTER TABLE `BillingNote`
  MODIFY COLUMN `id` int NOT NULL AUTO_INCREMENT FIRST,
  MODIFY COLUMN `customerId` int NOT NULL AFTER `id`,
  MODIFY COLUMN `number` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL AFTER `customerId`,
  MODIFY COLUMN `repairKey` char(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL AFTER `number`,
  MODIFY COLUMN `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER `repairKey`;

ALTER TABLE `VatSetting`
  MODIFY COLUMN `id` int NOT NULL DEFAULT '1' FIRST,
  MODIFY COLUMN `startDate` date DEFAULT NULL AFTER `id`,
  MODIFY COLUMN `rate` decimal(4,2) NOT NULL DEFAULT '7.00' AFTER `startDate`,
  MODIFY COLUMN `abbreviatedEnabled` tinyint(1) NOT NULL DEFAULT '0' AFTER `rate`,
  MODIFY COLUMN `updatedAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER `abbreviatedEnabled`;

ALTER TABLE `TaxInvoice`
  MODIFY COLUMN `id` int NOT NULL AUTO_INCREMENT FIRST,
  MODIFY COLUMN `repairId` int NOT NULL AFTER `id`,
  MODIFY COLUMN `number` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL AFTER `repairId`,
  MODIFY COLUMN `kind` enum('FULL','ABBREVIATED') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'FULL' AFTER `number`,
  MODIFY COLUMN `issuedAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER `kind`,
  MODIFY COLUMN `buyerName` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `issuedAt`,
  MODIFY COLUMN `buyerAddress` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci AFTER `buyerName`,
  MODIFY COLUMN `buyerTaxId` varchar(13) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `buyerAddress`,
  MODIFY COLUMN `buyerBranchCode` varchar(5) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL AFTER `buyerTaxId`,
  MODIFY COLUMN `baseAmount` decimal(12,2) NOT NULL AFTER `buyerBranchCode`,
  MODIFY COLUMN `vatAmount` decimal(12,2) NOT NULL AFTER `baseAmount`,
  MODIFY COLUMN `totalAmount` int NOT NULL AFTER `vatAmount`,
  MODIFY COLUMN `vatRate` decimal(4,2) NOT NULL AFTER `totalAmount`,
  MODIFY COLUMN `snapshot` json NOT NULL AFTER `vatRate`,
  MODIFY COLUMN `contentHash` varchar(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL AFTER `snapshot`,
  MODIFY COLUMN `cancelledAt` datetime(3) DEFAULT NULL AFTER `contentHash`;

ALTER TABLE `Attendance`
  MODIFY COLUMN `id` int NOT NULL AUTO_INCREMENT FIRST,
  MODIFY COLUMN `employeeId` int NOT NULL AFTER `id`,
  MODIFY COLUMN `type` enum('CLOCK_IN','CLOCK_IN_LATE','LUNCH_OUT','LUNCH_RETURN','LUNCH_RETURN_LATE','CLOCK_OUT') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL AFTER `employeeId`,
  MODIFY COLUMN `statusLabel` varchar(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL AFTER `type`,
  MODIFY COLUMN `scannedAt` datetime(3) NOT NULL AFTER `statusLabel`,
  MODIFY COLUMN `notifiedAt` datetime(3) DEFAULT NULL AFTER `scannedAt`,
  MODIFY COLUMN `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) AFTER `notifiedAt`,
  MODIFY COLUMN `updatedAt` datetime(3) NOT NULL AFTER `createdAt`;
