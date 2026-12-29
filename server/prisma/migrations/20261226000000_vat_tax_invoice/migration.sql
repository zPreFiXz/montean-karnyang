-- ภาษีมูลค่าเพิ่ม: วันที่เริ่มจดและอัตรา แถวเดียว (id = 1) ยังไม่ตั้งวันที่ = ยังไม่จด
CREATE TABLE `VatSetting` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `startDate` DATE NULL,
    `rate` DECIMAL(4, 2) NOT NULL DEFAULT 7.00,
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `VatSetting` (`id`, `startDate`, `rate`) VALUES (1, NULL, 7.00);

-- สาขาของผู้ซื้อ 00000 = สำนักงานใหญ่
ALTER TABLE `Customer` ADD COLUMN `branchCode` VARCHAR(5) NULL;

-- ใบเสร็จรับเงิน/ใบกำกับภาษีที่ออกไปแล้ว เก็บข้อมูลตอนออกไว้ทั้งใบ แก้บิลทีหลังใบเดิมไม่เปลี่ยน
CREATE TABLE `TaxInvoice` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `number` VARCHAR(20) NOT NULL,
    `kind` ENUM('FULL', 'ABBREVIATED') NOT NULL DEFAULT 'FULL',
    `issuedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `repairId` INTEGER NOT NULL,
    `buyerName` VARCHAR(191) NULL,
    `buyerAddress` TEXT NULL,
    `buyerTaxId` VARCHAR(13) NULL,
    `buyerBranch` VARCHAR(5) NULL,
    `totalAmount` INTEGER NOT NULL,
    `baseAmount` DECIMAL(12, 2) NOT NULL,
    `vatAmount` DECIMAL(12, 2) NOT NULL,
    `vatRate` DECIMAL(4, 2) NOT NULL,
    `contentHash` VARCHAR(40) NOT NULL,
    `snapshot` JSON NOT NULL,
    `printCount` INTEGER NOT NULL DEFAULT 0,
    `cancelledAt` DATETIME(3) NULL,
    `cancelReason` VARCHAR(200) NULL,
    `replacesId` INTEGER NULL,

    UNIQUE INDEX `TaxInvoice_number_key`(`number`),
    UNIQUE INDEX `TaxInvoice_replacesId_key`(`replacesId`),
    INDEX `TaxInvoice_repairId_idx`(`repairId`),
    INDEX `TaxInvoice_issuedAt_idx`(`issuedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `TaxInvoice` ADD CONSTRAINT `TaxInvoice_repairId_fkey`
  FOREIGN KEY (`repairId`) REFERENCES `Repair`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `TaxInvoice` ADD CONSTRAINT `TaxInvoice_replacesId_fkey`
  FOREIGN KEY (`replacesId`) REFERENCES `TaxInvoice`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
