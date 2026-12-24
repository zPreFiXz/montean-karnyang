import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUpDown, ChevronDown, ChevronUp } from "lucide-react";
import DialogTitleBar from "@/components/dialogs/DialogTitleBar";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import InventoryCard from "@/components/cards/InventoryCard";
import { SERVICE_CATEGORY } from "@/constants/categories";
import { isDefaultLaborItem } from "@/constants/services";
import { listInventory } from "@/api/inventory";
import { updateServiceOrder } from "@/api/service";
import { onKeyActivate } from "@/utils/a11y";
import { toastError } from "@/utils/handleError";
import {
  firstMovableIndex,
  isFamilyCard,
  serviceOrderIds,
  serviceOrderRows,
} from "@/utils/serviceFamilies";

const displayName = (item) =>
  isDefaultLaborItem(item) ? "ค่าแรงอื่นๆ (กรอกราคาเอง)" : item.name;

const moveButtonClass =
  "text-subtle-dark bg-surface flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-gray-200 disabled:cursor-not-allowed disabled:opacity-40";

// group = การ์ดหลักของกลุ่ม { family, members } เรียงไว้แล้ว ตัวพื้นฐานอยู่บนสุด onPick(บริการที่เลือก)
// onReordered ส่งมา = หน้าสต็อก (เปิดดู/แก้แต่ละรายการ และเรียงลำดับในกลุ่ม) ไม่ส่ง = เลือกลงบิล
const ServiceFamilyPickDialog = ({ group, onClose, onPick, onReordered }) => {
  // null = โหมดปกติ, array = กำลังเรียงลำดับ
  const [order, setOrder] = useState(null);
  const isChangedRef = useRef(false);
  // ลำดับทั้งหมวด โหลดเบื้องหลังตอนกดเลื่อนครั้งแรก เซิร์ฟเวอร์ต้องได้ทั้งหมวด ไม่งั้นกลุ่มอื่นลำดับเพี้ยน
  const rowsRef = useRef(null);
  // บันทึกทีละครั้งตามลำดับที่กด กดรัวๆ ลำดับสุดท้ายจะไม่ถูกคำขอที่ช้ากว่าทับ
  const saveQueueRef = useRef(Promise.resolve());
  // ไม่ใช้ view transition เพราะถ่ายภาพทั้งจอ แถบเมนูล่างเด้งขึ้นเหนือฉากมืดของหน้าต่าง และกดระหว่างเลื่อนไม่ติด
  const cardRefs = useRef(new Map());
  const prevTopsRef = useRef(null);
  const movedIdRef = useRef(null);

  // ขยับการ์ดจากตำแหน่งเดิมไปที่ใหม่ (FLIP) เฉพาะการ์ดที่ย้ายจริง ส่วนอื่นของจอไม่ถูกแตะ
  useLayoutEffect(() => {
    const prevTops = prevTopsRef.current;
    prevTopsRef.current = null;
    if (
      !prevTops ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    cardRefs.current.forEach((el, id) => {
      const dy = prevTops.get(id) - el.getBoundingClientRect().top;
      if (!dy) return;
      // การ์ดที่กดลอยอยู่บนการ์ดที่สลับลงไป
      const isMoved = id === movedIdRef.current;
      el.animate(
        [
          {
            transform: `translateY(${dy}px)`,
            position: "relative",
            zIndex: isMoved ? 1 : 0,
          },
          { transform: "none", position: "relative", zIndex: isMoved ? 1 : 0 },
        ],
        { duration: 250, easing: "ease" },
      );
    });
  }, [order]);

  const isReordering = !!order;
  const members = order || group?.members || [];
  const firstMovable = group ? firstMovableIndex(group.family, members) : 0;
  const canReorder = !!onReordered && members.length - firstMovable > 1;

  // หน้าสต็อกโหลดรายการใหม่ครั้งเดียวตอนเลิกเรียง ไม่ต้องโหลดทุกครั้งที่กดเลื่อน
  const flushChanges = () => {
    // รอคำขอบันทึกที่ค้างให้เสร็จก่อน ไม่งั้นหน้าสต็อกโหลดได้ลำดับเก่า
    const finalOrder = order;
    if (isChangedRef.current)
      saveQueueRef.current.then(() => onReordered(finalOrder));
    isChangedRef.current = false;
  };

  const resetReorder = () => {
    setOrder(null);
    rowsRef.current = null;
  };

  const stopReorder = () => {
    flushChanges();
    resetReorder();
  };

  const handleClose = () => {
    flushChanges();
    onClose();
  };

  const saveOrder = (nextMembers) => {
    const family = group.family;
    saveQueueRef.current = saveQueueRef.current
      .then(async () => {
        if (!rowsRef.current) {
          const res = await listInventory(SERVICE_CATEGORY, null);
          rowsRef.current = serviceOrderRows(res.data || []);
        }
        const ids = new Set(nextMembers.map((item) => item.id));
        rowsRef.current = rowsRef.current.map((row) =>
          isFamilyCard(row) && row.family === family
            ? {
                ...row,
                // รายการที่เพิ่งเพิ่มจากเครื่องอื่นต่อท้าย ไม่หายจากกลุ่ม
                members: [
                  ...nextMembers,
                  ...row.members.filter((item) => !ids.has(item.id)),
                ],
              }
            : row,
        );
        await updateServiceOrder(serviceOrderIds(rowsRef.current));
      })
      .catch(toastError);
  };

  const move = (index, direction) => {
    const target = index + direction;
    if (target < firstMovable || target >= order.length) return;
    const nextMembers = [...order];
    [nextMembers[index], nextMembers[target]] = [
      nextMembers[target],
      nextMembers[index],
    ];
    isChangedRef.current = true;
    // จำตำแหน่งที่เห็นอยู่ (รวมที่กำลังเลื่อนค้างจากการกดรัว) ไว้เป็นจุดเริ่มแอนิเมชัน
    prevTopsRef.current = new Map(
      [...cardRefs.current].map(([id, el]) => [
        id,
        el.getBoundingClientRect().top,
      ]),
    );
    movedIdRef.current = order[index].id;
    // อัปเดตหน้าจอทันทีไม่ต้องรอเซิร์ฟเวอร์ ไม่งั้นกดเลื่อนรัวๆ จะกระตุก
    setOrder(nextMembers);
    saveOrder(nextMembers);
  };

  // ตัวหลักเลื่อนไม่ได้ ใส่ป้ายแทนปุ่ม ไม่งั้นดูเหมือนปุ่มหาย
  const reorderAction = (item, index) =>
    index < firstMovable ? (
      <span className="bg-primary/10 text-primary shrink-0 rounded-full px-2 text-sm font-semibold">
        รายการหลัก
      </span>
    ) : (
      <div className="flex shrink-0 gap-1">
        <button
          type="button"
          onClick={() => move(index, -1)}
          disabled={index === firstMovable}
          aria-label={`เลื่อน ${item.name} ขึ้น`}
          className={moveButtonClass}
        >
          <ChevronUp className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => move(index, 1)}
          disabled={index === order.length - 1}
          aria-label={`เลื่อน ${item.name} ลง`}
          className={moveButtonClass}
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>
    );

  return (
    <Dialog open={!!group} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent
        className="flex max-h-[90svh] w-full flex-col p-0"
        showCloseButton={false}
        onOpenAutoFocus={(e) => e.preventDefault()}
        // ออกจากโหมดเรียงหลังหน้าต่างปิดสนิท ไม่งั้นเห็นเนื้อหาสลับระหว่างกำลังปิด
        onCloseAutoFocus={resetReorder}
      >
        <DialogTitleBar
          title={
            group ? (onReordered ? group.family : `เลือก${group.family}`) : ""
          }
          description={
            group
              ? isReordering
                ? `เรียงลำดับรายการของ${group.family}`
                : onReordered
                  ? `รายการทั้งหมดของ${group.family} กดเพื่อดูหรือแก้ไข`
                  : `เลือกรายการของ${group.family}ที่ต้องการลงบิล`
              : ""
          }
          onClose={handleClose}
          leftSlot={
            canReorder ? (
              <div className="absolute top-1/2 left-5 -translate-y-1/2">
                <button
                  type="button"
                  onClick={isReordering ? stopReorder : () => setOrder(members)}
                  aria-pressed={isReordering}
                  aria-label={
                    isReordering ? "ออกจากโหมดเรียงลำดับ" : "เรียงลำดับในกลุ่ม"
                  }
                  title={
                    isReordering ? "ออกจากโหมดเรียงลำดับ" : "เรียงลำดับในกลุ่ม"
                  }
                  className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-full duration-300 ${
                    isReordering
                      ? "bg-primary text-surface"
                      : "bg-primary/10 text-primary"
                  }`}
                >
                  <ArrowUpDown className="h-5 w-5" />
                </button>
              </div>
            ) : null
          }
        />

        {/* การ์ดตัวเดียวกับหน้าสต็อกและหน้าต่างเลือกรายการ ชื่อเต็มเพราะตัดชื่อกลุ่มออกแล้วบางรายการอ่านไม่รู้เรื่อง */}
        <div className="font-athiti flex flex-1 flex-col gap-4 overflow-y-auto px-5 pt-1 pb-5">
          {members.map((item, index) => {
            const card = (
              <InventoryCard
                item={item}
                name={displayName(item)}
                unit={item.unit}
                sellingPrice={item.sellingPrice}
                secureUrl={item.secureUrl}
                category={SERVICE_CATEGORY}
                // ค่าแรงตัวกลางคือแบบกรอกราคาเอง ไม่มีราคาให้โชว์
                chevron={isDefaultLaborItem(item)}
                hideImage
                action={isReordering ? reorderAction(item, index) : null}
              />
            );
            return isReordering ? (
              <div
                key={item.id}
                ref={(el) => {
                  if (el) cardRefs.current.set(item.id, el);
                  else cardRefs.current.delete(item.id);
                }}
                className="rounded-lg"
              >
                {card}
              </div>
            ) : (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onKeyDown={onKeyActivate(() => onPick(item))}
                onClick={() => onPick(item)}
                className="cursor-pointer rounded-lg"
              >
                {card}
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ServiceFamilyPickDialog;
