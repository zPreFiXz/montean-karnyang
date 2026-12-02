-- รหัสแท้ของอะไหล่ หลายรหัสต่ออะไหล่หนึ่งตัว ลบอะไหล่แล้วรหัสหายตาม
CREATE TABLE `PartOemNumber` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `number` VARCHAR(50) NOT NULL,
    `partId` INTEGER NOT NULL,

    INDEX `PartOemNumber_number_idx`(`number`),
    UNIQUE INDEX `PartOemNumber_partId_number_key`(`partId`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `PartOemNumber` ADD CONSTRAINT `PartOemNumber_partId_fkey`
  FOREIGN KEY (`partId`) REFERENCES `Part`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
