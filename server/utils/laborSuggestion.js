// แนะนำค่าแรงจากบิลเก่าที่เปลี่ยนอะไหล่ช่วงล่างคล้ายกัน ค่าแรงร้านนี้คิดตามงานทั้งบิล ไม่ได้คิดต่อชิ้น
// จึงเทียบทั้งชุด (ชนิดอะไหล่กับจำนวน) แล้วให้ช่างเลือกเอง ข้อมูลน้อย ราคาชุดเดียวกันยังต่างกันได้มาก

const LABOR_PART_CATEGORIES = ["ช่วงล่าง", "โช้คอัพ"];
const MIN_SIMILARITY = 0.5;
const MAX_RESULTS = 5;

// ชื่ออะไหล่ช่วงล่างขึ้นต้นด้วยชนิดเสมอ (ต้องตรงกับ getPartType ฝั่งหน้าเว็บ)
const partTypeOf = (name) =>
  String(name || "")
    .trim()
    .split(/\s+/)[0] || "";

// [{ name, categoryName, quantity }] → { ชนิด: จำนวน }
const laborTypesOf = (lines) => {
  const types = {};
  for (const line of lines) {
    if (!LABOR_PART_CATEGORIES.includes(line.categoryName)) continue;
    const type = partTypeOf(line.name);
    if (!type) continue;
    types[type] = (types[type] || 0) + Number(line.quantity || 0);
  }
  return types;
};

// ผลรวมจำนวนที่ซ้อนกันหารด้วยผลรวมจำนวนที่มากกว่า 1 = ชุดเดียวกันทุกชิ้น
const similarityOf = (a, b) => {
  let shared = 0;
  let total = 0;
  for (const type of new Set([...Object.keys(a), ...Object.keys(b)])) {
    shared += Math.min(a[type] || 0, b[type] || 0);
    total += Math.max(a[type] || 0, b[type] || 0);
  }
  return total ? shared / total : 0;
};

// history: [{ repairId, date, brand, model, labor, types }]
const suggestLabor = ({ types, brand, model }, history) => {
  const empty = {
    min: null,
    max: null,
    sameModel: false,
    exact: false,
    bills: [],
  };
  if (!Object.keys(types).length) return empty;
  const similar = history
    .map((bill) => ({
      ...bill,
      similarity: similarityOf(types, bill.types),
      sameModel: !!model && bill.brand === brand && bill.model === model,
    }))
    .filter((bill) => bill.labor > 0 && bill.similarity >= MIN_SIMILARITY)
    .sort(
      (a, b) =>
        b.similarity - a.similarity || new Date(b.date) - new Date(a.date),
    );
  // แต่ละรุ่นยากง่ายต่างกัน รถรุ่นนี้มาก่อนเสมอ แล้วค่อยดูว่าอะไหล่ชุดเดียวกันไหม ใช้ชั้นแรกที่มีบิล
  const tiers = [
    { sameModel: true, exact: true },
    { sameModel: true, exact: false },
    { sameModel: false, exact: true },
    { sameModel: false, exact: false },
  ];
  for (const tier of tiers) {
    const bills = similar
      .filter(
        (bill) =>
          bill.sameModel === tier.sameModel &&
          (!tier.exact || bill.similarity === 1),
      )
      .slice(0, MAX_RESULTS);
    if (!bills.length) continue;
    const labors = bills.map((bill) => bill.labor);
    return {
      min: Math.min(...labors),
      max: Math.max(...labors),
      ...tier,
      bills,
    };
  }
  return empty;
};

module.exports = {
  LABOR_PART_CATEGORIES,
  laborTypesOf,
  similarityOf,
  suggestLabor,
};
