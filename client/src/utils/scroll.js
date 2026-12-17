import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";

const PREFIX = "scroll:";

// จอ lg ขึ้นไปตัวที่เลื่อนคือ <main> จอเล็กเลื่อนทั้งหน้าต่าง อ่านทั้งสองที่แล้วเอาค่ามากกว่า
const getMain = () => document.querySelector("main");

// กุญแจของหน้าคลังคิดจากหมวดหมู่อย่างเดียว เพราะพารามิเตอร์อื่นใน URL เปลี่ยนได้เอง
export const inventoryScrollKey = (category) => `inventory:${category || ""}`;

export const saveScrollPosition = (key) => {
  const top = Math.max(window.scrollY || 0, getMain()?.scrollTop || 0);
  try {
    sessionStorage.setItem(PREFIX + key, String(top));
  } catch {
    // โหมดส่วนตัวบางเครื่องเขียนไม่ได้ ปล่อยผ่าน
  }
};

const takeScrollPosition = (key) => {
  try {
    const value = sessionStorage.getItem(PREFIX + key);
    if (value === null) return null;
    sessionStorage.removeItem(PREFIX + key);
    return Number(value) || 0;
  } catch {
    return null;
  }
};

// จำตำแหน่งระหว่างเลื่อน เพราะตอนไดอะล็อกปิดเบราว์เซอร์ยังคืนค่าการเลื่อนไม่เสร็จ วัดตอนนั้นจะได้ 0
export const useScrollTracking = (key) => {
  useEffect(() => {
    let frame = 0;
    const save = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        saveScrollPosition(key);
      });
    };

    const main = getMain();
    window.addEventListener("scroll", save, { passive: true });
    main?.addEventListener("scroll", save, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", save);
      main?.removeEventListener("scroll", save);
    };
  }, [key]);
};

const RETURN_PREFIX = "return:";

const readReturnHref = (key) => {
  try {
    return sessionStorage.getItem(RETURN_PREFIX + key);
  } catch {
    return null;
  }
};

const clearReturnHref = (key) => {
  try {
    sessionStorage.removeItem(RETURN_PREFIX + key);
  } catch {
    // ลบไม่ได้ก็ไม่เป็นไร ครั้งหน้ากดการ์ดใหม่ก็เขียนทับ
  }
};

// ไฮไลต์หลังเลื่อนถึง การ์ดที่อยู่นอกจอจะไม่ขึ้นมาตอนไฮไลต์จางไปแล้ว
const highlightCard = (card) => {
  const rect = card.getBoundingClientRect();
  const isVisible = rect.top >= 0 && rect.bottom <= window.innerHeight;
  const start = () => {
    card.classList.remove("return-highlight");
    card.classList.add("return-highlight");
    card.addEventListener(
      "animationend",
      () => card.classList.remove("return-highlight"),
      { once: true },
    );
  };
  if (isVisible) return start();
  card.scrollIntoView({ block: "center", behavior: "smooth" });
  setTimeout(start, 400);
};

// ปิดหน้าต่างรายละเอียดแล้วชี้ว่าเพิ่งดูการ์ดใบไหน รอหน้าต่างปิดเสร็จ (300 มิลลิวินาที) ก่อน ไม่งั้นหน้ายังถูกล็อกการเลื่อน
// หน้าเดียวกันวาดรายการไว้ทั้งแบบจอคอมและมือถือ (ซ่อนอีกชุด) จึงเลือกตัวที่มองเห็น
export const highlightAfterDialog = (selector) => {
  setTimeout(() => {
    const card = [...document.querySelectorAll(selector)].find(
      (el) => el.offsetParent !== null,
    );
    if (card) highlightCard(card);
  }, 320);
};

// กดการ์ดรถ/บิล (CarCard) เข้าไปดูแล้วย้อนกลับมา ไฮไลต์การ์ดใบนั้น จำด้วยลิงก์ของการ์ด
const findCard = (href) =>
  [...document.querySelectorAll("a[href]")]
    .find((a) => a.getAttribute("href") === href)
    ?.querySelector("[data-car-card]");

