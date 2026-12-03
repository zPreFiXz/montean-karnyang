import { useEffect, useState } from "react";
import usePaperFit, {
  FADE_ONLY_STYLE,
  MM,
  PAPER_HEIGHT_MM,
  PAPER_WIDTH_MM,
} from "@/hooks/usePaperFit";
import { X, Printer } from "lucide-react";
import FormButton from "@/components/forms/FormButton";
import CreditSummaryPaper from "@/components/receipt/CreditSummaryPaper";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { peekOrganizationBillNo, printOrganizationBill } from "@/api/customer";
import { toastError } from "@/utils/handleError";
import { withMinDuration } from "@/utils/withMinDuration";
import { billSheets, byDeliveryNo, purchaseTotalOf } from "@/utils/receipt";
import { formatMonth, monthKey } from "@/utils/formats";

// แสดงรายการอะไหล่หรือแถวละบิล จำแยกตามลูกค้าในเครื่องนี้ ร้านที่ต้องการแบบเต็มไม่ต้องเปิดทุกครั้ง
const ITEMIZED_KEY = (customerId) => `org-bill-itemized-${customerId}`;
const loadItemized = (customerId) => {
  try {
    return localStorage.getItem(ITEMIZED_KEY(customerId)) === "1";
  } catch {
    return false;
  }
};

