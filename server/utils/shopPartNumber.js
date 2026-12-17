// รหัสที่ร้านออกให้อะไหล่ที่ไม่มีรหัส: MT-0001 รันต่อเนื่องไม่แยกหมวด (MT = มณเฑียร)
// ต้องมีขีด เพราะรหัสจริงบางยี่ห้อขึ้นต้นด้วย MT (เช่น MT141132) และรหัสเดิมแบบ MT-Z0003 มีตัวอักษร ไม่นับรวม
const SHOP_CODE_PATTERN = /^MT-(\d{4,})$/;

const formatShopPartNumber = (n) => `MT-${String(n).padStart(4, "0")}`;

const nextShopPartNumberFrom = (partNumbers) => {
  const max = partNumbers.reduce((highest, partNumber) => {
    const matched = SHOP_CODE_PATTERN.exec(partNumber || "");
    return matched ? Math.max(highest, Number(matched[1])) : highest;
  }, 0);
  return formatShopPartNumber(max + 1);
};

const nextShopPartNumber = async (db) => {
  const parts = await db.part.findMany({
    where: { partNumber: { startsWith: "MT-" } },
    select: { partNumber: true },
  });
  return nextShopPartNumberFrom(parts.map((p) => p.partNumber));
};

// บันทึกพร้อมกันสองเครื่องอาจได้เลขเดียวกัน ฐานข้อมูลปฏิเสธเพราะรหัสห้ามซ้ำ ออกเลขใหม่แล้วลองอีกครั้ง
const withShopPartNumber = async (db, save, attempts = 3) => {
  for (let attempt = 1; ; attempt += 1) {
    const partNumber = await nextShopPartNumber(db);
    try {
      return await save(partNumber);
    } catch (error) {
      const isDuplicate =
        error?.code === "P2002" &&
        String(error?.meta?.target || "").includes("partNumber");
      if (!isDuplicate || attempt >= attempts) throw error;
    }
  }
};

module.exports = {
  nextShopPartNumberFrom,
  nextShopPartNumber,
  withShopPartNumber,
};
