import {
  Wrench,
  AlertTriangle,
  TicketPercent,
  ChevronRight,
} from "lucide-react";
import {
  formatCurrency,
  formatPriceRange,
  formatQuantity,
} from "@/utils/formats";
import { tracksStock } from "@/utils/inventoryItem";
import { isPartLikeItem, isDiscountItem } from "@/constants/services";
import { SparePart } from "@/components/icons/Icons";
import { isTireCategoryName, USED_TIRE_CATEGORY } from "@/constants/categories";
import { formatProductName } from "@/utils/tireSize";
import ItemImage from "@/components/ui/ItemImage";

const InventoryCard = ({
  brand,
  name,
  unit,
  sellingPrice,
  quantity,
  minStockLevel,
  // ไม่นับสต็อก ไม่มีหมดหรือใกล้หมด
  unlimitedStock = false,
  attributes,
  secureUrl,
  category,
  // ช่วงราคาที่เคยขายจริง มีเฉพาะยางเปอร์เซ็นต์ (สภาพไม่เท่ากัน ราคาตั้งใช้กับทุกเส้นไม่ได้)
  soldPriceRange,
  oilSource,
  // หน้าที่ยึดสต็อกจริง (เช่นไดอะล็อกเลือกอะไหล่) เตือนหมดเมื่อเหลือ 0 แม้ไม่ได้ตั้งขั้นต่ำ
  alwaysWarnEmpty = false,
  // มีเมื่อการ์ดอยู่ในหน้าต่างเลือกรายการ กดรูปเพื่อดูรายละเอียดแทนการเลือกลงบิล
  onImageClick,
  // หน้ารายการที่ต้องตรวจสอบ เทียบขั้นต่ำกับจำนวนในบรรทัดเดียวกัน
  showMinStock = false,
  // การ์ดหลักของบริการหลายแบบ { count, range } บรรทัดรองบอกจำนวนแบบกับช่วงราคา
  // ไม่มีราคาเดียวจึงมีลูกศรแทน (กฎเดียวกับ CarCard) ช่วงราคายาว ถ้าอยู่ฝั่งขวาชื่อจะถูกตัดกลางคำ
  variants = null,
  // ไม่มีราคาให้โชว์ (ค่าแรงกรอกราคาเอง) ใส่ลูกศรแทนตามกฎการ์ด
  chevron = false,
  // หน้าต่างกลุ่มบริการไม่มีรูป ชื่อยาวได้เต็มการ์ด
  hideImage = false,
  // บรรทัดรองแทนจำนวนสต็อก (หน้ารายการที่ต้องตรวจสอบ บอกรุ่นรถที่เคยใช้)
  subtitle = null,
  // แทนที่ราคา/ลูกศรทางขวา (โหมดเรียงลำดับใส่ปุ่มขึ้นลง)
  action = null,
}) => {
  const isTire = isTireCategoryName(category);
  // ชุดน้ำมันไม่มีขั้นต่ำของตัวเอง แต่เหลือ 0 ชุดก็ต้องเตือน
  const warnEmpty = alwaysWarnEmpty || !!oilSource;
  const isService = category === "บริการ";
  // เทียบขั้นต่ำด้วย ตัดหน่วยออก ไม่งั้นบรรทัดยาวเกินการ์ดบนมือถือ
  const stockText = (withUnit) =>
    showMinStock
      ? `จำนวน: ${formatQuantity(quantity)} | ขั้นต่ำ: ${formatQuantity(minStockLevel || 0)}`
      : `จำนวน: ${formatQuantity(quantity)} ${withUnit || ""}`.trim();

  const renderProductInfo = () => {
    return (
      <p className="text-normal line-clamp-2 overflow-hidden text-base font-semibold break-words md:text-lg">
        {formatProductName({
          brand,
          name,
          attributes,
          isTire,
          isUsedTire: category === USED_TIRE_CATEGORY,
        })}
      </p>
    );
  };

  return (
    // ระยะห่างระหว่างการ์ดอยู่บนตัวที่รับคลิก ไม่ใช่ที่นี่ ไม่งั้นช่องว่างจะกดได้ด้วย
    <div className="flex items-center gap-4">
      <div
        // ไม่มีรูปไม่ต้องสูงเท่าช่องรูป สูงตามชื่อ ชื่อสองบรรทัดก็ยังไม่ล้น
        className={`shadow-primary bg-surface flex w-full items-center justify-between gap-2 rounded-lg ${
          hideImage
            ? "min-h-15 px-4 py-3"
            : subtitle
              ? "min-h-20 px-2 py-2"
              : "h-20 px-2"
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {!hideImage && (
            <div
              {...(onImageClick && {
                role: "button",
                tabIndex: 0,
                "aria-label": `ดูรายละเอียด ${name}`,
                onClick: (e) => {
                  e.stopPropagation();
                  onImageClick();
                },
                onKeyDown: (e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  e.stopPropagation();
                  onImageClick();
                },
              })}
              className={`shadow-primary bg-surface flex shrink-0 items-center justify-center rounded-lg border border-gray-200 ${
                onImageClick ? "cursor-zoom-in" : ""
              }`}
            >
              <ItemImage
                thumbnail
                src={secureUrl}
                alt={name}
                className="h-15 w-15 rounded-lg object-cover"
                fallback={
                  <div className="text-subtle-light flex h-15 w-15 items-center justify-center">
                    {isDiscountItem({ name }) ? (
                      <TicketPercent className="h-9 w-9" />
                    ) : isService && !isPartLikeItem({ name }) ? (
                      <Wrench className="h-9 w-9" />
                    ) : (
                      <SparePart className="h-10 w-10" />
                    )}
                  </div>
                }
              />
            </div>
          )}

          <div className="flex min-w-0 flex-col">
            {renderProductInfo()}

            {subtitle ? (
              <p className="text-subtle-dark line-clamp-2 text-base font-semibold break-words md:text-lg">
                {subtitle}
              </p>
            ) : !isService && unlimitedStock ? (
              <p className="text-subtle-dark text-base font-semibold md:text-lg">
                จำนวน: ไม่นับสต็อก
              </p>
            ) : (
              !isService &&
              (!warnEmpty && !tracksStock(minStockLevel) ? (
                <p className="text-subtle-dark text-base font-semibold md:text-lg">
                  {stockText(unit)}
                </p>
              ) : Number(quantity) === 0 ? (
                <div className="text-destructive flex items-center gap-1 text-base font-semibold md:text-lg">
                  <AlertTriangle className="text-destructive h-5 w-5" />
                  <p>สต็อกหมด</p>
                </div>
              ) : minStockLevel !== undefined &&
                minStockLevel !== null &&
                Number(quantity) < Number(minStockLevel) ? (
                <div className="text-status-progress flex items-center gap-1 text-base font-semibold md:text-lg">
                  <AlertTriangle className="h-5 w-5" />
                  <p className="line-clamp-1">{stockText(unit)}</p>
                </div>
              ) : (
                <p className="text-subtle-dark text-base font-semibold md:text-lg">
                  {stockText(unit)}
                </p>
              ))
            )}
            {variants && (
              <p className="text-subtle-dark text-base font-semibold md:text-lg">
                {[`${variants.count} รายการ`, formatPriceRange(variants.range)]
                  .filter(Boolean)
                  .join(" | ")}
              </p>
            )}
            {soldPriceRange && (
              <p className="text-subtle-dark truncate text-base font-semibold md:text-lg">
                {`เคยขาย ${formatPriceRange(soldPriceRange)}`}
              </p>
            )}
          </div>
        </div>

        {action ? (
          action
        ) : variants || chevron ? (
          // วงกลมเทาแบบลูกศรใน CarCard
          <div className="text-subtle-light flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100">
            <ChevronRight />
          </div>
        ) : (
          <p className="text-primary shrink-0 text-[22px] font-semibold text-nowrap md:text-2xl">
            {formatCurrency(Number(sellingPrice))}
          </p>
        )}
      </div>
    </div>
  );
};
export default InventoryCard;
