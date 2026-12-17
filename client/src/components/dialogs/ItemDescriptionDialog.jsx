import DialogTitleBar from "@/components/dialogs/DialogTitleBar";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import FormButton from "@/components/forms/FormButton";
import { isPartLikeItem } from "@/constants/services";
import { formatProductName } from "@/utils/tireSize";
import { isTireCategoryName, USED_TIRE_CATEGORY } from "@/constants/categories";

// รายละเอียดเป็นข้อควรรู้ตอนขาย (เช่น ต้องสั่งล่วงหน้า ใส่ได้เฉพาะบางรุ่น) เลือกจากการ์ดตรงๆ จะไม่ได้เห็น
// กดนอกหน้าต่างไม่ปิด ต้องกดตกลงเอง จะได้ไม่พลาดตอนแตะโดนจอ
const ItemDescriptionDialog = ({ item, onClose }) => {
  const category = item?.category?.name;
  const readsAsService = category === "บริการ" && !isPartLikeItem(item || {});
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
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="flex max-h-[90svh] w-full flex-col p-0"
        showCloseButton={false}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogTitleBar
          title={`รายละเอียด${readsAsService ? "บริการ" : "อะไหล่"}`}
          description={`รายละเอียดของ ${name}`}
          onClose={onClose}
        />

        <div className="font-athiti flex flex-1 flex-col overflow-y-auto px-5">
          {/* ไม่ใส่กฎตัดคำ ภาษาไทยจะได้ตัดตามคำ (เหมือน DescriptionNote) */}
          <div className="rounded-lg bg-gray-50 p-4">
            <p className="text-normal text-lg leading-relaxed font-medium whitespace-pre-line md:text-xl">
              {item?.description?.trim()}
            </p>
          </div>
        </div>

        <div className="font-athiti flex-shrink-0 px-5 py-4">
          <FormButton
            label="ตกลง"
            onClick={onClose}
            className="bg-gradient-primary mr-0 ml-0"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ItemDescriptionDialog;