const useReturnHighlight = (key, isReady, canRestore) => {
  // อ่านอย่างเดียวตอนวาด ลบเมื่อใช้เสร็จ StrictMode สั่งวาดและ effect ซ้ำสองรอบ ถ้าลบตั้งแต่รอบแรก รอบสองจะไม่เหลือ
  const pendingHref = useRef(null);
  const lastKey = useRef(null);
  if (lastKey.current !== key) {
    lastKey.current = key;
    pendingHref.current = readReturnHref(key);
  }

  useEffect(() => {
    const remember = (event) => {
      const link = event.target.closest?.("a[href]");
      if (!link?.querySelector("[data-car-card]")) return;
      try {
        sessionStorage.setItem(RETURN_PREFIX + key, link.getAttribute("href"));
      } catch {
        // เขียนไม่ได้ก็แค่ไม่ไฮไลต์
      }
    };
    document.addEventListener("click", remember, true);
    return () => document.removeEventListener("click", remember, true);
  }, [key]);

  useEffect(() => {
    if (!isReady || !pendingHref.current) return;
    if (!canRestore) {
      pendingHref.current = null;
      clearReturnHref(key);
      return;
    }
    const href = pendingHref.current;
    let tries = 0;
    let timer;
    // รอการคืนตำแหน่งเลื่อนรอบสองเสร็จก่อนวัดว่าการ์ดอยู่ในจอไหม รายการบางหน้าวาดตามหลังมา จึงลองหาซ้ำอีกครู่
    const attempt = () => {
      const card = findCard(href);
      if (card || ++tries >= 10) {
        pendingHref.current = null;
        clearReturnHref(key);
        if (card) highlightCard(card);
        return;
      }
      timer = setTimeout(attempt, 100);
    };
    timer = setTimeout(attempt, 100);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, isReady]);
};

// ต้องรอ isReady ให้รายการขึ้นครบก่อน ไม่งั้นหน้ายังสั้น เลื่อนไปไม่ถึง
export const useScrollRestoration = (key, isReady) => {
  // คืนตำแหน่งเฉพาะตอนย้อนกลับ บางเส้นทางกลับด้วยการสั่งไปหน้าเดิม จึงบอกด้วย restoreScroll
  const navigationType = useNavigationType();
  const location = useLocation();
  const canRestore =
    navigationType === "POP" || !!location.state?.restoreScroll;
  const pending = useRef(undefined);
  useReturnHighlight(key, isReady, canRestore);
  // เปลี่ยนแท็บ = เปลี่ยนกุญแจ ต้องอ่านตำแหน่งใหม่ เพราะคอมโพเนนต์ไม่ได้ถูกสร้างใหม่
  const lastKey = useRef(null);

  // ต้องเลื่อนให้เสร็จก่อนเฟรมแรก ไม่งั้นเห็นหน้ากระโดด
  useLayoutEffect(() => {
    const apply = (top) => {
      window.scrollTo(0, top);
      const main = getMain();
      if (main) main.scrollTop = top;
    };

    if (lastKey.current !== key) {
      lastKey.current = key;
      pending.current = undefined;
    }

    if (pending.current === undefined) {
      const saved = takeScrollPosition(key);
      pending.current = canRestore ? saved : null;
      if (pending.current === null) apply(0);
    }

    if (!isReady || pending.current === null) return;
    const top = pending.current;
    pending.current = null;
    apply(top);
    // เผื่อรูปหรือฟอนต์ทำให้ความสูงเพิ่มทีหลัง รอบแรกอาจเลื่อนได้ไม่สุด
    requestAnimationFrame(() => apply(top));
  }, [key, isReady]);
};

// รอให้แถวใหม่ถูกวาดก่อน ไม่งั้นคำนวณตำแหน่งจากความสูงที่ยังไม่มีแถวนั้น
const SETTLE_MS = 200;

export const scrollToNewRow = (getElement, block = "center") => {
  setTimeout(() => {
    const el = typeof getElement === "function" ? getElement() : getElement;
    if (!el || typeof el.scrollIntoView !== "function") return;

    el.scrollIntoView({ behavior: "smooth", block });
  }, SETTLE_MS);
};
