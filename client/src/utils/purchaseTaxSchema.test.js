import { createRequire } from "module";
import { describe, expect, it } from "vitest";
import { purchaseTaxInvoiceSchema } from "@/utils/schemas";
import { taxMonthGap } from "@/utils/vat";

const require = createRequire(import.meta.url);
const server = require("../../../server/utils/schemas.js");
const serverVat = require("../../../server/utils/vat.js");

const valid = {
  taxMonth: "2027-01",
  issuedAt: "2026-12-20",
  number: "IV6912-0045",
  sellerName: "บริษัท ยางดี จำกัด",
  sellerTaxId: "0105550123451",
  sellerBranchCode: "",
  baseAmount: "1121.50",
  vatAmount: "78.50",
};
const messagesOf = (schema, data) =>
  schema.safeParse(data).error?.issues.map((issue) => issue.message) || [];

describe("ใบกำกับภาษีซื้อ ตรวจหน้าเว็บกับเซิร์ฟเวอร์ตรงกัน", () => {
  it.each([
    [{}],
    [{ issuedAt: "2027-02-01" }],
    [{ issuedAt: "2026-06-30" }],
    [{ issuedAt: "2026-07-01" }],
    [{ sellerTaxId: "0105550123452" }],
    [{ sellerTaxId: "123" }],
    [{ sellerBranchCode: "12" }],
    [{ sellerBranchCode: "00002" }],
    [{ baseAmount: "0" }],
    [{ vatAmount: "1.234" }],
    [{ number: "  " }],
    [{ sellerName: "" }],
  ])("%o", (patch) => {
    const data = { ...valid, ...patch };
    expect(messagesOf(purchaseTaxInvoiceSchema, data)).toEqual(
      messagesOf(server.purchaseTaxInvoiceSchema, data),
    );
  });

  it("นับเดือนที่ยื่นเหมือนกัน", () => {
    for (const [issued, month] of [
      ["2026-12-31", "2026-12"],
      ["2026-12-01", "2027-06"],
      ["2027-03-01", "2027-01"],
    ]) {
      expect(taxMonthGap(issued, month)).toBe(
        serverVat.taxMonthGap(issued, month),
      );
    }
  });
});
