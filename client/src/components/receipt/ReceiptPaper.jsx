import { formatPhone } from "@/utils/formats";
import { bahtText } from "@/utils/bahtText";
import {
  PAYMENT_BOXES,
  PAYMENT_QR_NAME,
  SHOP,
  buildReceiptPages,
  formatMoneyFixed,
  VAT_INCLUDED_TEXT,
  rowsLimitOf,
  shopAddressOf,
  taxSubtitleOf,
  depositDueDateText,
  receiptSummaryOf,
  formatAmount,
  formatMoney,
  hasPaymentQr,
  paymentLineRows,
  showsPaymentBoxes,
  quantityLabel,
  receiptDocNo,
  receiptDocTitle,
  receiptHeaderInfo,
  rowLines,
  receiptRowName,
  customerNameOf,
} from "@/utils/receipt";

const ReceiptPaper = ({
  repair,
  showCustomer = true,
  showBrand = true,
  pageIndex = 0,
  copyLabel = null,
}) => {
  const { day, month, year, vehicleName, plateText, fleetNo } =
    receiptHeaderInfo(repair);
  const customerName = customerNameOf(repair);
  const customerAddress = repair.customer?.address || "";
  const customerTaxId = repair.customer?.taxId || "";
  const customerPhone = repair.customer?.phoneNumber || "";

  const { pages, discountItems } = buildReceiptPages(repair, { showBrand });
  const pageCount = pages.length;
  const items = pages[pageIndex] || [];
  const isLastPage = pageIndex === pageCount - 1;
  const showPaymentQr = isLastPage && hasPaymentQr(repair);
  // ต้องตรงกับ receiptHtml.js ฝั่งเซิร์ฟเวอร์
  const signLabels =
    repair.status === "CREDIT"
      ? ["ผู้รับของ", "ผู้ส่งของ"]
      : repair.status === "ESTIMATE"
        ? ["ผู้อนุมัติ", "ผู้เสนอราคา"]
        : ["ผู้จ่ายเงิน", "ผู้รับเงิน"];

  const summary = receiptSummaryOf(repair, discountItems);
  const summaryRows = isLastPage ? summary.lines : 0;
  const usedLines = items.reduce(
    (sum, row) => sum + rowLines(row, showBrand),
    0,
  );
  const blankRows = Math.max(0, rowsLimitOf(repair) - usedLines - summaryRows);
  const money = summary.fixed ? formatMoneyFixed : formatMoney;
  const taxSubtitle = taxSubtitleOf(repair);
  // ชื่อส่วนลดพิมพ์เองได้ยาวเท่าไรก็ได้ ให้ตัดขึ้นบรรทัดใหม่ แถวอื่นเป็นคำสั้นที่ระบบตั้ง
  const dueDateText = depositDueDateText(repair);
  // แถวแรกใต้ยอดรวมกินที่ว่างฝั่งซ้ายของทุกแถว (ต้องตรงกับ due-note ใน receiptHtml.js)
  const belowLeft = (index) =>
    !dueDateText ? (
      <td colSpan={2} />
    ) : index === 0 ? (
      <td
        colSpan={2}
        rowSpan={summary.below.length}
        // สองบรรทัดตายตัว ไม่ให้ตัดคำต่างกันระหว่างตัวอย่างกับใบที่พิมพ์
        className="pt-[3px] pr-2 align-top text-[10.5pt] leading-[1.3] whitespace-nowrap"
      >
        <div>
          กรุณาชำระส่วนที่เหลือภายในวันที่{" "}
          <span className="font-semibold">{dueDateText}</span>
        </div>
        <div>
          หากเกินกำหนด ขอสงวนสิทธิ์
          <span className="font-semibold">ไม่คืนเงินมัดจำทุกกรณี</span>
        </div>
      </td>
    ) : null;
  const summaryRow = (row, index, rows) => (
    <tr key={row.key}>
      {rows === summary.below ? belowLeft(index) : <td colSpan={2} />}
      <td
        className={`border border-black px-1 text-center ${
          row.key.startsWith("discount-") ? "" : "whitespace-nowrap"
        }`}
      >
        {row.label}
      </td>
      <td
        className={`border border-black px-1 text-right ${row.bold ? "font-semibold" : ""}`}
      >
        {money(row.amount)}
      </td>
    </tr>
  );

  return (
    <>
      {/* ใบที่ยกเลิกประทับคำว่ายกเลิกทับกลางใบ เอาไปใช้เป็นหลักฐานจ่ายเงินไม่ได้ ยังอ่านรายการข้างใต้ได้
          (ต้องตรงกับ .void-mark ใน receiptHtml.js) */}
      {repair.isCancelled && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <span className="-rotate-30 rounded-xl border-[6px] border-black/15 px-6 text-[72pt] leading-tight font-bold text-black/15">
            ยกเลิก
          </span>
        </div>
      )}
      <div className="flex-none">
        <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
          <span />
          <div className="text-center">
            <p className="text-[15pt] font-semibold">
              {receiptDocTitle(repair)}
              {repair.isCancelled && " (ยกเลิก)"}
            </p>
            {copyLabel && <p>({copyLabel})</p>}
            {taxSubtitle && <p>{taxSubtitle}</p>}
            <p className="text-[17pt] font-semibold">{SHOP.name}</p>
          </div>
          <p className="flex items-end justify-end gap-1 whitespace-nowrap">
            เลขที่
            {/* บิลหลายแผ่นเขียนเลขต่อเนื่องแบบ RE-6909-0001/1 RE-6909-0001/2 ตามแบบเอกสารต่อเนื่องของไทย */}
            <span className="min-w-10.5 border-b border-dotted border-black text-center font-semibold">
              {pageCount > 1
                ? `${receiptDocNo(repair)}/${pageIndex + 1}`
                : receiptDocNo(repair)}
            </span>
          </p>
        </div>

        <p className="mt-0.5 text-center">{shopAddressOf(repair)}</p>
        <p className="text-center">{SHOP.contact}</p>

        <div className="mt-2 flex justify-end gap-3">
          <p className="flex items-end gap-1">
            วันที่
            <span className="w-13 border-b border-dotted border-black text-center font-semibold">
              {day}
            </span>
          </p>
          <p className="flex items-end gap-1">
            เดือน
            <span className="w-23 border-b border-dotted border-black text-center font-semibold">
              {month}
            </span>
          </p>
          <p className="flex items-end gap-1">
            พ.ศ.
            <span className="w-13 border-b border-dotted border-black text-center font-semibold">
              {year}
            </span>
          </p>
        </div>

        <div className="mt-1.5 space-y-[5px]">
          {/* ต้องตรงกับ receiptHtml.js สาขาของผู้ซื้อต่อท้ายชื่อ */}
          <p className="flex items-end gap-1.5">
            <span className="whitespace-nowrap">ชื่อลูกค้า</span>
            <span className="min-w-0 flex-1 truncate border-b border-dotted border-black text-center font-semibold">
              {showCustomer ? customerName : ""}
            </span>
          </p>
          <p className="flex items-end gap-1.5">
            <span className="whitespace-nowrap">ที่อยู่</span>
            <span className="flex-1 border-b border-dotted border-black text-center font-semibold">
              {showCustomer ? customerAddress : ""}
            </span>
          </p>
          {/* ต้องตรงกับ p.halves ใน receiptHtml.js */}
          <p className="grid grid-cols-[60px_minmax(0,1.7fr)_74px_1fr] items-end gap-1.5 whitespace-nowrap">
            <span className="col-span-2 flex items-end gap-1.5">
              <span>เลขประจำตัวผู้เสียภาษีอากร</span>
              <span className="flex-1 border-b border-dotted border-black px-1 text-center font-semibold">
                {showCustomer ? customerTaxId : ""}
              </span>
            </span>
            <span>เบอร์โทรศัพท์</span>
            <span className="border-b border-dotted border-black text-center font-semibold">
              {showCustomer && customerPhone ? formatPhone(customerPhone) : ""}
            </span>
          </p>
          <p className="grid grid-cols-[60px_minmax(0,1.7fr)_74px_1fr] items-end gap-1.5 whitespace-nowrap">
            <span>ยี่ห้อ-รุ่นรถ</span>
            {/* ยี่ห้อ-รุ่นยาวเกินยอมตัดเป็น … ฝั่งขวา (ทะเบียน เบอร์รถ) ห้ามตัด ถ้าไม่พอจะเบียดฝั่งซ้ายแทน */}
            <span className="truncate border-b border-dotted border-black text-center font-semibold">
              {vehicleName}
            </span>
            <span>ทะเบียนรถ</span>
            <span className="flex items-end gap-1.5">
              <span className="flex-1 border-b border-dotted border-black text-center font-semibold">
                {plateText}
              </span>
              {fleetNo && (
                <>
                  <span>เบอร์รถ</span>
                  <span className="border-b border-dotted border-black px-0.5 text-center font-semibold">
                    {fleetNo}
                  </span>
                </>
              )}
            </span>
          </p>
        </div>

        <table className="mt-2 w-full table-fixed border-collapse">
          <thead>
            <tr className="bg-gray-200">
              {/* กว้างพอให้ "10 แกลลอน" อยู่บรรทัดเดียว (ตรงกับ th.qty ใน receiptHtml.js) */}
              <th className="w-19 border border-black p-[3px] font-semibold">
                จำนวน
              </th>
              <th className="border border-black p-[3px] font-semibold">
                รายการ
              </th>
              <th className="w-27 border border-black p-[3px] font-semibold whitespace-nowrap">
                ราคาต่อหน่วย
              </th>
              <th className="w-23 border border-black p-[3px] font-semibold">
                จำนวนเงิน
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map(
              ({
                item,
                quantity,
                sideLabel,
                note,
                noteRef,
                amount: noteAmount,
              }) => {
                if (note)
                  return (
                    <tr key="note">
                      <td className="h-5.5 border border-black" />
                      <td className="border border-black px-1 break-words">
                        {/* เลขใบส่งของยาวเกินบรรทัดให้ขึ้นบรรทัดใหม่ทั้งเลข ไม่ตัดกลางเลข */}
                        {note}{" "}
                        <span className="whitespace-nowrap">{noteRef}</span>
                      </td>
                      <td className="border border-black" />
                      <td className="border border-black px-1 text-right">
                        {formatAmount(noteAmount)}
                      </td>
                    </tr>
                  );
                const amount = Number(item.unitPrice) * quantity;
                return (
                  <tr key={item.id}>
                    <td className="h-5.5 border border-black px-[3px] text-center">
                      {quantityLabel(item, quantity)}
                    </td>
                    <td className="border border-black px-1 break-words">
                      {receiptRowName({ item, sideLabel }, showBrand)}
                    </td>
                    <td className="border border-black px-1 text-right">
                      {formatAmount(item.unitPrice)}
                    </td>
                    <td className="border border-black px-1 text-right">
                      {formatAmount(amount)}
                    </td>
                  </tr>
                );
              },
            )}
            {Array.from({ length: blankRows }).map((_, index) => (
              <tr key={`blank-${index}`}>
                <td className="h-5.5 border border-black" />
                <td className="border border-black" />
                <td className="border border-black" />
                <td className="border border-black" />
              </tr>
            ))}
            {isLastPage && (
              <>
                {summary.above.map(summaryRow)}
                <tr className="bg-gray-200">
                  <td colSpan={2} className="border border-black px-1 py-[5px]">
                    <span className="mr-1.5">จำนวนเงินรวมทั้งสิ้น</span>
                    <span className="font-semibold">
                      {bahtText(summary.sum.amount)}
                    </span>
                    {summary.sum.vatIncluded && ` ${VAT_INCLUDED_TEXT}`}
                  </td>
                  <td className="border border-black px-1 text-center whitespace-nowrap">
                    {summary.sum.label}
                  </td>
                  <td className="border border-black px-1 text-right text-[13pt] font-semibold">
                    {money(summary.sum.amount)}
                  </td>
                </tr>
                {summary.below.map(summaryRow)}
              </>
            )}
          </tbody>
        </table>

        {/* ใบส่งของ และใบเสร็จของบิลเครดิตที่จ่ายแล้ว (ต้องตรงกับ receiptHtml.js) */}
        {showsPaymentBoxes(repair) && (
          <>
            <div className="mt-2 flex items-center gap-5">
              {PAYMENT_BOXES.map((box) => (
                <span key={box.label} className="flex items-center gap-1.5">
                  <span className="flex h-[13px] w-[13px] items-center justify-center border border-black text-[10px] leading-none">
                    {/* ใบส่งของยังไม่ได้เก็บเงิน วิธีจ่ายว่าง จึงไม่มีช่องไหนถูกติ๊ก */}
                    {box.method && repair.paymentMethod === box.method
                      ? "✓"
                      : ""}
                  </span>
                  {box.label}
                </span>
              ))}
            </div>

            {paymentLineRows(repair).map((row) => (
              <div
                key={row[0].label}
                className="mt-1.5 grid grid-cols-2 items-end gap-2"
              >
                {row.map(({ label, value, suffix }) => (
                  <span key={label} className="flex min-w-0 items-end gap-1">
                    <span className="whitespace-nowrap">{label}</span>
                    <span className="min-w-0 flex-1 truncate border-b border-dotted border-black text-center font-semibold">
                      {value}
                    </span>
                    {suffix && (
                      <span className="whitespace-nowrap">{suffix}</span>
                    )}
                  </span>
                ))}
              </div>
            ))}
          </>
        )}

        <div className="mt-5.5 flex justify-between gap-4">
          <p className="flex flex-1 items-end gap-1">
            ลงชื่อ
            <span className="flex-1 border-b border-dotted border-black" />
            {signLabels[0]}
          </p>
          <p className="flex flex-1 items-end gap-1">
            ลงชื่อ
            <span className="flex-1 border-b border-dotted border-black" />
            {signLabels[1]}
          </p>
        </div>
      </div>

      {/* ขยายเต็มที่ว่างท้ายแผ่น (ดู .receipt-qr ใน index.css)
          แผ่นที่แน่นเกินถูกยกรายการท้ายไปแผ่นใหม่ตั้งแต่ตอนแบ่งแผ่น */}
      {showPaymentQr && (
        <div className="receipt-qr-area">
          <div className="receipt-qr">
            <img
              src="/promptpay-logo-bw.jpg"
              alt="พร้อมเพย์"
              className="receipt-qr-logo"
            />
            <img
              src="/payment-qr.svg"
              alt="QR รับเงิน"
              className="receipt-qr-code"
            />
            <p className="receipt-qr-name">{PAYMENT_QR_NAME}</p>
            <p className="receipt-qr-hint">สแกนเพื่อชำระเงิน</p>
          </div>
        </div>
      )}
    </>
  );
};

export default ReceiptPaper;
