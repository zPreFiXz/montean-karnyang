import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import DialogTitleBar from "@/components/dialogs/DialogTitleBar";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import FormInput from "@/components/forms/FormInput";
import DateField from "@/components/forms/DateField";
import CancelButton from "@/components/forms/CancelButton";
import ToggleSwitch from "@/components/ui/ToggleSwitch";
import { updateVatSetting } from "@/api/vat";
import { vatSettingSchema } from "@/utils/schemas";
import { toastError } from "@/utils/handleError";
import { withMinDuration } from "@/utils/withMinDuration";

// setting = { startDate: "2027-01-01" | null, rate: 7 }
const VatSettingDialog = ({ isOpen, onClose, setting, onSaved }) => {
  const [isSaving, setIsSaving] = useState(false);
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(vatSettingSchema),
    defaultValues: { startDate: "", rate: "7", abbreviatedEnabled: false },
  });

  useEffect(() => {
    if (!isOpen) return;
    reset({
      startDate: setting?.startDate || "",
      rate: String(setting?.rate ?? 7),
      abbreviatedEnabled: !!setting?.abbreviatedEnabled,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const onSubmit = async ({ startDate, rate, abbreviatedEnabled }) => {
    setIsSaving(true);
    try {
      const res = await withMinDuration(() =>
        updateVatSetting({
          startDate: startDate || null,
          rate: Number(rate),
          abbreviatedEnabled,
        }),
      );
      toast.success(res.data.message);
      onSaved(res.data.setting);
      onClose();
    } catch (error) {
      toastError(error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        className="flex max-h-[90svh] w-full flex-col p-0"
        showCloseButton={false}
      >
        <DialogTitleBar
          title="ตั้งค่าภาษีมูลค่าเพิ่ม"
          description="วันที่จดทะเบียนและอัตราภาษีมูลค่าเพิ่ม"
          onClose={onClose}
        />

        <div className="font-athiti flex flex-1 flex-col overflow-y-auto px-5">
          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="space-y-4 rounded-lg bg-gray-50 p-4">
              <DateField
                label="วันที่จดทะเบียน"
                stacked
                name="startDate"
                value={watch("startDate")}
                onChange={(value) =>
                  setValue("startDate", value, { shouldValidate: true })
                }
                error={errors.startDate?.message}
              />
              <FormInput
                register={register}
                name="rate"
                label="อัตราภาษี (%)"
                type="text"
                placeholder="เช่น 7"
                textSize="text-lg md:text-xl"
                color="subtle-dark"
                customClass="px-0 pt-0"
                inputMode="decimal"
                errors={errors}
                onInput={(e) => {
                  e.target.value = e.target.value.replace(/[^0-9.]/g, "");
                }}
              />
              <ToggleSwitch
                checked={watch("abbreviatedEnabled")}
                onChange={() =>
                  setValue("abbreviatedEnabled", !watch("abbreviatedEnabled"))
                }
                label="ออกใบกำกับภาษีอย่างย่อ"
              />
            </div>
          </form>
        </div>

        <div className="flex-shrink-0 px-5 py-4">
          <div className="flex gap-4">
            <CancelButton onClick={onClose} disabled={isSaving} />
            <button
              type="submit"
              onClick={handleSubmit(onSubmit)}
              disabled={isSaving}
              className="font-athiti text-surface bg-gradient-primary flex h-[41px] flex-1 cursor-pointer items-center justify-center rounded-[20px] text-lg font-semibold disabled:cursor-not-allowed disabled:opacity-70 md:text-xl"
            >
              {isSaving && (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              )}
              บันทึก
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default VatSettingDialog;
