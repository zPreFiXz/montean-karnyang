-- เหตุผลยกเลิกเป็นข้อความอัตโนมัติ และใบกำกับภาษีพิมพ์เป็นต้นฉบับทุกครั้ง
ALTER TABLE `TaxInvoice` DROP COLUMN `cancelReason`,
    DROP COLUMN `printCount`;
