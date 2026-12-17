const { test } = require("node:test");
const assert = require("node:assert");
const {
  nextShopPartNumberFrom,
  withShopPartNumber,
} = require("../utils/shopPartNumber");

test("รันต่อจากเลขสูงสุด ไม่นับรหัสจริงหรือรหัสเดิมที่มีตัวอักษร", () => {
  assert.equal(nextShopPartNumberFrom([]), "MT-0001");
  assert.equal(
    nextShopPartNumberFrom(["MT-0007", "MT-0012", "MT-Z0006", "MT141132"]),
    "MT-0013",
  );
  assert.equal(nextShopPartNumberFrom(["MT-9999"]), "MT-10000");
});

test("เลขชนกันตอนบันทึก ออกเลขใหม่แล้วลองอีกครั้ง", async () => {
  const taken = ["MT-0001"];
  const db = {
    part: {
      findMany: async () => taken.map((partNumber) => ({ partNumber })),
    },
  };
  let calls = 0;
  const saved = await withShopPartNumber(db, async (partNumber) => {
    calls += 1;
    if (calls === 1) {
      // อีกเครื่องเพิ่งบันทึก MT-0002 ไปก่อน
      taken.push(partNumber);
      const error = new Error("duplicate");
      error.code = "P2002";
      error.meta = { target: "Part_partNumber_key" };
      throw error;
    }
    return partNumber;
  });
  assert.equal(saved, "MT-0003");
});
