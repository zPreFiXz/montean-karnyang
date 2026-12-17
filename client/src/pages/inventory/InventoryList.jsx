import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { ArrowUpDown, ClipboardCheck } from "lucide-react";
import { getInventory } from "@/api/inventory";
import InventoryBrowser from "@/components/inventory/InventoryBrowser";
import RepairItemDetailDialog from "@/components/dialogs/RepairItemDetailDialog";
import ServiceFamilyPickDialog from "@/components/dialogs/ServiceFamilyPickDialog";
import { serviceFamilyOf } from "@/constants/services";
import { isFamilyCard } from "@/utils/serviceFamilies";
import { BoxSearch } from "@/components/icons/Icons";
import { SERVICE_CATEGORY } from "@/constants/categories";
import {
  inventoryScrollKey,
  useScrollRestoration,
  useScrollTracking,
} from "@/utils/scroll";
import { usePrefetchPages } from "@/routes/pageImports";

const InventoryList = () => {
  usePrefetchPages(["InventoryForm", "InventoryUsage"]);

  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  // การ์ดหลักของบริการหลายแบบที่กดไว้ เปิดรายการแบบในกลุ่ม
  const [familyCard, setFamilyCard] = useState(null);

  const [selectedItem, setSelectedItem] = useState(
    location.state?.openItem ?? null,
  );
  const [isItemDetailOpen, setIsItemDetailOpen] = useState(
    !!location.state?.openItem,
  );
  // เพิ่งเพิ่มชิ้นนี้ ปิดไดอะล็อกแล้วเลื่อนไปให้เห็นในรายการพร้อมไฮไลต์สั้นๆ
  const highlightKeyRef = useRef(
    location.state?.highlightItem && location.state?.openItem
      ? `${location.state.openItem.type}-${location.state.openItem.id}`
      : null,
  );
  // แบบที่อยู่ในกลุ่มไม่มีการ์ดของตัวเอง ไฮไลต์การ์ดหลักของกลุ่มแทน
  const familyKeyRef = useRef(
    location.state?.highlightItem && serviceFamilyOf(location.state?.openItem)
      ? `service-group-group-${serviceFamilyOf(location.state.openItem)}`
      : null,
  );

  const [highlightedItem, setHighlightedItem] = useState(null);

  // เปลี่ยนค่านี้เพื่อสั่งให้รายการโหลดใหม่หลังแก้สต็อกจากไดอะล็อก
  const [reloadToken, setReloadToken] = useState(0);

  const activeCategory = searchParams.get("category");
  const [isListLoading, setIsListLoading] = useState(true);

  // จำตำแหน่งระหว่างเลื่อน แทนการวัดตอนกดปุ่ม ซึ่งไดอะล็อกที่กำลังปิดจะทำให้วัดได้ 0
  useScrollTracking(inventoryScrollKey(activeCategory));
  useScrollRestoration(inventoryScrollKey(activeCategory), !isListLoading);

  // ไดอะล็อกต้องเปิดค้างไว้เมื่อกดย้อนกลับมา จึงจำไว้ใน URL (item=part-43)
  const openItemParam = searchParams.get("item");
  useEffect(() => {
    if (!openItemParam) return;
    // ของชิ้นเดิมเปิดอยู่แล้วก็ไม่ต้องขอซ้ำ (เช่นตอนแถบตัวกรองเขียน URL ทับ)
    if (
      selectedItem &&
      `${selectedItem.type}-${selectedItem.id}` === openItemParam
    ) {
      return;
    }

    const [type, id] = openItemParam.split("-");
    let cancelled = false;

    (async () => {
      try {
        const res = await getInventory(id, type);
        if (cancelled || !res.data) return;
        setSelectedItem(res.data);
        setIsItemDetailOpen(true);
      } catch {
        // ของถูกลบไปแล้วหรือลิงก์เพี้ยน ก็แค่ไม่เปิดไดอะล็อก
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openItemParam]);

  // ปิดไดอะล็อกแล้วชี้ว่าเพิ่งดูการ์ดใบไหน (เพิ่งเพิ่มก็เลื่อนไปให้เห็นด้วย) แบบในกลุ่มไม่มีการ์ดของตัวเอง ใช้การ์ดหลักของกลุ่มแทน
  const highlightCard = (key, familyKey) => {
    // รอไดอะล็อกปิดเสร็จก่อน (300 มิลลิวินาที) ไม่งั้นหน้ายังถูกล็อกการเลื่อนอยู่
    setTimeout(() => {
      const card =
        (key && document.querySelector(`[data-inventory-item="${key}"]`)) ||
        (familyKey &&
          document.querySelector(`[data-inventory-item="${familyKey}"]`));
      if (!card) return;
      const shownKey = card.getAttribute("data-inventory-item");
      // ไฮไลต์พร้อมเริ่มเลื่อน แล้วค้างไว้อีกครู่หลังเลื่อนถึง การ์ดไกลๆ จะไม่ขึ้นจอมาตอนไฮไลต์หายแล้ว
      // เบราว์เซอร์ที่ไม่มี scrollend หรือไม่ต้องเลื่อนเลย ใช้เวลาสำรองแทน
      setHighlightedItem(shownKey);
      let done = false;
      const fadeOut = () => {
        if (done) return;
        done = true;
        window.removeEventListener("scrollend", fadeOut);
        setTimeout(() => setHighlightedItem(null), 1200);
      };
      const rect = card.getBoundingClientRect();
      const isVisible = rect.top >= 0 && rect.bottom <= window.innerHeight;
      if (isVisible) {
        fadeOut();
        return;
      }
      window.addEventListener("scrollend", fadeOut, { once: true });
      card.scrollIntoView({ block: "center", behavior: "smooth" });
      setTimeout(fadeOut, 1500);
    }, 320);
  };

  const familyKeyOf = (family) =>
    family ? `service-group-group-${family}` : null;

  // ไม่ลบออกจาก URL รีเฟรชหรือย้อนกลับมาจะเด้งขึ้นมาเอง
  const handleItemDetailOpenChange = (open) => {
    setIsItemDetailOpen(open);
    if (!open) {
      highlightCard(
        highlightKeyRef.current ??
          (selectedItem && `${selectedItem.type}-${selectedItem.id}`),
        familyKeyRef.current ?? familyKeyOf(serviceFamilyOf(selectedItem)),
      );
      highlightKeyRef.current = null;
      familyKeyRef.current = null;
    }
    if (!open && openItemParam) {
      const next = new URLSearchParams(searchParams);
      next.delete("item");
      setSearchParams(next, { replace: true });
    }
  };

  // ข้อมูลหลังแก้ติดมากับ state ล้าง state ทันที ไม่งั้นย้อนกลับมาอีกครั้งไดอะล็อกจะเด้งซ้ำ
  useEffect(() => {
    if (location.state?.openItem) {
      window.history.replaceState(null, document.title, window.location.href);
    }
  }, [location.state]);

  return (
    <div className="bg-gradient-primary shadow-primary desktop-page flex min-h-svh w-full flex-col">
      <div className="flex items-center gap-2 px-5 pt-4">
        <div className="bg-surface/20 flex h-10 w-10 items-center justify-center rounded-full">
          <BoxSearch color="#ffffff" />
        </div>
        <p className="text-surface min-w-0 flex-1 truncate text-2xl font-semibold md:text-[26px]">
          อะไหล่และบริการ
        </p>
        <Link
          to="/inventory/review"
          aria-label="รายการที่ต้องตรวจสอบ"
          title="รายการที่ต้องตรวจสอบ"
          className="bg-surface/20 flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
        >
          <ClipboardCheck className="text-surface h-5 w-5" />
        </Link>
      </div>

      <div className="bg-surface shadow-primary mt-4 flex w-full flex-1 flex-col rounded-tl-2xl rounded-tr-2xl pb-28 xl:pb-4">
        <div className="flex flex-1 flex-col px-5 pt-4">
          <InventoryBrowser
            syncUrl
            grid
            highlightedItem={highlightedItem}
            reloadToken={reloadToken}
            onLoadingChange={setIsListLoading}
            groupServices
            onItemClick={(item) => {
              if (isFamilyCard(item)) {
                setFamilyCard(item);
                return;
              }
              setSelectedItem(item);
              setIsItemDetailOpen(true);
            }}
            titleActionFor={(category) =>
              category === SERVICE_CATEGORY && (
                <Link
                  to="/inventory/service-order"
                  aria-label="เรียงลำดับบริการ"
                  title="เรียงลำดับบริการ"
                  className="text-primary bg-primary/10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                >
                  <ArrowUpDown className="h-4.5 w-4.5" />
                </Link>
              )
            }
            headerAction={
              <Link
                to={
                  activeCategory && activeCategory !== "ทั้งหมด"
                    ? `/inventory/new?category=${encodeURIComponent(activeCategory)}`
                    : "/inventory/new"
                }
                className="text-primary shrink-0 cursor-pointer text-xl font-semibold whitespace-nowrap md:text-[22px]"
              >
                + เพิ่มรายการ
              </Link>
            }
          />
        </div>
      </div>

      <RepairItemDetailDialog
        item={selectedItem}
        open={isItemDetailOpen}
        onOpenChange={handleItemDetailOpenChange}
        onStockUpdate={() => setReloadToken((n) => n + 1)}
      />

      <ServiceFamilyPickDialog
        group={familyCard}
        onClose={() => {
          highlightCard(null, familyKeyOf(familyCard?.family));
          setFamilyCard(null);
        }}
        onPick={(item) => {
          setFamilyCard(null);
          setSelectedItem(item);
          setIsItemDetailOpen(true);
        }}
        onAddNew={() => {
          const family = familyCard?.family;
          setFamilyCard(null);
          navigate(
            `/inventory/new?category=${encodeURIComponent(SERVICE_CATEGORY)}&group=${encodeURIComponent(family)}`,
          );
        }}
      />
    </div>
  );
};
export default InventoryList;
