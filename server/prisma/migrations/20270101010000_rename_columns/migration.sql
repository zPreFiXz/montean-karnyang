-- เปลี่ยนชื่อคอลัมน์ให้อ่านง่ายและตรงกัน ใช้ RENAME COLUMN ข้อมูลเดิมย้ายตามไปด้วย (ต้องเป็น MySQL 8.0 ขึ้นไป)
-- ห้ามสร้างใหม่ด้วย prisma migrate dev เพราะจะลบคอลัมน์แล้วสร้างใหม่ ข้อมูลหาย

-- เก็บ bcrypt hash ไม่ใช่รหัสผ่านจริง
ALTER TABLE `User` RENAME COLUMN `password` TO `passwordHash`;

-- ชื่อเดียวกับราคาขายของอะไหล่
ALTER TABLE `Service` RENAME COLUMN `price` TO `sellingPrice`;

-- อยู่ในตารางรายการอยู่แล้ว ไม่ต้องมีคำว่า item นำหน้า
ALTER TABLE `RepairItem` RENAME COLUMN `itemName` TO `name`;
ALTER TABLE `RepairItem` RENAME COLUMN `itemUnit` TO `unit`;

-- group เป็นคำสงวนของ SQL
ALTER TABLE `SuspensionTypeOrder` RENAME COLUMN `group` TO `section`;

-- ชื่อเดียวกับ Customer.branchCode
ALTER TABLE `TaxInvoice` RENAME COLUMN `buyerBranch` TO `buyerBranchCode`;
ALTER TABLE `PurchaseTaxInvoice` RENAME COLUMN `sellerBranch` TO `sellerBranchCode`;
