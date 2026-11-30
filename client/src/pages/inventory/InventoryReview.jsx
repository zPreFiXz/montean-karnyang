import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { ChevronLeft } from "lucide-react";
import PageSpinner from "@/components/ui/PageSpinner";
import InventoryCard from "@/components/cards/InventoryCard";
import RepairItemDetailDialog from "@/components/dialogs/RepairItemDetailDialog";
import { listInventory } from "@/api/inventory";
import { listCategories } from "@/api/category";
import { SERVICE_CATEGORY, USED_TIRE_CATEGORY } from "@/constants/categories";
import { onKeyActivate } from "@/utils/a11y";
import { toastError } from "@/utils/handleError";

const keyOf = (item) => `${item.type}-${item.id}`;

const InventoryReview = () => {
  const navigate = useNavigate();
  const [inventory, setInventory] = useState(null);
  const [categoryOrder, setCategoryOrder] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    listInventory(null, null)
      .then((res) => setInventory(res.data || []))
      .catch(toastError);
  }, [reloadToken]);

  useEffect(() => {
    listCategories()
      .then((res) =>
        setCategoryOrder(
          [...(res.data || [])]
            .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
            .map((category) => category.name),
        ),
      )
      .catch(() => {});
  }, []);

  const isLoading = !inventory;
  // ชุดน้ำมันนับสต็อกจากขวดน้ำมัน ยางเปอร์เซ็นต์ไม่ตั้งขั้นต่ำ ไม่นับสต็อกไม่มีขั้นต่ำ จึงไม่ต้องตรวจ
  const items = isLoading
    ? []
    : inventory.filter(
        (item) =>
          item.type === "part" &&
          !item.oilSourceId &&
          !item.unlimitedStock &&
          item.category?.name !== USED_TIRE_CATEGORY &&
          Number(item.minStockLevel || 0) !== Number(item.stockQuantity || 0),
      );

  const rank = (name) => {
    const index = categoryOrder.indexOf(name);
    return index === -1 ? categoryOrder.length : index;
  };
  const groups = [];
  for (const item of [...items].sort(
    (a, b) => rank(a.category?.name) - rank(b.category?.name),
  )) {
    const name = item.category?.name || "อื่นๆ";
    const last = groups[groups.length - 1];
    if (last?.name === name) last.items.push(item);
    else groups.push({ name, items: [item] });
  }

  return (
    <div className="bg-gradient-primary shadow-primary desktop-column flex min-h-svh w-full flex-col">
      <div className="flex items-center gap-2 px-5 pt-4">
        <button
          type="button"
          onClick={() =>
            window.history.length > 1 ? navigate(-1) : navigate("/inventory")
          }
          aria-label="ย้อนกลับ"
          className="bg-surface/20 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full"
        >
          <ChevronLeft className="text-surface" />
        </button>
        <p className="text-surface min-w-0 flex-1 truncate text-2xl font-semibold md:text-[26px]">
          รายการที่ต้องตรวจสอบ
        </p>
      </div>

      <div className="bg-surface shadow-primary mt-4 flex w-full flex-1 flex-col rounded-tl-2xl rounded-tr-2xl px-5 pb-28 xl:pb-4">
        {/* เหลือหัวข้อเดียว จึงเป็นหัวข้อในกล่องแบบหน้าสถานะการซ่อม ไม่ใช่แถบปุ่ม */}
        <div className="flex items-center gap-2 pt-4">
          <p className="text-normal text-[22px] font-semibold md:text-2xl">
            สต็อกขั้นต่ำ
          </p>
          {!isLoading && items.length > 0 && (
            <span className="text-subtle-light shrink-0 text-lg font-medium md:text-xl">
              ({items.length})
            </span>
          )}
        </div>
        {isLoading ? (
          <PageSpinner />
        ) : items.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <p className="text-subtle-light px-5 text-center text-xl text-balance md:text-[22px]">
              ไม่มีอะไหล่ที่สต็อกขั้นต่ำไม่เท่ากับจำนวนสต็อก
            </p>
          </div>
        ) : (
          <>
            {groups.map((group) => (
              <div key={group.name}>
                <div className="mt-4 flex items-center gap-2">
                  <p className="text-subtle-dark text-lg font-semibold md:text-xl">
                    {group.name}
                  </p>
                  <span className="text-subtle-light text-lg md:text-xl">
                    ({group.items.length})
                  </span>
                  <div className="bg-subtle-light/40 h-px flex-1" />
                </div>
                {group.items.map((item) => (
                  <div
                    key={keyOf(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={onKeyActivate(() => setSelectedItem(item))}
                    onClick={() => setSelectedItem(item)}
                    className="mt-4 cursor-pointer rounded-lg"
                  >
                    <InventoryCard
                      item={item}
                      brand={item.brand}
                      name={item.name}
                      unit={item.unit}
                      sellingPrice={item.sellingPrice}
                      quantity={item.stockQuantity}
                      minStockLevel={item.minStockLevel}
                      attributes={item.attributes}
                      secureUrl={item.secureUrl}
                      category={
                        item.type === "service"
                          ? SERVICE_CATEGORY
                          : item.category?.name
                      }
                      soldPriceRange={item.soldPriceRange}
                      oilSource={item.oilSource}
                      showMinStock
                    />
                  </div>
                ))}
              </div>
            ))}
          </>
        )}
      </div>

      <RepairItemDetailDialog
        item={selectedItem}
        open={!!selectedItem}
        onOpenChange={(open) => !open && setSelectedItem(null)}
        onStockUpdate={() => setReloadToken((n) => n + 1)}
      />
    </div>
  );
};

export default InventoryReview;
