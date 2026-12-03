import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import DialogTitleBar from "@/components/dialogs/DialogTitleBar";
import DialogItemTag from "@/components/dialogs/DialogItemTag";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import FormInput from "@/components/forms/FormInput";
import TireLotInput from "@/components/forms/TireLotInput";
import FormButton from "@/components/forms/FormButton";
import { updatePartStock } from "@/api/part";
import { updateStockSchema } from "@/utils/schemas";
import { OIL_CATEGORY, tracksTireLots } from "@/constants/categories";
import { formatProductName } from "@/utils/tireSize";
import { formatQuantity } from "@/utils/formats";
import { quantityInputProps } from "@/utils/numberInput";
import { isTireCategoryName, USED_TIRE_CATEGORY } from "@/constants/categories";
import { toastError } from "@/utils/handleError";
import { withMinDuration } from "@/utils/withMinDuration";

// เติมสต็อกจากหน้าต่างเลือกอะไหล่ตอนลงบิล (อะไหล่หมดสต็อก กดรูปบนการ์ด)
// หน้าตาแบบหน้าต่างแก้ไขอื่น (DepositDialog): ป้ายชื่อ กล่องเทา ปุ่มยกเลิกกับปุ่มหลักด้านล่าง
// ส่งข้อมูลแบบเดียวกับฟอร์มเพิ่มสต็อกในหน้าต่างรายละเอียดอะไหล่ (RepairItemDetailDialog)
const StockAddDialog = ({ item, onClose, onAdded }) => {
  const [isSaving, setIsSaving] = useState(false);
  const category = item?.category?.name;
  const tracksLots = tracksTireLots(category);
  const allowDecimal = category === OIL_CATEGORY;
  const {
    register,
    handleSubmit,
    reset,
    control,
    watch,
    formState: { errors },
  } = useForm({ resolver: zodResolver(updateStockSchema), mode: "onChange" });

  useEffect(() => {
    if (!item) return;
    reset(
      tracksLots
        ? { tireLots: [{ dotCode: "", quantity: "" }] }
        : { quantity: "" },
    );
  }, [item, tracksLots, reset]);

  const onSubmit = async (data) => {
    const lots = tracksLots
      ? (data.tireLots || []).map((lot) => ({
          dotCode: String(lot.dotCode || "").trim(),
          quantity: Number(lot.quantity) || 0,
        }))
      : undefined;
    setIsSaving(true);
    try {
      await withMinDuration(() =>
        updatePartStock(item.id, {
          quantity: tracksLots ? undefined : Number(data.quantity),
          lots,
        }),
      );
      toast.success("เพิ่มสต็อกเรียบร้อยแล้ว");
      onAdded?.();
      onClose();
    } catch (error) {
      toastError(error);
    } finally {
      setIsSaving(false);
    }
  };

  const name = item
    ? formatProductName({
        brand: item.brand,
        name: item.name,
        attributes: item.attributes,
        isTire: isTireCategoryName(category),
        isUsedTire: category === USED_TIRE_CATEGORY,
      })
    : "";

  return (
    <Dialog
      open={!!item}
      onOpenChange={(open) => !open && !isSaving && onClose()}
    >
      <DialogContent
        className="flex max-h-[90svh] w-full flex-col p-0"
        showCloseButton={false}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogTitleBar
          title="เพิ่มสต็อก"
          description={`เพิ่มสต็อกของ ${name}`}
          onClose={onClose}
        />

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="font-athiti flex min-h-0 flex-1 flex-col"
        >
          <div className="flex flex-1 flex-col overflow-y-auto px-5">
            <DialogItemTag
              title={name}
              detail={item?.partNumber}
              className="mb-4"
            />

            <div className="space-y-4 rounded-lg bg-gray-50 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-subtle-dark text-lg font-medium md:text-xl">
                  สต็อกตอนนี้:
                </p>
                <p className="text-destructive text-lg font-semibold md:text-xl">
                  {`${formatQuantity(Number(item?.stockQuantity) || 0)} ${item?.unit || ""}`.trim()}
                </p>
              </div>
              {tracksLots ? (
                <TireLotInput
                  control={control}
                  register={register}
                  watch={watch}
                  errors={errors}
                  unit={item?.unit}
                  heading="สัปดาห์/ปีผลิต"
                  headingClass="text-lg md:text-xl"
                  className=""
                />
              ) : (
                <FormInput
                  register={register}
                  name="quantity"
                  label={`จำนวนที่เพิ่ม (${item?.unit || ""})`}
                  placeholder={allowDecimal ? "เช่น 3.5" : "เช่น 2"}
                  textSize="text-lg md:text-xl"
                  color="subtle-dark"
                  errors={errors}
                  onWheel={(e) => e.target.blur()}
                  {...quantityInputProps(allowDecimal)}
                  customClass="px-0"
                />
              )}
            </div>
          </div>

          <div className="flex-shrink-0 px-5 py-4">
            <div className="flex gap-4">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="font-athiti bg-surface text-subtle-dark border-subtle-light flex h-[41px] flex-1 cursor-pointer items-center justify-center rounded-[20px] border text-lg font-semibold disabled:cursor-not-allowed disabled:opacity-70 md:text-xl"
              >
                ยกเลิก
              </button>
              <FormButton
                type="submit"
                label="เพิ่มสต็อก"
                isLoading={isSaving}
                className="font-athiti bg-gradient-primary mr-0 ml-0 flex-1"
              />
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default StockAddDialog;
