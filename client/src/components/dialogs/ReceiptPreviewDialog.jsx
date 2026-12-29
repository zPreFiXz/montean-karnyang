import { useLayoutEffect, useRef, useState } from "react";
import usePaperFit, {
  FADE_ONLY_STYLE,
  MM,
  PAPER_HEIGHT_MM,
  PAPER_WIDTH_MM,
} from "@/hooks/usePaperFit";
import { Printer, Download, LoaderCircle } from "lucide-react";
import FormButton from "@/components/forms/FormButton";
import ReceiptPaper from "@/components/receipt/ReceiptPaper";
import {
  asDeliveryNote,
  asDepositReceipt,
  depositTermsOf,
  DEPOSIT_TERMS,
  asIssued,
  canReprintDeliveryNote,
  chequeNoteRow,
  hasShortenableName,
  isAbbreviatedTaxInvoice,
  jobSheetNo,
  jobSheetPages,
  receiptDocNo,
  receiptCopyLabels,
  COPY_CHOICES,
  receiptDocTitle,
  receiptPageCount,
  withChosenTaxKind,
} from "@/utils/receipt";
import JobSheetPaper from "@/components/receipt/JobSheetPaper";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "sonner";
import { printRepairReceipt, renderRepairImages } from "@/api/repair";
import { isSaleRepair, isNoVehicleRepair } from "@/utils/repairDisplay";
import { DEPOSIT_NOTE_MAX } from "@/utils/schemas";
import { Input } from "@/components/ui/input";
import { toastError } from "@/utils/handleError";
import { withMinDuration } from "@/utils/withMinDuration";
import ToggleSwitch from "@/components/ui/ToggleSwitch";
import PillButton from "@/components/ui/PillButton";
import DialogTitleBar from "@/components/dialogs/DialogTitleBar";

// "ต้นฉบับและสำเนา" ยาวกว่าช่องอื่น
const COPY_OPTIONS = COPY_CHOICES.map((choice) => ({
  ...choice,
  wide: choice.id === "both",
}));
const TAX_KIND_TABS = [
  { id: "ABBREVIATED", label: "อย่างย่อ" },
  { id: "FULL", label: "เต็มรูป" },
];

