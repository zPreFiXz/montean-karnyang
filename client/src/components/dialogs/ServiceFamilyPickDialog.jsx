import DialogTitleBar from "@/components/dialogs/DialogTitleBar";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import InventoryCard from "@/components/cards/InventoryCard";
import { SERVICE_CATEGORY } from "@/constants/categories";
import { isDefaultLaborItem } from "@/constants/services";
import { onKeyActivate } from "@/utils/a11y";
import AddRowButton from "@/components/forms/AddRowButton";

// group = การ์ดหลักของกลุ่ม { family, members } เรียงไว้แล้ว ตัวพื้นฐานอยู่บนสุด onPick(บริการที่เลือก)
// onAddNew ส่งมา = หน้าสต็อก (เปิดดู/แก้แต่ละรายการ และเพิ่มรายการใหม่ในกลุ่ม) ไม่ส่ง = เลือกลงบิล
const ServiceFamilyPickDialog = ({ group, onClose, onPick, onAddNew }) => (
  <Dialog open={!!group} onOpenChange={(open) => !open && onClose()}>
    <DialogContent
      className="flex max-h-[90svh] w-full flex-col p-0"
      showCloseButton={false}
      onOpenAutoFocus={(e) => e.preventDefault()}
    >
      <DialogTitleBar
        title={group ? (onAddNew ? group.family : `เลือก${group.family}`) : ""}
        description={
          group
            ? onAddNew
              ? `รายการทั้งหมดของ${group.family} กดเพื่อดูหรือแก้ไข`
              : `เลือกรายการของ${group.family}ที่ต้องการลงบิล`
            : ""
        }
        onClose={onClose}
      />

      {/* การ์ดตัวเดียวกับหน้าสต็อกและหน้าต่างเลือกรายการ ชื่อเต็มเพราะตัดชื่อกลุ่มออกแล้วบางรายการอ่านไม่รู้เรื่อง */}
      <div className="font-athiti flex flex-1 flex-col gap-4 overflow-y-auto px-5 pt-1 pb-5">
        {(group?.members || []).map((item) => {
          // ค่าแรงตัวกลางคือแบบกรอกราคาเอง ใช้บ่อยที่สุดในร้าน อยู่บนสุดเพราะเป็นตัวพื้นฐานของกลุ่ม
          const isCustomLabor = isDefaultLaborItem(item);
          return (
            <div
              key={item.id}
              role="button"
              tabIndex={0}
              onKeyDown={onKeyActivate(() => onPick(item))}
              onClick={() => onPick(item)}
              className="cursor-pointer rounded-lg"
            >
              <InventoryCard
                item={item}
                name={isCustomLabor ? "ค่าแรงอื่นๆ (กรอกราคาเอง)" : item.name}
                unit={item.unit}
                sellingPrice={item.sellingPrice}
                secureUrl={item.secureUrl}
                category={SERVICE_CATEGORY}
                chevron={isCustomLabor}
                hideImage
              />
            </div>
          );
        })}
        {onAddNew && <AddRowButton onClick={onAddNew} label="เพิ่มรายการ" />}
      </div>
    </DialogContent>
  </Dialog>
);

export default ServiceFamilyPickDialog;
