import { useEffect, useState } from "react";
import { Droplet } from "lucide-react";
import { getOilUsage } from "@/api/inventory";
import { formatQuantity } from "@/utils/formats";

// ผลต่อรุ่นรถ เปิดหมวดน้ำมันซ้ำไม่ต้องขอใหม่ (บิลใหม่ไม่กี่ใบไม่ทำให้ช่วงเปลี่ยนมาก)
const usageCache = new Map();

// ตอนเลือกน้ำมันลงบิล บอกว่ารถรุ่นนี้เคยใช้น้ำมันเครื่องกี่ลิตร คิดจากบิลเก่า (ไม่นับบิลที่เติมแค่ 1 ลิตร)
const OilUsageHint = ({ brand, model }) => {
  const key = brand && model ? `${brand}|${model}` : null;
  const [usage, setUsage] = useState(() => (key ? usageCache.get(key) : null));

  useEffect(() => {
    if (!key) {
      setUsage(null);
      return;
    }
    if (usageCache.has(key)) {
      setUsage(usageCache.get(key));
      return;
    }
    let cancelled = false;
    getOilUsage(brand, model)
      .then((res) => {
        usageCache.set(key, res.data);
        if (!cancelled) setUsage(res.data);
      })
      .catch(() => {
        // เป็นแค่คำแนะนำ โหลดไม่ได้ก็ไม่ต้องขึ้น
      });
    return () => {
      cancelled = true;
    };
  }, [key, brand, model]);

  if (!usage?.billCount) return null;

  const range =
    usage.min === usage.max
      ? formatQuantity(usage.min)
      : `${formatQuantity(usage.min)}-${formatQuantity(usage.max)}`;

  return (
    <div className="bg-primary/10 mt-4 flex items-start gap-2 rounded-lg px-4 py-3">
      <Droplet className="text-primary mt-0.5 h-4 w-4 shrink-0 md:h-5 md:w-5" />
      <p className="text-primary text-base leading-tight font-medium md:text-lg">
        {/* ชื่อรุ่นยาวให้ตัดบรรทัดหลังชื่อรุ่น ไม่ใช่กลางคำ "น้ำมันเครื่อง" */}
        {`${brand} ${model} `}
        <span className="whitespace-nowrap">
          ใช้น้ำมันเครื่อง <span className="font-semibold">{range} ลิตร</span>
        </span>
      </p>
    </div>
  );
};

export default OilUsageHint;
