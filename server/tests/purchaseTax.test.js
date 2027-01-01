const { test } = require("node:test");
const assert = require("node:assert");
const { purchaseTaxInvoiceSchema } = require("../utils/schemas");
const { taxMonthGap, thaiMonthRange } = require("../utils/vat");
const router = require("../routes");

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
const issuesOf = (patch) =>
  purchaseTaxInvoiceSchema
    .safeParse({ ...valid, ...patch })
    .error?.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);

test("ใบกำกับภาษีซื้อ: สำนักงานใหญ่เก็บเป็น null จำนวนเงินเป็นตัวเลข", () => {
  const data = purchaseTaxInvoiceSchema.parse(valid);
  assert.equal(data.sellerBranchCode, null);
  assert.equal(data.baseAmount, 1121.5);
  assert.equal(data.vatAmount, 78.5);
  assert.equal(
    purchaseTaxInvoiceSchema.parse({ ...valid, sellerBranchCode: "00000" })
      .sellerBranchCode,
    null,
  );
  assert.equal(
    purchaseTaxInvoiceSchema.parse({ ...valid, sellerBranchCode: "00002" })
      .sellerBranchCode,
    "00002",
  );
});

test("ใช้ภาษีซื้อได้ในเดือนที่ออกใบถึง 6 เดือนถัดไป", () => {
  assert.equal(taxMonthGap("2026-12-31", "2026-12"), 0);
  assert.equal(taxMonthGap("2026-12-01", "2027-06"), 6);
  assert.equal(issuesOf({ issuedAt: "2027-01-31" }), undefined);
  assert.equal(issuesOf({ issuedAt: "2026-07-01" }), undefined);
  assert.deepEqual(issuesOf({ issuedAt: "2026-06-30" }), [
    "issuedAt: ใบกำกับภาษีซื้อใช้ได้ภายใน 6 เดือนนับจากเดือนที่ออกใบ",
  ]);
  assert.deepEqual(issuesOf({ issuedAt: "2027-02-01" }), [
    "issuedAt: วันที่ใบกำกับภาษีต้องไม่เกินเดือนที่ยื่น",
  ]);
});

test("ใบกำกับภาษีซื้อ: ตรวจเลขผู้เสียภาษี สาขา และจำนวนเงิน", () => {
  assert.deepEqual(issuesOf({ sellerTaxId: "0105550123452" }), [
    "sellerTaxId: เลขประจำตัวผู้เสียภาษีอากรไม่ถูกต้อง",
  ]);
  assert.deepEqual(issuesOf({ sellerBranchCode: "12" }), [
    "sellerBranchCode: กรุณากรอกรหัสสาขา 5 หลัก",
  ]);
  assert.deepEqual(issuesOf({ baseAmount: "0" }), [
    "baseAmount: มูลค่าสินค้าหรือบริการต้องมากกว่า 0",
  ]);
  assert.deepEqual(issuesOf({ vatAmount: "1.234" }), [
    "vatAmount: ภาษีมูลค่าเพิ่มมีทศนิยมได้ไม่เกิน 2 ตำแหน่ง",
  ]);
  assert.deepEqual(issuesOf({ number: "  " }), [
    "number: กรุณากรอกเลขที่ใบกำกับภาษี",
  ]);
});

test("เดือนภาษีนับตามเวลาไทย", () => {
  const { from, to } = thaiMonthRange("2027-01");
  assert.equal(from.toISOString(), "2026-12-31T17:00:00.000Z");
  assert.equal(to.toISOString(), "2027-01-31T17:00:00.000Z");
  assert.equal(thaiMonthRange("2027-1"), null);
});

test("เส้นภาษีซื้อถูกลงทะเบียน", () => {
  const find = (method, url) => {
    for (const mounted of router.stack) {
      for (const layer of mounted.handle.stack || []) {
        if (layer.route?.methods[method] && layer.match(url)) {
          return layer.route.path;
        }
      }
    }
    return null;
  };
  assert.equal(find("get", "/reports/purchase-tax"), "/reports/purchase-tax");
  assert.equal(
    find("post", "/purchase-tax-invoices"),
    "/purchase-tax-invoices",
  );
  assert.equal(
    find("put", "/purchase-tax-invoices/3"),
    "/purchase-tax-invoices/:id",
  );
  assert.equal(
    find("delete", "/purchase-tax-invoices/3"),
    "/purchase-tax-invoices/:id",
  );
});
