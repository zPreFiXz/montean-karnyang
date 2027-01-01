import { TIRE_UNIT } from "@/constants/units";
import {
  isTireCategoryName,
  getCategoryKind,
  USED_TIRE_CATEGORY,
} from "@/constants/categories";
import { DEFAULT_TIRE_CONSTRUCTION } from "@/utils/tireSize";
import { sortTireLots } from "@/utils/tireLot";
import { toPerSide, toSideOptionId } from "@/utils/suspension";

// ค่าในฟอร์มจากรายการในคลัง (ไม่รวม categoryId ที่ต้องหาจากรายการหมวดหมู่)
// ค่า null ต้องเป็นข้อความว่าง ไม่งั้นตัวตรวจข้อมูลฟ้องว่าชนิดไม่ตรง
export const itemToFormValues = (item) => {
  const base = {
    description: item.description || "",
    categoryKind: getCategoryKind(item.category?.name),
  };

  if (item.type === "service") {
    return {
      ...base,
      name: item.name,
      price: item.sellingPrice,
      unit: item.unit || "",
      groupName: item.groupName || "",
      suspensionType: toSideOptionId(item.attributes),
    };
  }

  const values = {
    ...base,
    partNumber: item.partNumber,
    brand: item.brand || "",
    name: item.name || "",
    costPrice: item.costPrice ?? "",
    sellingPrice: item.sellingPrice,
    // ช่องหน่วยของยางถูกซ่อน ข้อมูลเก่าที่เป็นหน่วยอื่นจึงต้องบังคับให้ตรงตอนโหลด
    unit: isTireCategoryName(item.category?.name) ? TIRE_UNIT : item.unit || "",
    stockQuantity: item.stockQuantity,
    minStockLevel: item.minStockLevel,
    oemNumbers: (item.oemNumbers || []).map(({ number }) => ({ number })),
    unlimitedStock: !!item.unlimitedStock,
    oilSourceId: item.oilSourceId || "",
    oilLiters: item.oilLiters != null ? String(Number(item.oilLiters)) : "",
  };

  if (item.attributes) {
    Object.assign(values, {
      width: item.attributes.width || "",
      aspectRatio: item.attributes.aspectRatio || "",
      rimDiameter: item.attributes.rimDiameter || "",
      // ยางที่บันทึกก่อนมีตัวเลือกนี้ถือเป็นเรเดียล
      construction: item.attributes.construction || DEFAULT_TIRE_CONSTRUCTION,
      suspensionType: toSideOptionId(item.attributes),
    });
  }

  // เรียงตอนโหลดครั้งเดียว ถ้าเรียงระหว่างพิมพ์แถวจะสลับที่ใต้เคอร์เซอร์
  if (item.tireLots?.length) {
    values.tireLots = sortTireLots(item.tireLots).map((lot) => ({
      dotCode: lot.dotCode ?? "",
      quantity: lot.quantity == null ? "" : String(lot.quantity),
    }));
  }

  if (item.compatibleVehicles) {
    values.compatibleVehicles = item.compatibleVehicles;
  }

  return values;
};

export const toServicePayload = (data, image) => ({
  name: data.name,
  price: data.price,
  description: data.description || undefined,
  unit: data.unit?.trim() || undefined,
  perSide: toPerSide(data.suspensionType),
  // ส่งค่าว่างมา = เอาออกจากกลุ่ม เซิร์ฟเวอร์เก็บเป็น null
  groupName: data.groupName?.trim() || "",
  image,
  categoryId: data.categoryId,
});

// kind: { isUsedTire, isTire, lotTracked, isOilKit, hasSideChoice, compatibleVehicles }
// compatibleVehicles มาแยกเพราะไม่อยู่ในสคีมา ข้อมูลที่ผ่านตัวตรวจจึงไม่มีช่องนี้
// ไม่จำกัดสต็อกตั้งไม่ได้กับยางและชุดน้ำมัน (ต้องตรงกับ isUnlimitedStock ฝั่งเซิร์ฟเวอร์)
const unlimitedOf = (data, kind) =>
  !!data.unlimitedStock && !kind.isTire && !kind.isOilKit;

export const toPartPayload = (data, image, kind) => ({
  // ไม่มีรหัสอะไหล่ เซิร์ฟเวอร์ออกรหัส MT-0001 ให้ตอนบันทึก
  partNumber: data.autoPartNumber ? undefined : data.partNumber,
  autoPartNumber: !!data.autoPartNumber,
  brand: kind.isUsedTire ? "" : data.brand,
  name: kind.isUsedTire ? USED_TIRE_CATEGORY : data.name,
  costPrice: data.costPrice,
  sellingPrice: data.sellingPrice,
  unit: data.unit,
  // ยางที่นับเป็นล็อต สต็อกคิดจากผลรวมล็อตที่ฝั่งเซิร์ฟเวอร์
  stockQuantity: kind.lotTracked
    ? undefined
    : unlimitedOf(data, kind)
      ? 0
      : data.stockQuantity,
  // ชุดน้ำมันเตือนสต็อกที่ตัวเก็บน้ำมันแทน
  minStockLevel:
    kind.isOilKit || unlimitedOf(data, kind) ? 0 : data.minStockLevel,
  unlimitedStock: unlimitedOf(data, kind),
  // ส่งทั้งชุดทุกครั้ง เซิร์ฟเวอร์แทนที่ชุดเดิม ส่งว่าง = ลบรหัสแท้ทั้งหมด
  oemNumbers: (data.oemNumbers || [])
    .map(({ number }) => number?.trim())
    .filter(Boolean),
  oilSourceId: kind.isOilKit ? Number(data.oilSourceId) : null,
  oilLiters: kind.isOilKit ? Number(data.oilLiters) : null,
  attributes: kind.isTire
    ? {
        width: data.width,
        aspectRatio: data.aspectRatio,
        rimDiameter: data.rimDiameter,
        construction: data.construction || DEFAULT_TIRE_CONSTRUCTION,
      }
    : // เปลี่ยนไปหมวดที่ไม่มีช่องข้าง ค่าเดิมต้องไม่ติดไปด้วย
      { perSide: kind.hasSideChoice && toPerSide(data.suspensionType) },
  tireLots: kind.lotTracked
    ? (data.tireLots || []).map((lot) => ({
        dotCode: lot.dotCode,
        quantity: Number(lot.quantity) || 0,
      }))
    : undefined,
  compatibleVehicles: kind.compatibleVehicles,
  description: data.description || undefined,
  image,
  categoryId: data.categoryId,
});
