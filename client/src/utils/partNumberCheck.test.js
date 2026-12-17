import { describe, expect, it } from "vitest";
import { suspiciousPartNumberReason as reason } from "@/utils/partNumberCheck";

describe("รหัสอะไหล่ที่น่าจะคิดเอง", () => {
  it("จับรหัสที่ใส่แทน", () => {
    expect(reason("-")).toBe("ไม่มีตัวอักษรหรือตัวเลข");
    expect(reason("XXX")).toBe("ใช้ตัว X แทนรหัส");
    expect(reason("Xxxxxh")).toBe("ใช้ตัว X แทนรหัส");
    expect(reason("0000")).toBe("ตัวอักษรซ้ำกันทั้งหมด");
    expect(reason("MT-Z0003")).toBe("รหัสร้านแบบเก่า");
    expect(reason("D")).toBe("รหัสสั้นเกินไป");
    expect(reason("DL")).toBe("รหัสสั้นเกินไป");
    expect(reason("LNAS")).toBe("รหัสสั้นและไม่มีตัวเลข");
  });

  it("ไม่จับรหัสจริงที่สั้น และรหัสที่ระบบออก", () => {
    for (const code of [
      "F-18",
      "A67",
      "K-435",
      "3228",
      "TR13",
      "VVL-ATF",
      "HDSBIGM",
      "MT141132",
      "MT-0001",
      "LB2.5",
    ]) {
      expect(reason(code)).toBeNull();
    }
  });
});
