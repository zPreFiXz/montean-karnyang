import {
  isDefaultLaborItem,
  isNoCategoryItem,
  serviceFamilyOf,
  sortServices,
} from "@/constants/services";

// กลุ่มที่มีในรายการ เรียงตามที่เจอก่อน (รายการเรียงตามลำดับที่ร้านจัดไว้แล้ว)
export const familiesOf = (items) => [
  ...new Set(items.map(serviceFamilyOf).filter(Boolean)),
];

// ตัวพื้นฐาน (ชื่อเท่ากับชื่อกลุ่ม) อยู่บนสุด ใช้บ่อยสุดในร้าน ที่เหลือตามลำดับที่ร้านจัดไว้
export const sortFamilyMembers = (family, members) => {
  const sorted = sortServices(members);
  return [
    ...sorted.filter((item) => item.name === family),
    ...sorted.filter((item) => item.name !== family),
  ];
};

// ค่าแรงตัวกลางราคา 0 (กรอกราคาเอง) ไม่นับในช่วงราคา
export const familyPriceRange = (members) => {
  const prices = members
    .filter((item) => !isDefaultLaborItem(item))
    .map((item) => Number(item.sellingPrice) || 0);
  return prices.length
    ? { min: Math.min(...prices), max: Math.max(...prices) }
    : null;
};

export const isFamilyCard = (item) => item?.type === "service-group";

// แทนสมาชิกของแต่ละกลุ่มด้วยการ์ดหลักใบเดียว ตรงตำแหน่งของตัวแรกที่เจอ กลุ่มที่มีแบบเดียวไม่ต้องรวม
// การ์ดหลักใช้รูปและลำดับของตัวพื้นฐาน ไม่มีตัวพื้นฐาน (ปะจุ๊บลม) ใช้ตัวแรกของกลุ่ม
export const collapseServiceFamilies = (items) => {
  const members = new Map();
  for (const item of items) {
    const family = serviceFamilyOf(item);
    if (!family) continue;
    if (!members.has(family)) members.set(family, []);
    members.get(family).push(item);
  }

  const placed = new Set();
  const result = [];
  for (const item of items) {
    const family = serviceFamilyOf(item);
    const list = family ? members.get(family) : null;
    if (!list || list.length < 2) {
      result.push(item);
      continue;
    }
    if (placed.has(family)) continue;
    placed.add(family);

    const sorted = sortFamilyMembers(family, list);
    result.push({
      ...sorted[0],
      type: "service-group",
      id: `group-${family}`,
      name: family,
      family,
      members: sorted,
    });
  }
  return result;
};

// ตัวพื้นฐานถูกดึงขึ้นบนสุดเสมอ (sortFamilyMembers) จึงเรียงได้เฉพาะตัวที่เหลือ
export const firstMovableIndex = (family, members) =>
  members[0]?.name === family ? 1 : 0;

// แถวของหน้าเรียงลำดับบริการ อะไหล่อื่นๆ ส่วนลด เทิร์นยางเก่า (ไม่มีหมวดหมู่) ไม่ได้อยู่ในนี้
export const serviceOrderRows = (items) =>
  collapseServiceFamilies(
    sortServices(
      items.filter(
        (item) => item.type === "service" && !isNoCategoryItem(item),
      ),
    ),
  );

// เซิร์ฟเวอร์ตั้ง sortOrder ตามตำแหน่งในรายการที่ส่ง ต้องส่งครบทั้งหมวด ไม่งั้นกลุ่มอื่นลำดับเพี้ยน
export const serviceOrderIds = (rows) =>
  rows.flatMap((row) =>
    isFamilyCard(row) ? row.members.map((item) => item.id) : [row.id],
  );
