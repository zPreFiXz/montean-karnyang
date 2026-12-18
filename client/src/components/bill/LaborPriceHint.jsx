import { Fragment, useEffect, useState } from "react";
import { getLaborSuggestions } from "@/api/repair";
import { formatCurrency, formatDateShort } from "@/utils/formats";

// ค่าแรงจากบิลเก่าที่เปลี่ยนอะไหล่ช่วงล่างคล้ายกัน กดบิลไหนก็ใส่ราคานั้นในช่อง
// ไม่มีอะไหล่ช่วงล่างหรือไม่เคยมีบิลคล้ายกัน ไม่แสดงอะไรเลย
const LaborPriceHint = ({
  items,
  brand,
  model,
  excludeId,
  onPick,
  typedPrice,
}) => {
  const lines = (items || [])
    .filter((item) => item?.category?.name)
    .map((item) => ({
      name: item.name,
      categoryName: item.category.name,
      quantity: Number(item.quantity) || 1,
    }));
  const requestKey = JSON.stringify({ lines, brand, model, excludeId });
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const { lines, brand, model, excludeId } = JSON.parse(requestKey);
    getLaborSuggestions({ brand, model, items: lines, excludeId })
      .then((res) => !cancelled && setResult(res.data))
      // คำแนะนำโหลดไม่ได้ ยังกรอกค่าแรงเองได้ตามปกติ
      .catch(() => !cancelled && setResult(null));
    return () => {
      cancelled = true;
    };
  }, [requestKey]);

  if (!result?.bills?.length) return null;

  const range =
    result.min === result.max
      ? formatCurrency(result.min)
      : `${result.min.toLocaleString()} - ${formatCurrency(result.max)}`;

  const source = `${result.sameModel ? "รถรุ่นนี้" : "รถรุ่นอื่น"}ที่เปลี่ยน${
    result.exact ? "อะไหล่ชุดเดียวกัน" : "อะไหล่ใกล้เคียงกัน"
  }`;

  return (
    <div className="border-t border-gray-200 pt-4">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-subtle-dark text-lg font-medium md:text-xl">
          ค่าแรงที่เคยคิด
        </p>
        <p className="text-primary text-lg font-semibold whitespace-nowrap tabular-nums md:text-xl">
          {range}
        </p>
      </div>
      {/* รุ่นอื่นยากง่ายไม่เท่ากัน ใช้สีจางให้รู้ว่าดูประกอบเท่านั้น */}
      <p
        className={`text-base md:text-lg ${
          result.sameModel ? "text-primary" : "text-subtle-light"
        }`}
      >
        {source}
      </p>
      <div className="mt-3 space-y-2">
        {result.bills.map((bill) => {
          const isPicked = Number(typedPrice) === bill.labor;
          return (
            <button
              key={bill.repairId}
              type="button"
              onClick={() => onPick(bill.labor)}
              aria-pressed={isPicked}
              aria-label={`ใช้ค่าแรง ${formatCurrency(bill.labor)}`}
              className={`flex min-h-[45px] w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                isPicked
                  ? "border-primary bg-primary/5"
                  : "bg-surface border-gray-200"
              }`}
            >
              <div className="min-w-0 flex-1">
                {/* รถรุ่นนี้ทุกใบรุ่นเดียวกัน ไม่ต้องบอกรุ่นซ้ำ */}
                <p className="text-normal flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-semibold md:text-lg">
                  {!result.sameModel && (
                    <span>
                      {[bill.brand, bill.model].filter(Boolean).join(" ") ||
                        "ไม่ระบุรุ่นรถ"}
                    </span>
                  )}
                  <span className="bg-primary/10 text-primary rounded-full px-2 text-sm font-semibold whitespace-nowrap">
                    {formatDateShort(bill.date)}
                  </span>
                </p>
                {/* ขึ้นบรรทัดใหม่ทั้งชื่อก่อน ชื่อที่ยาวเกินบรรทัดเดียวค่อยตัดในชื่อ (nowrap จะทะลุการ์ด) */}
                <p className="text-subtle-light text-sm leading-snug md:text-base">
                  {Object.entries(bill.types).map(([type, quantity], index) => (
                    <Fragment key={type}>
                      {index > 0 && ", "}
                      <span className="inline-block max-w-full">
                        {`${type} ×${Number(quantity)}`}
                      </span>
                    </Fragment>
                  ))}
                </p>
              </div>
              <p className="text-primary shrink-0 text-lg font-semibold tabular-nums md:text-xl">
                {formatCurrency(bill.labor)}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default LaborPriceHint;
