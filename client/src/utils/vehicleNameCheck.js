import { VEHICLE_INPUT_CATEGORIES } from "@/constants/categories";

const normalize = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/[\s\-_.]/g, "");

// คำท้ายรุ่นที่ใช้กับหลายรุ่น ย่อเหลือคำนี้แล้วไม่รู้ว่ารุ่นไหน ("Pajero Sport" ไม่ย่อเป็น "Sport")
const GENERIC_TAILS = new Set(["sport", "pro", "cab", "new", "plus", "cross"]);

// ชื่อรุ่นหลายคำ เขียนแค่ท้ายก็นับว่าตรง ("Altis" = "Corolla Altis")
const spellingsOf = (model) => {
  const words = String(model || "")
    .trim()
    .split(/\s+/);
  const spellings = [model];
  const tail = words.slice(1).join(" ");
  if (
    words.length > 1 &&
    normalize(tail).length >= 4 &&
    !GENERIC_TAILS.has(normalize(tail))
  ) {
    spellings.push(tail);
  }
  return spellings;
};

// "BT50" = "BT-50" = "bt 50" แต่ต้องเป็นคำเต็ม "2" ไม่ตรงกับ "2WD", "C-HR" ไม่ตรงกับ "SYNCHROMESH"
const patternOf = (text) => {
  const chars = [...normalize(text)].map((char) =>
    char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  return new RegExp(
    `(?<![a-z0-9])${chars.join("[\\s\\-_.]*")}(?![a-z0-9])`,
    "i",
  );
};

const mentions = (name, text) => !!text && patternOf(text).test(name);

// ตำแหน่งแรกที่ชื่อเอ่ยถึงรุ่นนี้ ใช้เรียงข้อความเตือนตามลำดับในชื่อ
const positionInName = (name, model) =>
  Math.min(
    ...spellingsOf(model).map((spelling) => {
      const index = String(name || "").search(patternOf(spelling));
      return index === -1 ? Infinity : index;
    }),
  );

const mentionsModel = (name, model) =>
  spellingsOf(model).some((spelling) => mentions(name, spelling));

// รุ่นที่ชื่อเอ่ยถึง ชื่อมี "BT-50 Pro" ไม่นับว่ามี "BT-50" ด้วย
// รุ่นสั้นกว่า 3 ตัว ("2", "3") ไม่หาในชื่อ ไปชนตัวเลขอื่นในชื่อง่าย
export const modelsInName = (name, vehicleModels) => {
  const found = vehicleModels.filter(
    (vehicle) =>
      normalize(vehicle.model).length >= 3 &&
      mentionsModel(name, vehicle.model),
  );
  return found
    .filter(
      (vehicle) =>
        !found.some(
          (other) =>
            other !== vehicle &&
            normalize(other.model) !== normalize(vehicle.model) &&
            normalize(other.model).includes(normalize(vehicle.model)),
        ),
    )
    .sort(
      (a, b) => positionInName(name, a.model) - positionInName(name, b.model),
    );
};

// ชื่อที่เขียนเป็นยี่ห้อ ("ลูกหมาก Ford, Mazda") ครอบคลุมทุกรุ่นของยี่ห้อนั้น
// รุ่นที่เป็นตัวเลขมักเขียนติดยี่ห้อ ("Mazda2", "MG5")
const nameCovers = (name, vehicle) =>
  mentionsModel(name, vehicle.model) ||
  mentions(name, vehicle.brand) ||
  mentions(name, `${vehicle.brand} ${vehicle.model}`);

export const checksVehicleName = (categoryName) =>
  VEHICLE_INPUT_CATEGORIES.includes(categoryName);

// { notListed: รุ่นที่ชื่อมีแต่ไม่ได้เลือก, notInName: รุ่นที่เลือกแต่ชื่อไม่มี, noneListed: ไม่ได้เลือกรุ่นเลย }
export const vehicleNameIssues = (name, compatibleVehicles, vehicleModels) => {
  const listed = (
    Array.isArray(compatibleVehicles) ? compatibleVehicles : []
  ).filter((vehicle) => vehicle?.brand && vehicle?.model);
  const isListed = (vehicle) =>
    listed.some(
      (entry) =>
        normalize(entry.brand) === normalize(vehicle.brand) &&
        normalize(entry.model) === normalize(vehicle.model),
    );
  const unique = (models) => [...new Set(models)];

  return {
    noneListed: listed.length === 0,
    notListed: unique(
      modelsInName(name, vehicleModels)
        .filter((vehicle) => !isListed(vehicle))
        .map((vehicle) => vehicle.model),
    ),
    notInName: unique(
      listed
        .filter((vehicle) => !nameCovers(name, vehicle))
        .map((vehicle) => vehicle.model),
    ),
  };
};

// ข้อความเตือน ไม่มีปัญหาคืนอาร์เรย์ว่าง
export const vehicleNameWarnings = (
  name,
  compatibleVehicles,
  vehicleModels,
) => {
  const { noneListed, notListed, notInName } = vehicleNameIssues(
    name,
    compatibleVehicles,
    vehicleModels,
  );
  if (noneListed) {
    return notListed.length
      ? [`ไม่ได้เลือกรุ่นรถ: ${notListed.join(", ")}`]
      : [];
  }
  return [
    notListed.length && `ชื่อมี ${notListed.join(", ")} แต่ไม่ได้เลือก`,
    notInName.length && `เลือก ${notInName.join(", ")} แต่ไม่อยู่ในชื่อ`,
  ].filter(Boolean);
};
