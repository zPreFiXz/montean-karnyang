import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { ChevronLeft } from "lucide-react";
import PageSpinner from "@/components/ui/PageSpinner";
import InventoryCard from "@/components/cards/InventoryCard";
import RepairItemDetailDialog from "@/components/dialogs/RepairItemDetailDialog";
import {
  listBrokenImages,
  listInventory,
  listVehicleSuggestions,
} from "@/api/inventory";
import { listCategories } from "@/api/category";
import { listVehicleModels } from "@/api/vehicleModel";
import {
  checksVehicleName,
  vehicleNameWarnings,
} from "@/utils/vehicleNameCheck";
import { suspiciousPartNumberReason } from "@/utils/partNumberCheck";
import {
  SERVICE_CATEGORY,
  USED_TIRE_CATEGORY,
  VEHICLE_COMPATIBLE_CATEGORIES,
} from "@/constants/categories";
import { onKeyActivate } from "@/utils/a11y";
import { toastError } from "@/utils/handleError";

const TABS = [
  {
    id: "min-stock",
    label: "สต็อกขั้นต่ำ",
    empty: "ไม่มีอะไหล่ที่สต็อกขั้นต่ำไม่เท่ากับจำนวนสต็อก",
  },
  {
    id: "vehicles",
    label: "รุ่นรถที่อาจใส่ได้",
    empty: "ไม่มีอะไหล่ที่ใช้กับรถรุ่นอื่นนอกจากรุ่นรถที่ใส่ได้",
  },
  {
    id: "names",
    label: "ชื่อกับรุ่นรถไม่ตรงกัน",
    empty: "ไม่มีอะไหล่ที่ชื่อกับรุ่นรถที่ใส่ได้ไม่ตรงกัน",
  },
  {
    id: "part-numbers",
    label: "รหัสอะไหล่ผิดปกติ",
    empty: "ไม่มีอะไหล่ที่รหัสอะไหล่ผิดปกติ",
  },
  {
    id: "oem",
    label: "ไม่มีรหัสอะไหล่แท้",
    empty: "ไม่มีอะไหล่ที่ไม่มีรหัสอะไหล่แท้",
  },
  {
    id: "images",
    label: "รูปโหลดไม่ได้",
    empty: "ไม่มีอะไหล่หรือบริการที่รูปโหลดไม่ได้",
  },
];

const keyOf = (item) => `${item.type}-${item.id}`;

