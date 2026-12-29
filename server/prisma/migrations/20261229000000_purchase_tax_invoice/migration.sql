-- ใบกำกับภาษีที่ร้านได้รับจากผู้ขาย ใช้ทำรายงานภาษีซื้อ taxMonth = เดือนภาษีที่นำไปยื่น (YYYY-MM)
CREATE TABLE `PurchaseTaxInvoice` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `taxMonth` VARCHAR(7) NOT NULL,
    `issuedAt` DATE NOT NULL,
    `number` VARCHAR(50) NOT NULL,
    `sellerName` VARCHAR(200) NOT NULL,
    `sellerTaxId` VARCHAR(13) NOT NULL,
    `sellerBranch` VARCHAR(5) NULL,
    `baseAmount` DECIMAL(12, 2) NOT NULL,
    `vatAmount` DECIMAL(12, 2) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PurchaseTaxInvoice_sellerTaxId_number_key`(`sellerTaxId`, `number`),
    INDEX `PurchaseTaxInvoice_taxMonth_idx`(`taxMonth`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
