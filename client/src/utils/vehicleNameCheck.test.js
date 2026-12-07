import { describe, expect, it } from "vitest";
import { modelsInName, vehicleNameWarnings } from "@/utils/vehicleNameCheck";

const MODELS = [
  ["Ford", "Ranger"],
  ["Ford", "Everest"],
  ["Mazda", "BT-50"],
  ["Mazda", "BT-50 Pro"],
  ["Mazda", "2"],
  ["Toyota", "Corolla Altis"],
  ["Toyota", "Vios"],
  ["Toyota", "C-HR"],
  ["Toyota", "Vigo"],
  ["Mitsubishi", "Pajero"],
  ["Mitsubishi", "Pajero Sport"],
  ["Mitsubishi", "L200"],
  ["Honda", "Civic"],
  ["MG", "5"],
].map(([brand, model]) => ({ brand, model }));

const v = (brand, model) => ({ brand, model });
const warn = (name, list) => vehicleNameWarnings(name, list, MODELS);

describe("หารุ่นรถในชื่ออะไหล่", () => {
  it("ไม่สนขีดและช่องว่าง", () => {
    expect(
      modelsInName("ผ้าเบรก BT50 Pro", MODELS).map((m) => m.model),
    ).toEqual(["BT-50 Pro"]);
    expect(
      modelsInName("แม่ปั๊มเบรก L-200", MODELS).map((m) => m.model),
    ).toEqual(["L200"]);
  });
  it("รุ่นที่ยาวกว่าชนะ BT-50 Pro ไม่นับ BT-50", () => {
    expect(
      modelsInName("ลูกหมาก BT-50 Pro", MODELS).map((m) => m.model),
    ).toEqual(["BT-50 Pro"]);
  });
  it("ต้องเป็นคำเต็ม", () => {
    expect(modelsInName("น้ำมันเกียร์ SYNCHROMESH", MODELS)).toEqual([]);
    expect(modelsInName("บูช Ranger 2WD", MODELS).map((m) => m.model)).toEqual([
      "Ranger",
    ]);
  });
  it("เขียนแค่ท้ายของรุ่นหลายคำ", () => {
    expect(
      modelsInName("กรองอากาศ Vios, Altis", MODELS).map((m) => m.model),
    ).toEqual(["Vios", "Corolla Altis"]);
  });
});

describe("เตือนชื่อกับรุ่นรถไม่ตรงกัน", () => {
  it("ตรงกันไม่เตือน", () => {
    expect(
      warn("สกรูกันโคลง Vios, Altis", [
        v("Toyota", "Vios"),
        v("Toyota", "Corolla Altis"),
      ]),
    ).toEqual([]);
  });
  it("ชื่อเป็นยี่ห้อครอบคลุมทุกรุ่นของยี่ห้อนั้น", () => {
    expect(
      warn("ลูกหมาก Ford, Mazda", [v("Ford", "Ranger"), v("Mazda", "BT-50")]),
    ).toEqual([]);
  });
  it("ไม่ได้เลือกรุ่นเลย", () => {
    expect(warn("ยางหูแหนบหน้า Vigo", [])).toEqual(["ไม่ได้เลือกรุ่นรถ: Vigo"]);
    expect(warn("ลูกหมาก Vigo, Civic", [])).toEqual([
      "ไม่ได้เลือกรุ่นรถ: Vigo, Civic",
    ]);
    expect(warn("ลูกหมากปีกนก", [])).toEqual([]);
  });
  it("ชื่อมีรุ่นที่ไม่ได้เลือก", () => {
    expect(warn("ผ้าเบรก Vios, Civic", [v("Toyota", "Vios")])).toEqual([
      "ชื่อมี Civic แต่ไม่ได้เลือก",
    ]);
  });
  it("เลือกรุ่นที่ไม่อยู่ในชื่อ", () => {
    expect(
      warn("ลูกหมากแร็ค Ranger", [v("Ford", "Ranger"), v("Ford", "Everest")]),
    ).toEqual(["เลือก Everest แต่ไม่อยู่ในชื่อ"]);
    expect(
      warn("บูช BT-50 Pro, Ranger 4WD", [
        v("Mazda", "BT-50 Pro"),
        v("Ford", "Ranger"),
        v("Mazda", "2"),
      ]),
    ).toEqual(["เลือก 2 แต่ไม่อยู่ในชื่อ"]);
  });
  it("รุ่นตัวเลขเขียนติดยี่ห้อ", () => {
    expect(warn("ผ้าเบรกหน้า Mazda2(Gen1)", [v("Mazda", "2")])).toEqual([]);
    expect(warn("กรองแอร์ MG5", [v("MG", "5")])).toEqual([]);
  });
  it("Pajero ไม่นับเป็น Pajero Sport", () => {
    expect(
      warn("ผ้าเบรกหลัง Pajero", [v("Mitsubishi", "Pajero Sport")]),
    ).toEqual([
      "ชื่อมี Pajero แต่ไม่ได้เลือก",
      "เลือก Pajero Sport แต่ไม่อยู่ในชื่อ",
    ]);
  });
});
