import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { ReceiptText, Settings, ShoppingCart } from "lucide-react";
import ReportPeriodHeader from "@/components/reports/ReportPeriodHeader";
import SalesTaxSection from "@/components/reports/SalesTaxSection";
import PurchaseTaxSection from "@/components/reports/PurchaseTaxSection";
import PageSpinner from "@/components/ui/PageSpinner";
import VatSettingDialog from "@/components/dialogs/VatSettingDialog";
import { getSalesTaxReport } from "@/api/vat";
import { getPurchaseTaxReport } from "@/api/purchaseTax";
import { toastError } from "@/utils/handleError";
import { monthKey } from "@/utils/formats";
import { formatMoneyFixed } from "@/utils/receipt";
import { satangSum } from "@/utils/vat";

const TABS = [
  { id: "sales", label: "ภาษีขาย" },
  { id: "purchase", label: "ภาษีซื้อ" },
];

const VatReport = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") === "purchase" ? "purchase" : "sales";
  const [currentDate, setCurrentDate] = useState(() =>
    location.state?.currentDate
      ? new Date(location.state.currentDate)
      : new Date(),
  );
  const [salesReport, setSalesReport] = useState(null);
  const [purchaseReport, setPurchaseReport] = useState(null);
  const [isSettingOpen, setIsSettingOpen] = useState(false);
  const month = monthKey(currentDate);

  useEffect(() => {
    let ignore = false;
    getSalesTaxReport(month)
      .then((res) => {
        if (!ignore) setSalesReport(res.data);
      })
      .catch((error) => {
        if (!ignore) toastError(error);
      });
    return () => {
      ignore = true;
    };
  }, [month]);

  const loadPurchase = useCallback(
    async (ignore = () => false) => {
      try {
        const res = await getPurchaseTaxReport(month);
        if (!ignore()) setPurchaseReport(res.data);
      } catch (error) {
        if (!ignore()) toastError(error);
      }
    },
    [month],
  );

  useEffect(() => {
    let ignored = false;
    loadPurchase(() => ignored);
    return () => {
      ignored = true;
    };
  }, [loadPurchase]);

  const setting = salesReport?.setting;
  const activeSales = (salesReport?.invoices || []).filter(
    (invoice) => !invoice.cancelledAt,
  );
  const purchases = purchaseReport?.invoices || [];
  const salesBase = satangSum(activeSales, "baseAmount");
  const salesVat = satangSum(activeSales, "vatAmount");
  const purchaseBase = satangSum(purchases, "baseAmount");
  const purchaseVat = satangSum(purchases, "vatAmount");
  const netVat = Math.round((salesVat - purchaseVat) * 100) / 100;
  const netLabel = netVat >= 0 ? "ภาษีที่ต้องชำระ" : "ภาษีที่ชำระเกิน";

  // เปิดหน้านี้ตรงๆ ไม่มีหน้าก่อนให้ถอย จึงไปหน้าหลักแทน
  const handleBack = () => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate("/dashboard");
  };

  // แทนที่ประวัติ กดย้อนกลับครั้งเดียวก็ออกจากหน้า
  const changeTab = (next) =>
    setSearchParams(next === "sales" ? {} : { tab: next }, { replace: true });

  return (
    <div className="desktop-page">
      <ReportPeriodHeader
        title="ภาษีมูลค่าเพิ่ม"
        basePath="/admin/reports/vat"
        periodType="monthly"
        currentDate={currentDate}
        onDateChange={setCurrentDate}
        onBack={handleBack}
        showPeriodTabs={false}
        action={
          <button
            type="button"
            onClick={() => setIsSettingOpen(true)}
            aria-label="ตั้งค่าภาษีมูลค่าเพิ่ม"
            className="bg-surface/20 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full"
          >
            <Settings className="text-surface h-5 w-5" />
          </button>
        }
      >
        <p className="text-surface text-lg font-medium md:text-xl">
          {netLabel}
        </p>
        <p className="text-surface text-[28px] font-semibold whitespace-nowrap min-[400px]:text-[32px] md:text-[34px]">
          {formatMoneyFixed(Math.abs(netVat))} บาท
        </p>
      </ReportPeriodHeader>

      <div className="bg-surface -mt-4 flex min-h-[calc(100svh-205px)] w-full flex-col rounded-tl-2xl rounded-tr-2xl px-5 pb-28 xl:pb-4">
        {!salesReport || !purchaseReport ? (
          <PageSpinner />
        ) : (
          <>
            {setting && !setting.startDate && (
              <div className="mt-4 flex flex-col gap-3 rounded-lg bg-gray-50 p-4">
                <p className="text-subtle-dark text-lg md:text-xl">
                  ยังไม่ได้ตั้งวันที่จดทะเบียนภาษีมูลค่าเพิ่ม
                  ใบเสร็จทุกใบยังเป็นใบเสร็จรับเงินแบบเดิม
                </p>
                <button
                  type="button"
                  onClick={() => setIsSettingOpen(true)}
                  className="bg-gradient-primary shadow-primary text-surface h-[41px] cursor-pointer rounded-[20px] text-lg font-semibold md:text-xl"
                >
                  ตั้งค่าภาษีมูลค่าเพิ่ม
                </button>
              </div>
            )}

            {/* ตัวเลขชุดเดียวกับที่กรอกใน ภ.พ.30 แยกฝั่งขายกับฝั่งซื้อ */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              {[
                {
                  title: "ภาษีขาย",
                  icon: ReceiptText,
                  vat: salesVat,
                  baseLabel: "ยอดขาย",
                  base: salesBase,
                },
                {
                  title: "ภาษีซื้อ",
                  icon: ShoppingCart,
                  vat: purchaseVat,
                  baseLabel: "ยอดซื้อ",
                  base: purchaseBase,
                },
              ].map(({ title, icon: Icon, vat, baseLabel, base }) => (
                <div
                  key={title}
                  className="flex min-w-0 flex-col rounded-lg bg-gray-50 p-3 md:p-4"
                >
                  <div className="flex items-center gap-2">
                    <div className="bg-primary flex h-8 w-8 shrink-0 items-center justify-center rounded-full">
                      <Icon className="text-surface h-4.5 w-4.5" />
                    </div>
                    <p className="text-normal text-lg font-semibold md:text-xl">
                      {title}
                    </p>
                  </div>
                  <p className="text-primary mt-2 text-[22px] font-semibold md:text-2xl">
                    <span className="whitespace-nowrap">
                      {formatMoneyFixed(vat)}
                    </span>{" "}
                    <span className="text-lg md:text-xl">บาท</span>
                  </p>
                  <div className="mt-2 border-t border-gray-200 pt-2">
                    <p className="text-subtle-dark text-base md:text-lg">
                      {baseLabel}
                    </p>
                    <p className="text-normal text-base font-semibold md:text-lg">
                      <span className="whitespace-nowrap">
                        {formatMoneyFixed(base)}
                      </span>{" "}
                      บาท
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div
              role="tablist"
              className="relative mt-4 flex w-full rounded-lg bg-gray-100 p-1"
            >
              <div
                aria-hidden="true"
                className="bg-gradient-primary absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/2)] rounded-lg shadow-lg duration-300 ease-out"
                style={{
                  transform: `translateX(${tab === "purchase" ? 100 : 0}%)`,
                }}
              />
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => changeTab(item.id)}
                  className={`relative z-10 flex h-10 flex-1 cursor-pointer items-center justify-center rounded-lg text-lg font-semibold duration-300 ease-out md:text-xl ${
                    tab === item.id ? "text-white" : "text-subtle-dark"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === "sales" ? (
              <SalesTaxSection report={salesReport} month={month} />
            ) : (
              <PurchaseTaxSection
                report={purchaseReport}
                month={month}
                vatRate={setting?.rate ?? 7}
                onSaved={() => loadPurchase()}
              />
            )}
          </>
        )}
      </div>

      <VatSettingDialog
        isOpen={isSettingOpen}
        onClose={() => setIsSettingOpen(false)}
        setting={setting}
        onSaved={(next) =>
          setSalesReport((prev) => (prev ? { ...prev, setting: next } : prev))
        }
      />
    </div>
  );
};

export default VatReport;