const downloadPng = (base64, fileName) => {
  const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // ปล่อยให้เบราว์เซอร์เริ่มดาวน์โหลดก่อนค่อยคืนหน่วยความจำ
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// แถบเลื่อนแบบเดียวกับแท็บช่วงล่างและแท็บในหน้ารายงาน ให้ต่างจากแถวเลือกเอกสารด้านบน
// ระบุ transition เฉพาะที่ขยับ ไม่งั้นตอนซ่อนแถว (invisible) จะค้างอยู่ 300ms
// ช่องที่ข้อความยาวกว่า (wide) กว้างกว่าช่องอื่น แถบเลื่อนวัดตำแหน่งจากปุ่มจริง
const SegmentPicker = ({ options, value, onChange, label }) => {
  const buttonRefs = useRef({});
  const [thumb, setThumb] = useState(null);

  useLayoutEffect(() => {
    const button = buttonRefs.current[value];
    if (button)
      setThumb({ left: button.offsetLeft, width: button.offsetWidth });
  }, [value]);

  return (
    <div
      role="tablist"
      aria-label={label}
      className="relative flex w-full rounded-lg bg-gray-100 p-1"
    >
      {thumb && (
        <div
          aria-hidden="true"
          className="bg-gradient-primary absolute top-1 bottom-1 rounded-lg shadow-lg transition-[left,width] duration-300 ease-out"
          style={thumb}
        />
      )}
      {options.map((choice) => (
        <button
          key={choice.id}
          ref={(node) => {
            buttonRefs.current[choice.id] = node;
          }}
          type="button"
          role="tab"
          aria-selected={value === choice.id}
          onClick={() => onChange(choice.id)}
          className={`font-athiti relative z-10 flex h-10 min-w-0 cursor-pointer items-center justify-center rounded-lg text-lg font-semibold whitespace-nowrap transition-colors duration-300 ease-out md:text-xl ${
            choice.wide ? "flex-[1.6]" : "flex-1"
          } ${value === choice.id ? "text-white" : "text-subtle-dark"}`}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
};

// onDepositNoteSaved = เซิร์ฟเวอร์บันทึกข้อความบนใบรับเงินมัดจำแล้ว หน้ารายละเอียดเก็บค่าใหม่ไว้ เปิดอีกครั้งจะได้ข้อความเดิม
const ReceiptPreviewDialog = ({
  repair: rawRepair,
  open,
  onOpenChange,
  onDepositNoteSaved,
  // พิมพ์หรือบันทึกรูปใบกำกับภาษีแล้ว หน้าบิลดึงเลขที่ออกกับสถานะสำเนามาใหม่
  onPrinted,
}) => {
  const repair = asIssued(rawRepair);
  // วาดขนาดจริงของ A5 แล้วสเกลทั้งแผ่นให้พอดีไดอะล็อก ตัวอย่างจึงตรงกับที่พิมพ์
  // ส่วนที่ไม่ใช่กระดาษติดคลาส receipt-chrome ไว้ วัดรวมจากคลาสนั้น
  const viewportRef = useRef(null);
  const [isPrintingAtShop, setIsPrintingAtShop] = useState(false);
  const [isSavingImage, setIsSavingImage] = useState(false);
  const [showCustomer, setShowCustomer] = useState(false);
  const [taxKind, setTaxKind] = useState("FULL");
  const [showBrand, setShowBrand] = useState(false);
  const [docType, setDocType] = useState("receipt");
  const [copyChoice, setCopyChoice] = useState("both");
  const [depositNote, setDepositNote] = useState("");

  const { contentRef, paperRef, scale, isMeasured } = usePaperFit({
    open,
    chromeEstimate: 180,
    // เปิดใหม่ทุกครั้งกลับไปค่าเริ่มต้น หน่วยงานกับร้านค้าใช้ใบไปเบิกจ่าย
    // ลูกค้าชื่อ "นอกสถานที่" ก็แสดงไว้ก่อน
    onOpen: () => {
      setShowCustomer(
        !!repair?.customer?.organizationType ||
          repair?.customer?.name?.trim() === "นอกสถานที่",
      );
      // ใบที่ออกแล้วเริ่มที่แบบเดิม ยังไม่ออก = ค่าเริ่มต้นจากเซิร์ฟเวอร์
      setTaxKind(repair?.taxInvoice?.kind || "FULL");
      setShowBrand(false);
      setDocType("receipt");
      setCopyChoice("both");
      setDepositNote(rawRepair?.depositNote || DEPOSIT_TERMS.deposit.line);
    },
  });

  if (!repair) return null;

  // มัดจำ (ยังไม่ซ่อม) เป็นบรรทัดเดียว แก้ข้อความได้ ชำระบางส่วนมีรายการครบจึงไม่มีช่องนี้
  const hasDepositNote =
    !!repair.depositAmount && depositTermsOf(repair) === DEPOSIT_TERMS.deposit;
  // ส่งไปเฉพาะตอนพิมพ์ใบรับเงินมัดจำ ข้อความมาตรฐานเก็บเป็นค่าว่าง
  const depositNoteBody =
    docType === "deposit" && hasDepositNote
      ? {
          depositNote:
            depositNote.trim() === DEPOSIT_TERMS.deposit.line
              ? ""
              : depositNote.trim(),
        }
      : {};

  const previewTitle = (docRepair) =>
    docType === "deposit"
      ? depositTermsOf(repair).tabLabel
      : // ชื่อเต็มยาวเกินหัวหน้าต่างบนมือถือ ใบเต็มรูปหรืออย่างย่อดูได้จากชื่อบนกระดาษ
        docRepair.taxInvoice
        ? "ใบกำกับภาษี"
        : receiptDocTitle(docRepair);
  const docRepair =
    docType === "delivery"
      ? asDeliveryNote(repair)
      : docType === "deposit"
        ? asDepositReceipt(
            hasDepositNote
              ? { ...repair, depositNote: depositNote.trim() || null }
              : repair,
          )
        : withChosenTaxKind(repair, taxKind);
  const pageCount =
    docType === "job"
      ? jobSheetPages(repair).pages.length
      : receiptPageCount(docRepair, { showBrand });

  const isCreditBill = docRepair.status === "CREDIT";
  // ใบกำกับภาษีต้องมีชื่อที่อยู่ผู้ซื้อเสมอ (ต้องตรงกับ buildRepairDocument ฝั่งเซิร์ฟเวอร์)
  // ใบอย่างย่อไม่ต้องมีผู้ซื้อ สวิตช์ข้อมูลลูกค้ายังใช้ได้แบบใบเสร็จเดิม
  const isTaxInvoice = !!docRepair.taxInvoice;
  const isFullTaxInvoice = isTaxInvoice && !isAbbreviatedTaxInvoice(docRepair);
  const needsBuyer = !!docRepair.taxInvoice?.needsBuyer;
  const showsCustomer = showCustomer || isFullTaxInvoice;
  const canChooseTaxKind = !!repair.taxInvoice?.canChooseKind;
  const taxKindBody = canChooseTaxKind ? { taxKind } : {};
  const copyLabels =
    docType === "job" ? [null] : receiptCopyLabels(docRepair, copyChoice);
  const sheets = copyLabels.flatMap((copyLabel) =>
    Array.from({ length: pageCount }, (_, page) => ({ page, copyLabel })),
  );

  const customerName = repair.customer?.name || "";
  const customerAddress = repair.customer?.address || "";
  const hasCustomerInfo = !!(
    customerName ||
    customerAddress ||
    repair.customer?.taxId ||
    repair.customer?.phoneNumber
  );
  // ชื่อเต็มของใบกำกับภาษียาวเกินปุ่มบนมือถือเมื่อมีปุ่มอื่นข้างๆ
  const receiptTabLabel = repair.taxInvoice
    ? "ใบกำกับภาษี"
    : receiptDocTitle(repair);
  // ใบสั่งซ่อมมีเฉพาะงานที่มีรถและกำลังซ่อม ซ่อมเสร็จหรือยกเลิกแล้วช่างไม่ต้องใช้ใบนี้
  const showJobSheetTab =
    !isSaleRepair(repair) &&
    !isNoVehicleRepair(repair) &&
    repair.status === "IN_PROGRESS" &&
    !repair.isCancelled;
  const baseTabs = showJobSheetTab
    ? [
        { id: "receipt", label: receiptTabLabel },
        { id: "job", label: "ใบสั่งซ่อม" },
      ]
    : canReprintDeliveryNote(repair)
      ? [
          {
            id: "receipt",
            label: repair.taxInvoice ? "ใบกำกับภาษี" : "ใบเสร็จรับเงิน",
          },
          { id: "delivery", label: "ใบส่งของ" },
        ]
      : [];
  // บิลที่รับมัดจำพิมพ์ใบรับเงินมัดจำให้ลูกค้าเก็บเป็นหลักฐานได้ตลอด
  const docTabs = repair.depositAmount
    ? [
        ...(baseTabs.length
          ? baseTabs
          : [{ id: "receipt", label: receiptTabLabel }]),
        { id: "deposit", label: depositTermsOf(repair).tabLabel },
      ]
    : baseTabs;
  const canShortenNames = hasShortenableName(repair.repairItems || []);
  // ใบเสร็จรับเช็คกับใบรับเงินมัดจำมีบรรทัดเดียว ไม่มีชื่ออะไหล่ให้ย่อ
  // (ใบส่งของ และใบรับเงินชำระบางส่วนของบิลเดียวกันยังมีรายการครบ)
  const showsItemNames =
    !chequeNoteRow(docRepair) &&
    !(docType === "deposit" && docRepair.depositKind === "deposit");

  const handlePrintAtShop = async () => {
    if (isPrintingAtShop) return;

    try {
      setIsPrintingAtShop(true);
      await withMinDuration(() =>
        printRepairReceipt(repair.id, {
          showCustomer: showsCustomer,
          showBrand,
          docType,
          copyChoice,
          ...taxKindBody,
          ...depositNoteBody,
        }),
      );
      if ("depositNote" in depositNoteBody) {
        onDepositNoteSaved?.(depositNoteBody.depositNote || null);
      }
      if (isTaxInvoice) onPrinted?.();
      onOpenChange(false);
      toast.success(
        docType === "job"
          ? "สั่งพิมพ์ใบสั่งซ่อมแล้ว"
          : `สั่งพิมพ์${receiptDocTitle(docRepair)}แล้ว`,
      );
    } catch (error) {
      toastError(
        error,
        "พิมพ์ไม่สำเร็จ กรุณาตรวจสอบเครื่องพิมพ์แล้วลองใหม่อีกครั้ง",
      );
    } finally {
      setIsPrintingAtShop(false);
    }
  };

  const handleSaveImage = async () => {
    if (isSavingImage) return;

    try {
      setIsSavingImage(true);
      const res = await withMinDuration(() =>
        renderRepairImages(repair.id, {
          showCustomer: showsCustomer,
          showBrand,
          docType,
          copyChoice,
          ...taxKindBody,
          ...depositNoteBody,
        }),
      );
      if ("depositNote" in depositNoteBody) {
        onDepositNoteSaved?.(depositNoteBody.depositNote || null);
      }
      if (isTaxInvoice) onPrinted?.();
      const images = res.data?.images || [];
      // ไม่ใช้ภาษาไทยในชื่อไฟล์ เพราะบางระบบอ่านเพี้ยน
      const docNo =
        docType === "job" ? jobSheetNo(repair) : receiptDocNo(docRepair);
      const title =
        docType === "job" ? "ใบสั่งซ่อม" : receiptDocTitle(docRepair);
      // ใบรับเงินมัดจำใช้เลขเดียวกับบิล ต่อท้ายชื่อไฟล์ไว้ ไม่งั้นทับไฟล์ใบเสร็จ
      const fileBase =
        (docNo === repair.id ? `${title}-${repair.id}` : docNo) +
        (docType === "deposit" ? "_deposit" : "");

      // บางเบราว์เซอร์บล็อกการดาวน์โหลดหลายไฟล์ที่สั่งพร้อมกัน จึงเว้นจังหวะให้ทีละแผ่น
      for (const [index, image] of images.entries()) {
        // ขีดล่าง ไม่ใช่ขีด เลขเอกสารใช้ขีดคั่นอยู่แล้ว ต่อ -1 จะอ่านเหมือนเลขเอกสารอีกใบ
        const suffix = images.length > 1 ? `_${index + 1}` : "";
        downloadPng(image, `${fileBase}${suffix}.png`);
        if (index < images.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 300));
        }
      }
      toast.success(
        images.length > 1
          ? `บันทึกรูปแล้ว ${images.length} แผ่น`
          : "บันทึกรูปแล้ว",
      );
    } catch (error) {
      toastError(error, "บันทึกรูปไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setIsSavingImage(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={contentRef}
        style={FADE_ONLY_STYLE}
        // ถ้ากว้างตามกระดาษ ขนาดกระดาษก็คิดจากไดอะล็อกอีกที จะวนกันจนเห็นขยับตอนเปิด
        className={`flex max-h-[90svh] w-full max-w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-155 ${
          isMeasured ? "" : "opacity-0"
        }`}
        showCloseButton={false}
        // ไม่งั้น Radix จะโฟกัสปุ่มกากบาทแล้วขึ้นกรอบไฮไลท์ตั้งแต่เปิด
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogTitleBar
          title={
            docType === "job"
              ? "ตัวอย่างใบสั่งซ่อม"
              : `ตัวอย่าง${previewTitle(docRepair)}`
          }
          description="ตัวอย่างใบเสร็จก่อนพิมพ์"
          onClose={() => onOpenChange(false)}
          className="receipt-chrome mb-2"
        />

        {docTabs.length > 0 && (
          <div className="receipt-chrome mx-4 mb-2 flex justify-center gap-2">
            {docTabs.map((tab) => (
              <PillButton
                key={tab.id}
                active={docType === tab.id}
                onClick={() => setDocType(tab.id)}
              >
                {tab.label}
              </PillButton>
            ))}
          </div>
        )}

        {/* แท็บอื่นกันที่ไว้ สลับแท็บแล้วกล่องจะได้ไม่เปลี่ยนความสูง */}
        {canChooseTaxKind && (
          <div
            className={`receipt-chrome mx-4 mb-2 ${
              docType === "receipt" ? "" : "invisible"
            }`}
          >
            <SegmentPicker
              options={TAX_KIND_TABS}
              value={taxKind}
              onChange={setTaxKind}
              label="ชนิดใบกำกับภาษี"
            />
          </div>
        )}

        {/* บิลที่สลับใบเสร็จกับใบส่งของได้ แถบนี้กาง/ยุบตามเอกสารที่เลือก
            receipt-chrome อยู่ชั้นในสุด ตอนยุบยังวัดได้ความสูงจริง ขนาดกระดาษจึงเผื่อที่ไว้ให้ตอนกาง */}
        {(isCreditBill || canReprintDeliveryNote(repair)) && (
          <div
            inert={!isCreditBill}
            className={`grid transition-all duration-200 motion-reduce:transition-none ${
              isCreditBill
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="overflow-hidden">
              <div className="receipt-chrome mx-4 pb-2">
                <SegmentPicker
                  options={COPY_OPTIONS}
                  value={copyChoice}
                  onChange={setCopyChoice}
                  label="ต้นฉบับหรือสำเนา"
                />
              </div>
            </div>
          </div>
        )}

        {/* receipt-chrome อยู่ชั้นในสุดแบบแถบต้นฉบับและสำเนา ขนาดกระดาษเผื่อที่ไว้ให้ตอนกาง */}
        {hasDepositNote && (
          <div
            inert={docType !== "deposit"}
            className={`grid transition-all duration-200 motion-reduce:transition-none ${
              docType === "deposit"
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="overflow-hidden">
              <div className="receipt-chrome font-athiti mx-4 flex items-center gap-3 pb-2">
                <label
                  htmlFor="deposit-note"
                  className="text-subtle-dark shrink-0 text-lg font-medium md:text-xl"
                >
                  รายการ:
                </label>
                <Input
                  id="deposit-note"
                  value={depositNote}
                  maxLength={DEPOSIT_NOTE_MAX}
                  placeholder={DEPOSIT_TERMS.deposit.line}
                  onChange={(e) => setDepositNote(e.target.value)}
                  className="bg-surface focus-visible:!border-primary focus-visible:!ring-primary/35 h-[41px] min-w-0 flex-1 rounded-[20px] px-3 text-lg font-medium placeholder:text-lg placeholder:font-light focus-visible:!border-2 md:text-xl md:placeholder:text-xl"
                />
              </div>
            </div>
          </div>
        )}

        {/* กันที่ไว้เท่ากันทั้งสองแท็บ สลับแท็บแล้วกล่องจะได้ไม่เปลี่ยนความสูง */}
        {((hasCustomerInfo && !isFullTaxInvoice) || canShortenNames) && (
          <div
            className={`receipt-chrome mx-4 mb-2 flex flex-wrap justify-center gap-x-5 gap-y-1 ${
              docType === "job" ? "invisible" : ""
            }`}
          >
            {[
              {
                label: "แสดงข้อมูลลูกค้า",
                value: showCustomer,
                onToggle: () => setShowCustomer((value) => !value),
                visible: hasCustomerInfo && !isFullTaxInvoice,
              },
              {
                label: "แสดงชื่ออะไหล่แบบเต็ม",
                value: showBrand,
                onToggle: () => setShowBrand((value) => !value),
                visible: canShortenNames && showsItemNames,
              },
            ]
              .filter((item) => item.visible)
              .map((item) => (
                <ToggleSwitch
                  key={item.label}
                  checked={item.value}
                  onChange={item.onToggle}
                  label={item.label}
                />
              ))}
          </div>
        )}

        <div
          ref={viewportRef}
          id="receipt-viewport"
          // scrollbar-gutter คงที่ ไม่งั้นแถบเลื่อนโผล่แล้วความกว้างเปลี่ยน วัดขนาดใหม่วนไปมา
          style={{ height: PAPER_HEIGHT_MM * MM * scale }}
          className="mx-5 mb-2 min-h-0 shrink overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable]"
        >
          {/* การสเกลไม่เปลี่ยนขนาดในการจัดหน้า กรอบจึงต้องเท่าขนาดหลังย่อ */}
          <div className="flex flex-col items-center gap-3">
            {sheets.map(({ page, copyLabel }, sheetIndex) => (
              <div
                key={`${copyLabel}-${page}`}
                style={{
                  width: PAPER_WIDTH_MM * MM * scale,
                  height: PAPER_HEIGHT_MM * MM * scale,
                }}
                className="shrink-0"
              >
                {/* ตัวนี้คือสิ่งเดียวที่ถูกพิมพ์ (ดู @media print ใน index.css) */}
                <div
                  ref={sheetIndex === 0 ? paperRef : undefined}
                  className={`receipt-paper font-athiti relative h-[210mm] w-[148mm] origin-top-left overflow-hidden bg-white p-[10mm] text-[11pt] leading-tight text-black ${
                    // ขอบล่าง 4 มม. เอาที่ให้ QR (ตรงกับ .receipt-fill ฝั่งเซิร์ฟเวอร์)
                    docType === "job" ? "" : "flex flex-col pb-[4mm]"
                  }`}
                  style={{ transform: `scale(${scale})` }}
                >
                  {docType === "job" ? (
                    <JobSheetPaper repair={repair} pageIndex={page} />
                  ) : (
                    <ReceiptPaper
                      repair={docRepair}
                      showCustomer={showsCustomer}
                      showBrand={showBrand}
                      pageIndex={page}
                      copyLabel={copyLabel}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="receipt-chrome flex-shrink-0 px-5 pt-2 pb-4">
          {needsBuyer && docType === "receipt" && (
            <p className="text-destructive font-athiti mb-2 text-center text-lg md:text-xl">
              ใบกำกับภาษีต้องมีชื่อและที่อยู่ลูกค้า
              กรุณาแก้ไขบิลเพิ่มข้อมูลลูกค้าก่อนพิมพ์
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSaveImage}
              disabled={isSavingImage || (needsBuyer && docType === "receipt")}
              className="font-athiti bg-surface text-primary border-primary flex h-[41px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[20px] border text-lg font-semibold whitespace-nowrap duration-300 disabled:cursor-not-allowed disabled:opacity-70 md:text-xl"
            >
              {isSavingImage ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              บันทึกรูป
            </button>
            <FormButton
              label={
                <div className="flex items-center justify-center gap-2">
                  <Printer className="h-4 w-4" />
                  พิมพ์
                </div>
              }
              isLoading={isPrintingAtShop}
              onClick={handlePrintAtShop}
              disabled={needsBuyer && docType === "receipt"}
              className="font-athiti bg-gradient-primary mr-0 ml-0 flex-1"
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ReceiptPreviewDialog;