const InventoryReview = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.some((item) => item.id === searchParams.get("tab"))
    ? searchParams.get("tab")
    : TABS[0].id;
  const current = TABS.find((item) => item.id === tab);
  const [suggestions, setSuggestions] = useState(null);
  const [vehicleModels, setVehicleModels] = useState(null);
  const tabRefs = useRef({});

  const [inventory, setInventory] = useState(null);
  const [categoryOrder, setCategoryOrder] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);
  // ต้องถาม Cloudinary ทีละรูปที่ไม่มีสำเนา ช้ากว่าข้อมูลอื่น จึงไม่ให้ทั้งหน้ารอ
  const [brokenImageKeys, setBrokenImageKeys] = useState(null);

  useEffect(() => {
    listInventory(null, null)
      .then((res) => setInventory(res.data || []))
      .catch(toastError);
    listVehicleSuggestions()
      .then((res) => setSuggestions(res.data || []))
      .catch(toastError);
    listBrokenImages()
      .then((res) => setBrokenImageKeys(new Set((res.data || []).map(keyOf))))
      .catch((error) => {
        setBrokenImageKeys(new Set());
        toastError(error);
      });
  }, [reloadToken]);

  useEffect(() => {
    listVehicleModels()
      .then((res) => setVehicleModels(res.data || []))
      .catch(toastError);
  }, []);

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

  const isLoading = !inventory || !suggestions || !vehicleModels;

  // แท็บเกินจอมือถือ เปิดที่แท็บท้ายๆ ต้องเห็นปุ่มที่เลือกอยู่ เลื่อนอีกรอบหลังโหลดเพราะตัวเลขทำให้ปุ่มกว้างขึ้น
  useEffect(() => {
    tabRefs.current[tab]?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
  }, [tab, isLoading]);
  // ชุดน้ำมันนับสต็อกจากขวดน้ำมัน ยางเปอร์เซ็นต์ไม่ตั้งขั้นต่ำ ไม่นับสต็อกไม่มีขั้นต่ำ จึงไม่ต้องตรวจ
  const minStockItems = isLoading
    ? []
    : inventory.filter(
        (item) =>
          item.type === "part" &&
          !item.oilSourceId &&
          !item.unlimitedStock &&
          item.category?.name !== USED_TIRE_CATEGORY &&
          Number(item.minStockLevel || 0) !== Number(item.stockQuantity || 0),
      );

  // อะไหล่ตัวเดียวใช้กับหลายรุ่นรวมเป็นการ์ดเดียว เรียงตามบิลล่าสุดที่ใช้ (เซิร์ฟเวอร์เรียงมาแล้ว)
  const modelsByPart = new Map();
  for (const entry of suggestions || []) {
    const models = modelsByPart.get(entry.partId) || [];
    models.push(entry.model);
    modelsByPart.set(entry.partId, models);
  }
  const partsById = new Map(
    (inventory || [])
      .filter((item) => item.type === "part")
      .map((item) => [item.id, item]),
  );
  const vehicleItems = [...modelsByPart.keys()]
    .map((id) => partsById.get(id))
    .filter(Boolean);

  const nameWarnings = new Map();
  for (const item of isLoading ? [] : inventory) {
    if (item.type !== "part" || !checksVehicleName(item.category?.name)) {
      continue;
    }
    const warnings = vehicleNameWarnings(
      item.name,
      item.compatibleVehicles,
      vehicleModels,
    );
    if (warnings.length) nameWarnings.set(item.id, warnings);
  }
  const nameItems = (inventory || []).filter(
    (item) => item.type === "part" && nameWarnings.has(item.id),
  );

  const partNumberReasons = new Map();
  for (const item of isLoading ? [] : inventory) {
    if (item.type !== "part") continue;
    const reason = suspiciousPartNumberReason(item.partNumber);
    if (reason) partNumberReasons.set(item.id, reason);
  }
  const partNumberItems = (inventory || []).filter(
    (item) => item.type === "part" && partNumberReasons.has(item.id),
  );

  // เฉพาะหมวดที่อะไหล่ผูกกับรุ่นรถ ยาง น้ำมัน แบตเตอรี่ ฯลฯ ไม่มีรหัสจากผู้ผลิตรถอยู่แล้ว
  const noOemItems = (inventory || []).filter(
    (item) =>
      item.type === "part" &&
      VEHICLE_COMPATIBLE_CATEGORIES.includes(item.category?.name) &&
      !item.oemNumbers?.length,
  );

  const brokenImageItems = (inventory || []).filter((item) =>
    brokenImageKeys?.has(keyOf(item)),
  );

  const lists = {
    "min-stock": minStockItems,
    vehicles: vehicleItems,
    names: nameItems,
    "part-numbers": partNumberItems,
    oem: noOemItems,
    images: brokenImageItems,
  };
  const items = lists[tab];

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

      {/* ระยะซ้าย ระหว่างปุ่ม และขวาเท่ากันแบบแท็บหน้ารายการซ่อม จอแคบเลื่อนได้ */}
      <div className="scrollbar-hide mt-4 scroll-px-2 overflow-x-auto">
        <div className="mx-auto flex w-full max-w-120 min-w-max justify-evenly gap-2 px-2">
          {TABS.map((item) => (
            <button
              key={item.id}
              ref={(node) => {
                tabRefs.current[item.id] = node;
              }}
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.set("tab", item.id);
                setSearchParams(next, { replace: true });
              }}
              aria-pressed={tab === item.id}
              className={`flex h-[45px] shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 px-4 text-lg font-semibold duration-300 md:text-xl ${
                tab === item.id
                  ? "text-surface bg-primary border-white"
                  : "border-subtle-light text-subtle-light bg-surface"
              }`}
            >
              {item.label}
              {!isLoading &&
                (item.id !== "images" || brokenImageKeys) &&
                ` (${lists[item.id].length})`}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-surface shadow-primary mt-4 flex w-full flex-1 flex-col rounded-tl-2xl rounded-tr-2xl px-5 pb-28 xl:pb-4">
        {isLoading || (tab === "images" && !brokenImageKeys) ? (
          <PageSpinner />
        ) : items.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <p className="text-subtle-light px-5 text-center text-xl text-balance md:text-[22px]">
              {current.empty}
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
                      showMinStock={tab === "min-stock"}
                      subtitle={
                        tab === "vehicles"
                          ? `ใช้กับ ${modelsByPart.get(item.id).join(", ")}`
                          : tab === "names"
                            ? nameWarnings.get(item.id).join(" | ")
                            : tab === "part-numbers"
                              ? `${item.partNumber} | ${partNumberReasons.get(item.id)}`
                              : null
                      }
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
