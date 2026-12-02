import { describe, expect, it } from "vitest";
import {
  collapseServiceFamilies,
  familyPriceRange,
} from "@/utils/serviceFamilies";
import {
  groupInventory,
  oilGroupOptions,
  sortForCategory,
  uniqSorted,
} from "@/utils/inventoryGroups";

const item = (name, category, extra = {}) => ({
  name,
  category: { name: category },
  ...extra,
});
const names = (groups) =>
  groups.map((g) => [g.name, g.items.map((i) => i.name)]);

describe("จัดกลุ่มรายการในคลัง", () => {
  it("บริการหลายแบบแยกหัวข้อตามกลุ่มต่อท้ายบริการอื่น ตัวพื้นฐานอยู่บนสุดของกลุ่ม", () => {
    const service = (name, sortOrder) =>
      item(name, "บริการ", {
        type: "service",
        sortOrder,
        groupName: ["ค่าแรง", "ปะยาง"].find((g) => name.startsWith(g)),
      });
    const items = [
      service("ค่าแรงเปลี่ยนผ้าเบรกหน้า", 1),
      service("ปะยาง (แผ่นใหญ่)", 2),
      service("ค่าแรง", 3),
      service("ถ่วงล้อ", 4),
      service("ปะยาง", 5),
    ];
    expect(
      names(groupInventory("บริการ", sortForCategory("บริการ", items))),
    ).toEqual([
      ["บริการ", ["ถ่วงล้อ"]],
      ["ค่าแรง", ["ค่าแรง", "ค่าแรงเปลี่ยนผ้าเบรกหน้า"]],
      ["ปะยาง", ["ปะยาง", "ปะยาง (แผ่นใหญ่)"]],
    ]);
    const all = groupInventory(
      "ทั้งหมด",
      [item("ผ้าเบรก", "เบรก", { type: "part" }), ...items],
      ["เบรก", "บริการ"],
    );
    expect(all.map((g) => g.name)).toEqual([
      "เบรก",
      "บริการ",
      "ค่าแรง",
      "ปะยาง",
    ]);
  });

  it("ตอนลงบิลรวมแต่ละกลุ่มเป็นการ์ดหลักใบเดียว กลุ่มที่มีแบบเดียวไม่รวม", () => {
    const service = (name, sortOrder, sellingPrice, groupName) =>
      item(name, "บริการ", {
        type: "service",
        sortOrder,
        sellingPrice,
        id: name,
        groupName,
      });
    const cards = collapseServiceFamilies([
      service("ปะยาง (แผ่นใหญ่)", 1, 200, "ปะยาง"),
      service("ถ่วงล้อ", 2, 100),
      service("ปะยาง", 3, 100, "ปะยาง"),
      // อยู่กลุ่มแต่มีรายการเดียว ไม่ต้องรวม
      service("ตั้งศูนย์", 4, 400, "ตั้งศูนย์"),
      // ชื่อขึ้นต้นเหมือนกันแต่ไม่ได้ตั้งกลุ่ม ไม่รวม
      service("ปะยางนอก", 5, 80),
    ]);
    expect(cards.map((c) => c.name)).toEqual([
      "ปะยาง",
      "ถ่วงล้อ",
      "ตั้งศูนย์",
      "ปะยางนอก",
    ]);
    expect(cards[0].members.map((m) => m.name)).toEqual([
      "ปะยาง",
      "ปะยาง (แผ่นใหญ่)",
    ]);
    expect(familyPriceRange(cards[0].members)).toEqual({ min: 100, max: 200 });
    expect(cards[2].type).toBe("service");
  });

  it("เบรกแยกหัวข้อตามประเภท เรียงตามตัวอักษรทั้งหัวข้อและรายการ สะกด เบรค ก็เข้ากลุ่ม", () => {
    const items = sortForCategory("เบรก", [
      item("สายเบรก", "เบรก"),
      item("ผ้าเบรกหน้า Vigo", "เบรก"),
      item("ก้ามเบรคหลัง", "เบรก"),
      item("ตะปูเบรก", "เบรก"),
      item("ผ้าเบรกหน้า Revo", "เบรก"),
      item("ผ้าเบรคหลัง", "เบรก"),
    ]);
    expect(names(groupInventory("เบรก", items))).toEqual([
      ["ก้ามเบรกหลัง", ["ก้ามเบรคหลัง"]],
      ["ตะปูเบรก", ["ตะปูเบรก"]],
      ["ผ้าเบรกหน้า", ["ผ้าเบรกหน้า Revo", "ผ้าเบรกหน้า Vigo"]],
      ["ผ้าเบรกหลัง", ["ผ้าเบรคหลัง"]],
      ["สายเบรก", ["สายเบรก"]],
    ]);
  });

  it("หมวดที่ไม่มีกฎเฉพาะ แบ่งหัวข้อตามคำไทยที่ขึ้นต้นชื่อ มีประเภทเดียวไม่ต้องมีหัวข้อ", () => {
    const items = sortForCategory("ระบบไฟฟ้า", [
      item("หลอดไฟเสียบเล็ก T10", "ระบบไฟฟ้า"),
      item("หลอดไฟP20D (12V65W)", "ระบบไฟฟ้า"),
      item("หลอดไฟ H4", "ระบบไฟฟ้า"),
    ]);
    expect(names(groupInventory("ระบบไฟฟ้า", items))).toEqual([
      ["หลอดไฟ", ["หลอดไฟ H4", "หลอดไฟP20D (12V65W)"]],
      ["หลอดไฟเสียบเล็ก", ["หลอดไฟเสียบเล็ก T10"]],
    ]);
    expect(
      groupInventory("ใบปัดน้ำฝน", [
        item("ใบปัดน้ำฝน 18 นิ้ว", "ใบปัดน้ำฝน"),
        item("ใบปัดน้ำฝน 21 นิ้ว", "ใบปัดน้ำฝน"),
      ]),
    ).toBeNull();
  });

  it("ยางในแบ่งตามขอบจากขนาดในชื่อ ไม่มีขอบไว้ท้าย", () => {
    const items = sortForCategory("ยางใน", [
      item("ยางในมอไซค์", "ยางใน"),
      item("ยางใน 750-16", "ยางใน"),
      item("ยางใน 600-14", "ยางใน"),
    ]);
    expect(groupInventory("ยางใน", items).map((g) => g.name)).toEqual([
      "ขอบ 14",
      "ขอบ 16",
      "ไม่ระบุขอบ",
    ]);
  });

  it("ทั้งหมด: เรียงตามแถบหมวด ไม่มีหมวดหมู่อยู่เหนือบริการ", () => {
    const items = [
      item("ตั้งศูนย์", "บริการ"),
      item("ส่วนลด", "บริการ"),
      item("GS 55", "แบตเตอรี่"),
    ];
    expect(
      groupInventory("ทั้งหมด", items, ["แบตเตอรี่", "บริการ"]).map(
        (g) => g.name,
      ),
    ).toEqual(["แบตเตอรี่", "ไม่มีหมวดหมู่", "บริการ"]);
  });

  it("หมวดที่ไม่มีหัวข้อย่อยคืน null และไม่โชว์รายการไม่มีหมวดหมู่", () => {
    expect(groupInventory("แบตเตอรี่", [])).toBeNull();
    expect(sortForCategory("บริการ", [item("ส่วนลด", "บริการ")])).toEqual([]);
  });

  it("ตัวเลือกน้ำมันเรียงขนาดก่อนแล้วตามชนิด", () => {
    expect(
      oilGroupOptions([
        item("น้ำกลั่น", "น้ำมัน"),
        item("(4L) น้ำมันเครื่อง", "น้ำมัน"),
        item("(1L) น้ำมันเครื่อง", "น้ำมัน"),
      ]),
    ).toEqual(["1L", "4L", "น้ำกลั่น"]);
  });

  it("ขนาดยางทศนิยมไว้ท้าย", () => {
    expect(uniqSorted(["7.00", "205", "195", "205"])).toEqual([
      "195",
      "205",
      "7.00",
    ]);
  });
});
