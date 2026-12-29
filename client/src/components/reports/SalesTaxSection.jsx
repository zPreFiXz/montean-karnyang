import { useNavigate } from "react-router";
import { Download, ReceiptText, TriangleAlert } from "lucide-react";
import TaxInvoiceCard from "@/components/reports/TaxInvoiceCard";
import {
  formatDate,
  formatDateShort,
  formatPlate,
  getProvinceName,
} from "@/utils/formats";
import { branchLabel, groupByDay } from "@/utils/vat";
import { downloadCsv } from "@/utils/csv";

const isAbbreviated = (invoice) => invoice.kind === "ABBREVIATED";
// ใบอย่างย่อไม่มีผู้ซื้อ รายงานภาษีขายเขียนว่าขายปลีก
const buyerOf = (invoice) =>
  invoice.buyerName || (isAbbreviated(invoice) ? "ขายปลีก" : "ไม่ระบุ");

// ไฟล์สำหรับเปิดใน Excel ส่งนักบัญชี ใบที่ยกเลิกยังอยู่ในลำดับ แต่ไม่มียอด
const downloadSalesTaxCsv = (invoices, month) => {
  const header = [
    "ลำดับ",
    "วันที่",
    "เลขที่ใบกำกับภาษี",
    "ประเภท",
    "ชื่อผู้ซื้อ",
    "เลขประจำตัวผู้เสียภาษีอากร",
    "สาขา",
    "มูลค่าสินค้าหรือบริการ",
    "ภาษีมูลค่าเพิ่ม",
    "จำนวนเงินรวม",
    "หมายเหตุ",
  ];
  const rows = invoices.map((invoice, index) => {
    const isCancelled = !!invoice.cancelledAt;
    return [
      index + 1,
      formatDate(invoice.issuedAt),
      invoice.number,
      isAbbreviated(invoice) ? "อย่างย่อ" : "เต็มรูป",
      buyerOf(invoice),
      invoice.buyerTaxId || "",
      invoice.buyerTaxId ? branchLabel(invoice.buyerBranch) : "",
      isCancelled ? "0.00" : invoice.baseAmount.toFixed(2),
      isCancelled ? "0.00" : invoice.vatAmount.toFixed(2),
      isCancelled ? "0.00" : invoice.totalAmount.toFixed(2),
      isCancelled ? `ยกเลิก (${invoice.cancelReason || ""})` : "",
    ];
  });
  downloadCsv([header, ...rows], `sales-tax-${month}.csv`);
};

const plateOf = (repair) => {
  const plate = repair.vehicle?.licensePlate;
  return plate?.plateNumber
    ? `${formatPlate(plate.plateNumber)} ${getProvinceName(plate.province)}`
    : "";
};

const Badge = ({ tone, children }) => (
  <span
    className={`shrink-0 rounded-full px-2 text-sm font-semibold ${
      tone === "destructive"
        ? "bg-destructive/10 text-destructive"
        : "bg-primary/10 text-primary"
    }`}
  >
    {children}
  </span>
);

const SalesTaxSection = ({ report, month }) => {
  const navigate = useNavigate();
  const invoices = report?.invoices || [];
  const missing = report?.missing || [];

  const openRepair = (repairId) => navigate(`/repairs/${repairId}`);

  return (
    <>
      {missing.length > 0 && (
        <>
          <div className="flex items-center gap-2 pt-4">
            <div className="bg-destructive flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
              <TriangleAlert className="text-surface h-5 w-5" />
            </div>
            <p className="text-normal text-[22px] font-semibold whitespace-nowrap md:text-2xl">
              ยังไม่ออกใบกำกับภาษี ({missing.length})
            </p>
          </div>
          <p className="text-subtle-dark mt-1 text-lg md:text-xl">
            {report?.setting?.abbreviatedEnabled
              ? "บิลที่รับเงินแล้วแต่ยังไม่มีเลขใบกำกับภาษี กรุณาเปิดบิลแล้วพิมพ์ใบกำกับภาษี"
              : "บิลที่รับเงินแล้วแต่ไม่มีชื่อหรือที่อยู่ลูกค้า กรุณาแก้ไขบิลแล้วพิมพ์ใบกำกับภาษี หรือเปิดใบอย่างย่อในการตั้งค่า"}
          </p>
          <div className="desktop-grid flex flex-col gap-3 pt-3">
            {missing.map((repair) => (
              <TaxInvoiceCard
                key={repair.id}
                icon={TriangleAlert}
                iconClass="bg-destructive"
                title={repair.customer?.name || plateOf(repair) || repair.jobNo}
                subtitle={[
                  repair.receiptNo || repair.jobNo,
                  formatDateShort(repair.paidAt),
                ]
                  .filter(Boolean)
                  .join(" | ")}
                amount={repair.totalPrice}
                onClick={() => openRepair(repair.id)}
              />
            ))}
          </div>
        </>
      )}

      <div className="flex items-center gap-2 pt-4">
        <p className="text-normal text-[22px] font-semibold whitespace-nowrap md:text-2xl">
          {invoices.length > 0
            ? `ใบกำกับภาษีขาย (${invoices.length})`
            : "ใบกำกับภาษีขาย"}
        </p>
        {invoices.length > 0 && (
          <button
            type="button"
            onClick={() => downloadSalesTaxCsv(invoices, month)}
            className="bg-primary/10 text-primary ml-auto flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-lg font-semibold md:text-xl"
          >
            <Download className="h-5 w-5" />
            Excel
          </button>
        )}
      </div>

      {invoices.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-10">
          <p className="text-subtle-light text-center text-xl md:text-[22px]">
            ไม่มีใบกำกับภาษีขายในเดือนนี้
          </p>
        </div>
      ) : (
        <div className="pt-2">
          {Object.entries(groupByDay(invoices, "issuedAt")).map(
            ([day, rows]) => (
              <div key={day} className="mb-4">
                <p className="text-subtle-dark mb-2 text-lg font-medium md:text-xl">
                  {day}
                </p>
                <div className="desktop-grid flex flex-col gap-3">
                  {rows.map((invoice) => {
                    const isCancelled = !!invoice.cancelledAt;
                    return (
                      <TaxInvoiceCard
                        key={invoice.id}
                        icon={ReceiptText}
                        iconClass={isCancelled ? "bg-subtle-light" : undefined}
                        title={invoice.number}
                        badge={
                          isCancelled ? (
                            <Badge tone="destructive">ยกเลิก</Badge>
                          ) : isAbbreviated(invoice) ? (
                            <Badge>อย่างย่อ</Badge>
                          ) : null
                        }
                        subtitle={buyerOf(invoice)}
                        amount={invoice.totalAmount}
                        vatAmount={invoice.vatAmount}
                        isStruck={isCancelled}
                        onClick={() => openRepair(invoice.repairId)}
                      />
                    );
                  })}
                </div>
              </div>
            ),
          )}
        </div>
      )}
    </>
  );
};

export default SalesTaxSection;
