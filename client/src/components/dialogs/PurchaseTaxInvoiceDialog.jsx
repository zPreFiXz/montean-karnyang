import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Trash } from "lucide-react";
import { toast } from "sonner";
import DialogTitleBar from "@/components/dialogs/DialogTitleBar";
import ConfirmDialog from "@/components/dialogs/ConfirmDialog";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import FormInput from "@/components/forms/FormInput";
import DateField from "@/components/forms/DateField";
import CancelButton from "@/components/forms/CancelButton";
import ComboBox from "@/components/ui/ComboBox";
import PillButton from "@/components/ui/PillButton";
import {
  createPurchaseTaxInvoice,
  deletePurchaseTaxInvoice,
  updatePurchaseTaxInvoice,
} from "@/api/purchaseTax";
import { purchaseTaxInvoiceSchema } from "@/utils/schemas";
import { formatMoneyFixed } from "@/utils/receipt";
import { HEAD_OFFICE } from "@/utils/vat";
import { toLocalDateKey } from "@/utils/formats";
import { toastError } from "@/utils/handleError";
import { withMinDuration } from "@/utils/withMinDuration";

const moneyInput = (e) => {
  // ตัวเลขกับจุดทศนิยมจุดเดียว สตางค์ไม่เกินสองหลัก
  const [whole, ...rest] = e.target.value.replace(/[^0-9.]/g, "").split(".");
  e.target.value = rest.length
    ? `${whole}.${rest.join("").slice(0, 2)}`
    : whole;
};

const toSatang = (value) => Math.round(Number(value || 0) * 100);

