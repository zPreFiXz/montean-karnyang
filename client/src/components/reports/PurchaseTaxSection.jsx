import { useState } from "react";
import { Download, ShoppingCart } from "lucide-react";
import AddRowButton from "@/components/forms/AddRowButton";
import PurchaseTaxInvoiceDialog from "@/components/dialogs/PurchaseTaxInvoiceDialog";
import TaxInvoiceCard from "@/components/reports/TaxInvoiceCard";
import { formatDate } from "@/utils/formats";
import { branchLabel, groupByDay } from "@/utils/vat";
import { downloadCsv } from "@/utils/csv";

const totalOf = (invoice) =>
  (Math.round(invoice.baseAmount * 100) + Math.round(invoice.vatAmount * 100)) /
  100;

// ไฟล์สำหรับเปิดใน Excel ส่งนักบัญชี เรียงตามวันที่ใบ
const downloadPurchaseTaxCsv = (invoices, month) => {
  const header = [
    "ลำดับ",
    "วันที่",
    "เลขที่ใบกำกับภาษี",
    "ชื่อผู้ขาย",
    "เลขประจำตัวผู้เสียภาษีอากร",
    "สาขา",
    "มูลค่าสินค้าหรือบริการ",
    "ภาษีมูลค่าเพิ่ม",
    "จำนวนเงินรวม",
  ];
  const rows = invoices.map((invoice, index) => [
    index + 1,
    formatDate(invoice.issuedAt),
    invoice.number,
    invoice.sellerName,
    invoice.sellerTaxId,
    branchLabel(invoice.sellerBranchCode),
    invoice.baseAmount.toFixed(2),
    invoice.vatAmount.toFixed(2),
    totalOf(invoice).toFixed(2),
  ]);
  downloadCsv([header, ...rows], `purchase-tax-${month}.csv`);
};

const PurchaseTaxSection = ({ report, month, vatRate, onSaved }) => {
  // undefined = ปิด, null = เพิ่มใหม่, ใบ = แก้ไข
  const [editing, setEditing] = useState(undefined);
  const invoices = report?.invoices || [];

  return (
    <>
      <div className="flex items-center gap-2 pt-4">
        <p className="text-normal text-[22px] font-semibold whitespace-nowrap md:text-2xl">
          {invoices.length > 0
            ? `ใบกำกับภาษีซื้อ (${invoices.length})`
            : "ใบกำกับภาษีซื้อ"}
        </p>
        {invoices.length > 0 && (
          <button
            type="button"
            onClick={() => downloadPurchaseTaxCsv(invoices, month)}
            className="bg-primary/10 text-primary ml-auto flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-lg font-semibold md:text-xl"
          >
            <Download className="h-5 w-5" />
            Excel
          </button>
        )}
      </div>

      <AddRowButton
        label="เพิ่มใบกำกับภาษีซื้อ"
        onClick={() => setEditing(null)}
        className="mt-3"
      />

      {invoices.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-10">
          <p className="text-subtle-light text-center text-xl md:text-[22px]">
            ไม่มีใบกำกับภาษีซื้อในเดือนนี้
          </p>
        </div>
      ) : (
        <div className="pt-3">
          {Object.entries(groupByDay(invoices, "issuedAt")).map(
            ([day, rows]) => (
              <div key={day} className="mb-4">
                <p className="text-subtle-dark mb-2 text-lg font-medium md:text-xl">
                  {day}
                </p>
                <div className="desktop-grid flex flex-col gap-3">
                  {rows.map((invoice) => (
                    <TaxInvoiceCard
                      key={invoice.id}
                      icon={ShoppingCart}
                      title={invoice.sellerName}
                      subtitle={`${invoice.number} | ${branchLabel(invoice.sellerBranchCode)}`}
                      amount={totalOf(invoice)}
                      vatAmount={invoice.vatAmount}
                      onClick={() => setEditing(invoice)}
                    />
                  ))}
                </div>
              </div>
            ),
          )}
        </div>
      )}

      <PurchaseTaxInvoiceDialog
        isOpen={editing !== undefined}
        onClose={() => setEditing(undefined)}
        invoice={editing || null}
        taxMonth={month}
        sellers={report?.sellers || []}
        vatRate={vatRate}
        onSaved={onSaved}
      />
    </>
  );
};

export default PurchaseTaxSection;
