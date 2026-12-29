import { formatMoneyFixed } from "@/utils/receipt";

// การ์ดใบกำกับภาษีแบบเดียวกับการ์ดในหน้ารายงานอื่น มียอดทางขวาจึงไม่มีลูกศร
const TaxInvoiceCard = ({
  icon: Icon,
  iconClass = "bg-primary",
  title,
  badge = null,
  subtitle,
  amount,
  vatAmount,
  isStruck = false,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="bg-surface shadow-primary flex min-h-20 w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-left"
  >
    <div
      className={`flex h-[45px] w-[45px] shrink-0 items-center justify-center rounded-full ${iconClass}`}
    >
      <Icon className="text-surface h-6 w-6" />
    </div>
    <div className="flex min-w-0 flex-1 flex-col">
      <p className="text-normal truncate text-base font-semibold md:text-lg">
        {title}
      </p>
      {/* ป้ายอยู่บรรทัดรอง เลขใบบรรทัดแรกจะได้ไม่ถูกตัด */}
      <div className="flex min-w-0 items-center gap-1.5">
        {badge}
        <p className="text-subtle-dark truncate text-base font-medium md:text-lg">
          {subtitle}
        </p>
      </div>
    </div>
    <div
      className={`shrink-0 text-right ${isStruck ? "text-subtle-light line-through" : ""}`}
    >
      <p
        className={`text-[22px] font-semibold text-nowrap md:text-2xl ${isStruck ? "" : "text-primary"}`}
      >
        {formatMoneyFixed(amount)}{" "}
        <span className="text-lg md:text-xl">บาท</span>
      </p>
      {vatAmount !== undefined && (
        <p
          className={`text-base font-medium text-nowrap md:text-lg ${isStruck ? "" : "text-subtle-dark"}`}
        >
          VAT {formatMoneyFixed(vatAmount)} บาท
        </p>
      )}
    </div>
  </button>
);

export default TaxInvoiceCard;