const OrganizationBillPreviewDialog = ({
  customer,
  repairs: allRepairs,
  // ร้านค้า: อะไหล่ที่เรารับจากร้านที่ยังไม่หักกลบ (ชุดเดียวกับที่เซิร์ฟเวอร์ใส่ในใบที่พิมพ์)
  purchases: allPurchases = [],
  // พิมพ์ของเดือนไหน (เช่น 2026-09) ไม่ส่งมา = บิลที่ยังค้างชำระทั้งหมด
  month,
  // ใบวางบิลเก่าของเดือนที่ชำระครบแล้ว (เซิร์ฟเวอร์ประกอบชุดเดียวกันจากบิลที่เคยลงเครดิต)
  reprint = false,
  // หน้ารายละเอียดลูกค้า: บิลค้างหลายเดือนเลือกได้ว่าวางบิลทุกเดือนหรือเดือนเดียว (ตรงกับใบวางบิลรายเดือนในหน้าประวัติ)
  monthPicker = false,
  open,
  onOpenChange,
}) => {
  const [isPrinting, setIsPrinting] = useState(false);
  // "" = ทุกเดือน
  const [pickedMonth, setPickedMonth] = useState("");
  useEffect(() => {
    if (open) setPickedMonth("");
  }, [open, customer?.id]);
  // เดือนที่มีบิลค้างหรืออะไหล่หักกลบ เก่าสุดก่อน
  const monthOptions = monthPicker
    ? [
        ...new Set([
          ...(allRepairs || []).map((repair) => monthKey(repair.createdAt)),
          ...allPurchases.map((purchase) => monthKey(purchase.takenAt)),
        ]),
      ].sort()
    : [];
  const showMonthPicker = monthOptions.length > 1;
  const activeMonth = month ?? (pickedMonth || undefined);
  const repairs = pickedMonth
    ? (allRepairs || []).filter(
        (repair) => monthKey(repair.createdAt) === pickedMonth,
      )
    : allRepairs;
  const purchases = pickedMonth
    ? allPurchases.filter(
        (purchase) => monthKey(purchase.takenAt) === pickedMonth,
      )
    : allPurchases;
  const [billingNo, setBillingNo] = useState("");
  const [issuedAt, setIssuedAt] = useState(null);
  const [itemized, setItemized] = useState(false);

  useEffect(() => {
    if (open && customer?.id) setItemized(loadItemized(customer.id));
  }, [open, customer?.id]);

  const toggleItemized = () => {
    const next = !itemized;
    setItemized(next);
    try {
      localStorage.setItem(ITEMIZED_KEY(customer.id), next ? "1" : "0");
    } catch {
      // เก็บไม่ได้ก็แค่ไม่จำ เปิดครั้งหน้าเริ่มแบบแถวละบิล
    }
  };

  // ถามเลขทุกครั้งที่เปิด เพราะชุดบิลอาจเปลี่ยนไปแล้ว
  useEffect(() => {
    if (!open || !customer?.id) return;
    let isCurrent = true;
    setBillingNo("");
    setIssuedAt(null);
    peekOrganizationBillNo(customer.id, activeMonth, reprint)
      .then((res) => {
        if (!isCurrent) return;
        setBillingNo(res.data?.number || "");
        // ใบเก่าลงวันที่ที่ออกครั้งแรก ใบที่ยังไม่เคยพิมพ์ลงวันที่วันนี้
        setIssuedAt(reprint ? res.data?.issuedAt || null : null);
      })
      .catch(() => {});
    return () => {
      isCurrent = false;
    };
  }, [open, customer?.id, activeMonth, reprint]);

  const { contentRef, paperRef, scale, isMeasured } = usePaperFit({
    open,
    chromeEstimate: 175,
  });

  if (!customer || (!allRepairs?.length && !allPurchases.length)) return null;

  // เรียงตามเลขใบส่งของ ให้ตรงกับใบที่พิมพ์
  const ordered = [...(repairs || [])].sort(byDeliveryNo);
  // บิลรถแสดงแบบเดิมเสมอ (ดู billSheets) ร้านที่มีแต่บิลรถจึงไม่ต้องมีสวิตช์
  const canItemize = ordered.some(
    (repair) => !repair.vehicle && repair.repairItems?.length > 0,
  );
  const pages = billSheets(ordered, purchases, { itemized });
  const billTotal = ordered.reduce(
    (sum, repair) => sum + Number(repair.totalPrice || 0),
    0,
  );
  const purchaseTotal = purchaseTotalOf(purchases);

  const handlePrint = async () => {
    if (isPrinting) return;

    try {
      setIsPrinting(true);
      const res = await withMinDuration(() =>
        printOrganizationBill(customer.id, activeMonth, itemized, reprint),
      );
      toast.success(res.data?.message || "สั่งพิมพ์ใบวางบิลแล้ว");
    } catch (error) {
      toastError(
        error,
        "พิมพ์ไม่สำเร็จ กรุณาตรวจสอบเครื่องพิมพ์แล้วลองใหม่อีกครั้ง",
      );
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={contentRef}
        style={FADE_ONLY_STYLE}
        className={`flex max-h-[90svh] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-155 ${
          isMeasured ? "" : "opacity-0"
        }`}
        showCloseButton={false}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="receipt-chrome relative mt-4 mb-2 flex min-h-11 flex-shrink-0 items-center justify-center px-16">
          <DialogTitle className="font-athiti text-subtle-dark text-center text-[22px] font-medium md:text-2xl">
            ตัวอย่างใบวางบิล
          </DialogTitle>
          <DialogDescription className="sr-only">
            สรุปบิลที่ค้างชำระของลูกค้ารายนี้
          </DialogDescription>
          <button
            onClick={() => onOpenChange(false)}
            aria-label="ปิดหน้าต่าง"
            className="absolute top-1/2 right-5 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/5"
          >
            <X size={20} className="text-subtle-dark" />
          </button>
        </div>

        {/* สวิตช์แบบเดียวกับหน้าตัวอย่างใบเสร็จ (แสดงข้อมูลลูกค้า) */}
        {/* ปุ่มแบบเดียวกับแถวเลือกเอกสารในหน้าตัวอย่างใบเสร็จ หลายเดือนจนเกินจอเลื่อนดูได้ */}
        {showMonthPicker && (
          // ระยะขอบอยู่ในแถวด้านใน ไม่งั้นเลื่อนสุดขวาแล้วปุ่มสุดท้ายชิดขอบหน้าต่าง
          <div className="receipt-chrome scrollbar-hide mb-2 scroll-px-4 overflow-x-auto">
            <div className="mx-auto flex w-max min-w-full gap-2 px-4">
              {[
                { id: "", label: "ทุกเดือน" },
                ...monthOptions.map((key) => ({
                  id: key,
                  label: formatMonth(`${key}-01`),
                })),
              ].map((option) => (
                <button
                  key={option.id || "all"}
                  type="button"
                  onClick={(e) => {
                    setPickedMonth(option.id);
                    // ปุ่มที่โดนตัดอยู่ขอบจอ เลื่อนให้เห็นทั้งปุ่ม
                    e.currentTarget.scrollIntoView({
                      behavior: "smooth",
                      block: "nearest",
                      inline: "nearest",
                    });
                  }}
                  aria-pressed={pickedMonth === option.id}
                  className={`font-athiti h-9.5 flex-1 shrink-0 cursor-pointer rounded-[20px] border px-4 text-lg font-semibold whitespace-nowrap duration-300 md:text-xl ${
                    pickedMonth === option.id
                      ? "bg-primary text-surface border-transparent"
                      : "border-subtle-light text-subtle-dark bg-surface"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {canItemize && (
          <div className="receipt-chrome mx-4 mb-2 flex justify-center">
            <button
              type="button"
              onClick={toggleItemized}
              role="switch"
              aria-checked={itemized}
              className="font-athiti flex cursor-pointer items-center gap-2"
            >
              <span
                className={`flex h-5.5 w-9.5 shrink-0 items-center rounded-full p-[3px] transition-colors duration-300 ${
                  itemized ? "bg-primary" : "bg-gray-300"
                }`}
              >
                <span
                  className={`bg-surface h-4 w-4 rounded-full transition-transform duration-300 ${
                    itemized ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </span>
              <span
                className={`text-lg font-medium md:text-xl ${
                  itemized ? "text-primary" : "text-subtle-dark"
                }`}
              >
                แสดงรายการอะไหล่
              </span>
            </button>
          </div>
        )}

        <div
          style={{ height: PAPER_HEIGHT_MM * MM * scale }}
          className="mx-5 mb-2 min-h-0 shrink overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable]"
        >
          <div className="flex flex-col items-center gap-3">
            {pages.map((pageEntries, pageIndex) => (
              <div
                key={pageIndex}
                style={{
                  width: PAPER_WIDTH_MM * MM * scale,
                  height: PAPER_HEIGHT_MM * MM * scale,
                }}
                className="shrink-0"
              >
                <div
                  ref={pageIndex === 0 ? paperRef : undefined}
                  className="receipt-paper font-athiti flex h-[210mm] w-[148mm] origin-top-left flex-col overflow-hidden bg-white p-[10mm] pb-[4mm] text-[11pt] leading-tight text-black"
                  style={{ transform: `scale(${scale})` }}
                >
                  <CreditSummaryPaper
                    customer={customer}
                    entries={pageEntries}
                    billTotal={billTotal}
                    purchaseTotal={purchaseTotal}
                    hasPurchases={purchases.length > 0}
                    // หลายแผ่นเขียนเลขต่อเนื่องแบบใบเสร็จ (ตรงกับฝั่งเซิร์ฟเวอร์)
                    docNo={
                      pages.length > 1 && billingNo
                        ? `${billingNo}/${pageIndex + 1}`
                        : billingNo
                    }
                    isLastPage={pageIndex === pages.length - 1}
                    issuedAt={issuedAt}
                    paid={reprint}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="receipt-chrome flex-shrink-0 px-5 pt-2 pb-4">
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="font-athiti bg-surface text-subtle-dark border-subtle-light flex h-[41px] flex-1 cursor-pointer items-center justify-center rounded-[20px] border text-lg font-semibold md:text-xl"
            >
              ปิด
            </button>
            <FormButton
              label={
                <div className="flex items-center justify-center gap-2">
                  <Printer className="h-4 w-4" />
                  พิมพ์
                </div>
              }
              isLoading={isPrinting}
              onClick={handlePrint}
              className="font-athiti bg-gradient-primary mr-0 ml-0 flex-1"
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default OrganizationBillPreviewDialog;
