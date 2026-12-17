import { Check, AlertTriangle } from "lucide-react";
import DialogTitleBar from "@/components/dialogs/DialogTitleBar";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import DescriptionNote from "@/components/ui/DescriptionNote";
import { formatCurrency, formatQuantity } from "@/utils/formats";
import { isTireCategoryName, USED_TIRE_CATEGORY } from "@/constants/categories";
import { isPartLikeItem } from "@/constants/services";
import { formatProductName } from "@/utils/tireSize";
import ItemImage from "@/components/ui/ItemImage";
import { SparePart } from "@/components/icons/Icons";

// quantity = จำนวนที่เบิกได้ในบิลนี้ (null = ไม่ต้องบอก เช่น บริการ)
const ItemPreviewDialog = ({
  item,
  quantity,
  canPick,
  onPick,
  onClose,
  listName = "รายการซ่อม",
}) => {
  const category = item?.category?.name;
  const isService = category === "บริการ";
  const readsAsService = isService && !isPartLikeItem(item || {});
  const fullName = item
    ? formatProductName({
        brand: item.brand,
        name: item.name,
        attributes: item.attributes,
        isTire: isTireCategoryName(category),
        isUsedTire: category === USED_TIRE_CATEGORY,
      })
    : "";
  const amount = `${formatQuantity(quantity)} ${item?.unit || ""}`.trim();
  const stockStatus =
    quantity > 0
      ? { color: "bg-status-completed", Icon: Check, label: `จำนวน ${amount}` }
      : { color: "bg-destructive", Icon: AlertTriangle, label: "สต็อกหมด" };

  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="flex max-h-[90svh] w-full flex-col p-0"
        showCloseButton={false}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogTitleBar
          title={<>รายละเอียด{readsAsService ? "บริการ" : "อะไหล่"}</>}
          description={fullName}
          onClose={onClose}
        />

        <div className="font-athiti flex flex-1 flex-col overflow-y-auto">
          <div className="flex-1 px-5 pb-4">
            <div className="mb-4">
              <h2 className="text-normal text-center text-[22px] leading-tight font-semibold break-words md:text-2xl">
                {fullName}
              </h2>
              <p className="text-primary mt-1 text-center text-[22px] font-semibold tabular-nums md:text-2xl">
                <span className="text-subtle-dark mr-2 text-lg font-medium md:text-xl">
                  {isService ? "ราคา" : "ราคาขาย"}
                </span>
                {formatCurrency(Number(item?.sellingPrice || 0))}
              </p>

              {quantity != null && (
                <div className="mt-4 flex justify-center">
                  <div
                    className={`text-surface ${stockStatus.color} flex h-[41px] w-fit items-center gap-2 rounded-[20px] px-6 text-base font-semibold md:text-lg`}
                  >
                    <stockStatus.Icon className="h-4 w-4" />
                    {stockStatus.label}
                  </div>
                </div>
              )}
            </div>

            {item?.secureUrl && (
              <div className="mb-4 flex justify-center">
                <div className="border-input flex aspect-square w-full max-w-70 items-center justify-center overflow-hidden rounded-[20px] border-2">
                  <ItemImage
                    src={item.secureUrl}
                    alt={item.name}
                    className="h-full w-full object-contain"
                    fallback={
                      <SparePart className="text-subtle-light h-20 w-20" />
                    }
                  />
                </div>
              </div>
            )}

            {item?.description && <DescriptionNote text={item.description} />}

            {/* มีหัวข้อของตัวเอง ไม่งั้นกล่องนี้ดูเหมือนอยู่ใต้หัวข้อรายละเอียด */}
            <p className="font-athiti text-normal mt-4 mb-2 text-[22px] font-semibold md:text-2xl">
              {isService ? "ข้อมูลบริการ" : "ข้อมูลอะไหล่"}
            </p>
            <div className="space-y-2 rounded-lg bg-gray-50 p-4">
              {!isService && item?.partNumber && (
                <div className="flex justify-between">
                  <p className="text-subtle-dark text-lg font-medium md:text-xl">
                    รหัสอะไหล่:
                  </p>
                  <p className="text-normal text-lg font-semibold md:text-xl">
                    {item.partNumber}
                  </p>
                </div>
              )}
              <div className="flex justify-between">
                <p className="text-subtle-dark text-lg font-medium md:text-xl">
                  {isService ? "ราคา:" : "ราคาขาย:"}
                </p>
                <p className="text-primary text-lg font-semibold md:text-xl">
                  {formatCurrency(Number(item?.sellingPrice || 0))}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex-shrink-0 px-5 pb-4">
          <button
            onClick={onPick}
            disabled={!canPick}
            className="font-athiti text-surface bg-gradient-primary flex h-11 w-full cursor-pointer items-center justify-center rounded-[20px] text-lg font-semibold disabled:cursor-not-allowed disabled:opacity-40 md:text-xl"
          >
            {`เพิ่มลง${listName}`}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ItemPreviewDialog;