// invoice = null คือเพิ่มใหม่ในเดือนภาษี taxMonth
// sellers = ผู้ขายที่เคยบันทึก เลือกแล้วเติมเลขผู้เสียภาษีกับสาขาให้
const PurchaseTaxInvoiceDialog = ({
  isOpen,
  onClose,
  invoice,
  taxMonth,
  sellers = [],
  vatRate = 7,
  onSaved,
}) => {
  const isEditing = !!invoice;
  const title = isEditing ? "แก้ไขใบกำกับภาษีซื้อ" : "เพิ่มใบกำกับภาษีซื้อ";
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  // เลือกสาขาแล้วยังไม่ได้พิมพ์รหัส ช่องต้องยังอยู่ (แบบเดียวกับ CustomerInfoSection)
  const [isBranchPicked, setIsBranchPicked] = useState(false);
  // แก้ภาษีเองแล้ว พิมพ์มูลค่าใหม่ไม่คิดภาษีทับ ยอดบนใบจริงอาจปัดต่างจากที่คำนวณ
  const [isVatEdited, setIsVatEdited] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(purchaseTaxInvoiceSchema),
    defaultValues: {
      taxMonth,
      issuedAt: "",
      number: "",
      sellerName: "",
      sellerTaxId: "",
      sellerBranchCode: "",
      baseAmount: "",
      vatAmount: "",
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    const today = toLocalDateKey(new Date());
    reset(
      invoice
        ? {
            taxMonth: invoice.taxMonth,
            issuedAt: invoice.issuedAt,
            number: invoice.number,
            sellerName: invoice.sellerName,
            sellerTaxId: invoice.sellerTaxId,
            sellerBranchCode: invoice.sellerBranchCode || "",
            baseAmount: invoice.baseAmount.toFixed(2),
            vatAmount: invoice.vatAmount.toFixed(2),
          }
        : {
            taxMonth,
            // เพิ่มในเดือนที่กำลังดู ใบส่วนใหญ่ออกวันนี้ ถ้าดูเดือนอื่นอยู่ให้เลือกเอง
            issuedAt: today.startsWith(taxMonth) ? today : "",
            number: "",
            sellerName: "",
            sellerTaxId: "",
            sellerBranchCode: "",
            baseAmount: "",
            vatAmount: "",
          },
    );
    setIsBranchPicked(false);
    setIsVatEdited(isEditing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const sellerBranchCode = watch("sellerBranchCode");
  const isBranch =
    isBranchPicked || (!!sellerBranchCode && sellerBranchCode !== HEAD_OFFICE);
  const totalSatang =
    toSatang(watch("baseAmount")) + toSatang(watch("vatAmount"));

  // ชื่อซ้ำกันคนละสาขา เอาที่บันทึกล่าสุด (เซิร์ฟเวอร์เรียงล่าสุดมาก่อน)
  const sellerOptions = sellers
    .filter(
      (seller, index) =>
        sellers.findIndex((s) => s.sellerName === seller.sellerName) === index,
    )
    .map((seller) => ({ name: seller.sellerName }));

  const handleSellerChange = (name) => {
    setValue("sellerName", name, { shouldValidate: true });
    const known = sellers.find((seller) => seller.sellerName === name);
    if (!known) return;
    setIsBranchPicked(!!known.sellerBranchCode);
    setValue("sellerTaxId", known.sellerTaxId, { shouldValidate: true });
    setValue("sellerBranchCode", known.sellerBranchCode || "", {
      shouldValidate: true,
    });
  };

  const fillVat = (e) => {
    if (isVatEdited) return;
    const base = e.target.value;
    setValue(
      "vatAmount",
      base
        ? (Math.round((toSatang(base) * Number(vatRate)) / 100) / 100).toFixed(
            2,
          )
        : "",
      { shouldValidate: !!errors.vatAmount },
    );
  };

  const onSubmit = async (data) => {
    setIsSaving(true);
    try {
      const res = await withMinDuration(() =>
        isEditing
          ? updatePurchaseTaxInvoice(invoice.id, data)
          : createPurchaseTaxInvoice(data),
      );
      toast.success(res.data.message);
      onSaved?.();
      onClose();
    } catch (error) {
      toastError(error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      const res = await withMinDuration(() =>
        deletePurchaseTaxInvoice(invoice.id),
      );
      toast.success(res.data.message);
      onSaved?.();
      onClose();
    } catch (error) {
      toastError(error);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent
          className="flex max-h-[90svh] w-full flex-col p-0"
          showCloseButton={false}
        >
          <DialogTitleBar
            title={title}
            description={`${title}สำหรับรายงานภาษีซื้อ`}
            onClose={onClose}
          />

          <div className="font-athiti flex flex-1 flex-col overflow-y-auto px-5">
            <form onSubmit={handleSubmit(onSubmit)}>
              <div className="space-y-4 rounded-lg bg-gray-50 p-4">
                <DateField
                  label="วันที่ใบกำกับภาษี"
                  name="issuedAt"
                  value={watch("issuedAt")}
                  onChange={(value) =>
                    setValue("issuedAt", value, { shouldValidate: true })
                  }
                  error={errors.issuedAt?.message}
                  clearable={false}
                  stacked
                />
                <FormInput
                  register={register}
                  name="number"
                  label="เลขที่ใบกำกับภาษี"
                  type="text"
                  placeholder="เช่น IV6912-0045"
                  textSize="text-lg md:text-xl"
                  color="subtle-dark"
                  customClass="px-0 pt-0"
                  maxLength={50}
                  errors={errors}
                />
                <div>
                  <ComboBox
                    label="ชื่อผู้ขาย"
                    color="text-subtle-dark"
                    labelClass="text-lg md:text-xl"
                    options={sellerOptions}
                    value={watch("sellerName")}
                    onChange={handleSellerChange}
                    placeholder="-- เลือกหรือพิมพ์ชื่อผู้ขาย --"
                    customClass="text-lg md:text-xl"
                    errors={errors}
                    name="sellerName"
                    creatable
                    createLabel={(text) => `ใช้ชื่อ "${text}"`}
                  />
                  <input type="hidden" {...register("sellerName")} />
                </div>
                <FormInput
                  register={register}
                  name="sellerTaxId"
                  label="เลขประจำตัวผู้เสียภาษีอากร"
                  type="text"
                  placeholder="เลข 13 หลัก"
                  textSize="text-lg md:text-xl"
                  color="subtle-dark"
                  customClass="px-0 pt-0"
                  inputMode="numeric"
                  maxLength={13}
                  errors={errors}
                  onInput={(e) => {
                    e.target.value = e.target.value
                      .replace(/[^0-9]/g, "")
                      .slice(0, 13);
                  }}
                />
                <div>
                  <p className="text-subtle-dark mb-2 text-lg font-medium md:text-xl">
                    สาขา
                  </p>
                  <div className="flex gap-2">
                    <PillButton
                      active={!isBranch}
                      aria-pressed={!isBranch}
                      onClick={() => {
                        setIsBranchPicked(false);
                        setValue("sellerBranchCode", "", {
                          shouldValidate: true,
                        });
                      }}
                      className="h-10"
                    >
                      สำนักงานใหญ่
                    </PillButton>
                    <PillButton
                      active={isBranch}
                      aria-pressed={isBranch}
                      onClick={() => setIsBranchPicked(true)}
                      className="h-10"
                    >
                      สาขา
                    </PillButton>
                  </div>
                  {isBranch && (
                    <FormInput
                      register={register}
                      name="sellerBranchCode"
                      label="รหัสสาขา"
                      type="text"
                      placeholder="เช่น 00001"
                      textSize="text-lg md:text-xl"
                      color="subtle-dark"
                      customClass="mt-3 px-0 pt-0"
                      inputMode="numeric"
                      maxLength={5}
                      errors={errors}
                      onInput={(e) => {
                        e.target.value = e.target.value
                          .replace(/[^0-9]/g, "")
                          .slice(0, 5);
                      }}
                    />
                  )}
                </div>
                <FormInput
                  register={register}
                  rules={{ onChange: fillVat }}
                  name="baseAmount"
                  label="มูลค่าสินค้าหรือบริการ"
                  type="text"
                  placeholder="ยอดก่อนภาษีตามใบ"
                  textSize="text-lg md:text-xl"
                  color="subtle-dark"
                  customClass="px-0 pt-0"
                  inputMode="decimal"
                  errors={errors}
                  onInput={moneyInput}
                />
                <FormInput
                  register={register}
                  rules={{ onChange: () => setIsVatEdited(true) }}
                  name="vatAmount"
                  label={`ภาษีมูลค่าเพิ่ม (${Number(vatRate)}%)`}
                  type="text"
                  placeholder="ภาษีตามใบ"
                  textSize="text-lg md:text-xl"
                  color="subtle-dark"
                  customClass="px-0 pt-0"
                  inputMode="decimal"
                  errors={errors}
                  onInput={moneyInput}
                />
                <div className="flex items-center justify-between">
                  <p className="text-subtle-dark text-lg font-medium md:text-xl">
                    จำนวนเงินรวม:
                  </p>
                  <p className="text-normal text-lg font-semibold md:text-xl">
                    {formatMoneyFixed(totalSatang / 100)} บาท
                  </p>
                </div>
              </div>
            </form>
          </div>

          <div className="flex-shrink-0 px-5 py-4">
            <div className="flex gap-4">
              {isEditing && (
                <button
                  type="button"
                  onClick={() => setIsDeleteConfirmOpen(true)}
                  disabled={isSaving}
                  aria-label="ลบใบกำกับภาษีซื้อ"
                  className="text-surface bg-destructive flex h-[41px] w-[41px] shrink-0 cursor-pointer items-center justify-center rounded-[20px] disabled:opacity-70"
                >
                  <Trash className="h-4 w-4" />
                </button>
              )}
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

      <ConfirmDialog
        isOpen={isDeleteConfirmOpen}
        onClose={() => setIsDeleteConfirmOpen(false)}
        onConfirm={handleDelete}
        title="ยืนยันการลบใบกำกับภาษีซื้อ"
        itemName={invoice ? `${invoice.number} | ${invoice.sellerName}` : ""}
      />
    </>
  );
};

export default PurchaseTaxInvoiceDialog;
