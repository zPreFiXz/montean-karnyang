const prisma = require("../config/prisma");
const createError = require("../utils/createError");
const { OIL_SOURCE_SELECT, withOilKitStock } = require("../utils/oilKit");
const { loadVehicleSorter } = require("../utils/vehicleOrder");
const { engineOilRangeOf } = require("../utils/engineOil");
const { filterGoneImages } = require("../utils/imageCache");
const {
  buildPartItemName,
  buildServiceItemName,
  oilUseItemNames,
} = require("../utils/repairItemName");

const mapServiceToInventoryItem = (service) => ({
  ...service,
  type: "service",
  partNumber: null,
  brand: null,
  costPrice: null,
  sellingPrice: service.price,
  unit: service.unit || null,
  stockQuantity: 0,
  minStockLevel: 0,
  // รูปเดียวกับอะไหล่ (attributes.perSide) หน้าเว็บจะได้ใช้ตัวเช็กฝั่งตัวเดียวกัน
  attributes: { perSide: !!service.perSide },
  compatibleVehicles: null,
  publicId: service.publicId || null,
  secureUrl: service.secureUrl || null,
  category: { name: service.category.name },
});

// ยางเปอร์เซ็นต์สภาพไม่เท่ากัน จึงบอกราคาที่เคยขายจริง ไม่นับใบเสนอราคาและราคา 0
const USED_TIRE_CATEGORY = "ยางเปอร์เซ็นต์";
const soldPriceStats = async (partIds) => {
  if (partIds.length === 0) return new Map();
  const rows = await prisma.repairItem.groupBy({
    by: ["partId", "unitPrice"],
    where: {
      partId: { in: partIds },
      unitPrice: { gt: 0 },
      repair: { status: { notIn: ["ESTIMATE", "CANCELLED"] } },
    },
    _sum: { quantity: true },
    orderBy: { unitPrice: "asc" },
  });
  const stats = new Map();
  for (const row of rows) {
    const entry = stats.get(row.partId) || { prices: [] };
    entry.prices.push({
      price: row.unitPrice,
      quantity: Number(row._sum.quantity) || 0,
    });
    stats.set(row.partId, entry);
  }
  for (const entry of stats.values()) {
    entry.range = {
      min: entry.prices[0].price,
      max: entry.prices[entry.prices.length - 1].price,
    };
  }
  return stats;
};
const usedTireIds = (parts) =>
  parts
    .filter((part) => part.category?.name === USED_TIRE_CATEGORY)
    .map((part) => part.id);

// เรียงไทย/อังกฤษ/ตัวเลขให้ถูกหลักภาษา (localeCompare เปล่าๆ เรียงสระนำภาษาไทยผิด)
const collator = new Intl.Collator("th", {
  numeric: true,
  sensitivity: "base",
});

const bySize = (a, b, key) => {
  const x = Number(a.attributes?.[key]);
  const y = Number(b.attributes?.[key]);
  if (Number.isNaN(x) && Number.isNaN(y)) return 0;
  if (Number.isNaN(x)) return 1;
  if (Number.isNaN(y)) return -1;
  return x - y;
};

const compareInventory = (a, b) =>
  collator.compare(a.brand || "", b.brand || "") ||
  bySize(a, b, "width") ||
  bySize(a, b, "aspectRatio") ||
  bySize(a, b, "rimDiameter") ||
  collator.compare(a.name || "", b.name || "");

exports.listInventory = async (req, res) => {
  const { category, search, width, aspectRatio, rimDiameter, brand } =
    req.query;

  let partFilter = {};
  let serviceFilter = {};

  if (category && search) {
    partFilter = {
      AND: [
        { category: { name: category } },
        {
          OR: [
            { partNumber: { contains: search } },
            { name: { contains: search } },
            { brand: { contains: search } },
            { oemNumbers: { some: { number: { contains: search } } } },
          ],
        },
      ],
    };
    serviceFilter = {
      AND: [{ category: { name: category } }, { name: { contains: search } }],
    };
  } else if (category) {
    partFilter.category = { name: category };
    serviceFilter.category = { name: category };
  } else if (search) {
    // ค้นด้วยรหัสแท้ได้ด้วย ลูกค้าหรือร้านอะไหล่มักบอกเป็นรหัสศูนย์
    partFilter.OR = [
      { name: { contains: search } },
      { brand: { contains: search } },
      { partNumber: { contains: search } },
      { oemNumbers: { some: { number: { contains: search } } } },
    ];
    serviceFilter.name = { contains: search };
  }
  if (brand) {
    partFilter.brand = { contains: brand };
  }

  const [parts, services] = await Promise.all([
    prisma.part.findMany({
      where: partFilter,
      include: {
        category: true,
        tireLots: { orderBy: { createdAt: "asc" } },
        oilSource: OIL_SOURCE_SELECT,
        oemNumbers: { select: { number: true }, orderBy: { id: "asc" } },
      },
    }),
    prisma.service.findMany({
      where: serviceFilter,
      include: { category: true },
    }),
  ]);

  const matches = (value, q) => {
    if (q === undefined || q === null || q === "") return true;
    if (value === undefined || value === null) return false;
    return String(value).toLowerCase() === String(q).toLowerCase();
  };

  const filteredParts = parts.filter((p) => {
    const ts = p.attributes || {};
    return (
      matches(ts.width, width) &&
      matches(ts.aspectRatio, aspectRatio) &&
      matches(ts.rimDiameter, rimDiameter)
    );
  });

  const [priceStats, sortVehicles] = await Promise.all([
    soldPriceStats(usedTireIds(filteredParts)),
    loadVehicleSorter(),
  ]);

  const inventory = [
    ...filteredParts.map(withOilKitStock).map((item) => ({
      ...item,
      compatibleVehicles: sortVehicles(item.compatibleVehicles),
      type: "part",
      category: { name: item.category.name },
      soldPriceRange: priceStats.get(item.id)?.range || null,
      soldPrices: priceStats.get(item.id)?.prices || null,
    })),
    ...services.map(mapServiceToInventoryItem),
  ].sort(compareInventory);

  res.json(inventory);
};

exports.getInventory = async (req, res) => {
  const { id } = req.params;
  const { type } = req.query;

  if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
    createError(400, "รหัสไม่ถูกต้อง");
  }

  let inventory = null;

  if (type === "part") {
    inventory = await prisma.part.findUnique({
      where: { id: Number(id) },
      include: {
        category: true,
        tireLots: { orderBy: { createdAt: "asc" } },
        oilSource: OIL_SOURCE_SELECT,
        oemNumbers: { select: { number: true }, orderBy: { id: "asc" } },
      },
    });

    if (inventory) {
      const [priceStats, sortVehicles] = await Promise.all([
        soldPriceStats(usedTireIds([inventory])),
        loadVehicleSorter(),
      ]);
      // ต้องคิดสต็อกชุดน้ำมันเหมือนหน้ารายการ ไม่งั้นหน้าต่างที่เปิดหลังแก้จะขึ้นจำนวนในฐานข้อมูลแทน
      inventory = {
        ...withOilKitStock(inventory),
        compatibleVehicles: sortVehicles(inventory.compatibleVehicles),
        type: "part",
        category: { name: inventory.category.name },
        soldPriceRange: priceStats.get(inventory.id)?.range || null,
        soldPrices: priceStats.get(inventory.id)?.prices || null,
      };
    }
  } else if (type === "service") {
    const service = await prisma.service.findUnique({
      where: { id: Number(id) },
      include: { category: true },
    });

    if (service) {
      inventory = mapServiceToInventoryItem(service);
    }
  }

  res.json(inventory);
};

// รวมบรรทัดของบิลเดียวกัน (ยางซ้าย-ขวาอยู่คนละบรรทัด)
exports.listInventoryRepairs = async (req, res) => {
  const { type, id } = req.params;
  const itemId = Number(id);

  if (!Number.isInteger(itemId) || itemId <= 0) {
    createError(400, "รหัสไม่ถูกต้อง");
  }
  if (type !== "part" && type !== "service") {
    createError(400, "ชนิดรายการไม่ถูกต้อง");
  }

  // ชื่อที่ระบบใส่ให้ตอนเพิ่มลงบิล ชื่ออื่นคือชื่อที่พิมพ์เอง หน้าเว็บแสดงเฉพาะชื่อพวกนั้น
  const part =
    type === "part"
      ? await prisma.part.findUnique({
          where: { id: itemId },
          include: { category: true },
        })
      : null;
  const systemNames =
    type === "service"
      ? [
          buildServiceItemName(
            await prisma.service.findUnique({ where: { id: itemId } }),
          ),
        ]
      : [buildPartItemName(part), ...oilUseItemNames(part)];
  // บิลเก่ามีขนาดขวดในชื่อ เช่น "VALVOLINE (1L) น้ำมันเครื่อง ..."
  const isTypedName = (name) =>
    !!name &&
    !systemNames.includes(name) &&
    !systemNames.includes(name.replace(/ \(\d+(\.\d+)?L\)/, ""));

  const items = await prisma.repairItem.findMany({
    // บิลที่ยกเลิกคืนของเข้าคลังไปแล้ว ไม่นับว่าใช้ไป
    where: {
      ...(type === "service" ? { serviceId: itemId } : { partId: itemId }),
      repair: { status: { not: "CANCELLED" } },
    },
    select: {
      quantity: true,
      unitPrice: true,
      itemName: true,
      repair: {
        include: {
          customer: { select: { name: true } },
          repairItems: { select: { itemName: true, partId: true } },
          vehicle: {
            include: {
              licensePlate: {
                select: { plateNumber: true, province: true },
              },
              vehicleModel: { select: { brand: true, model: true } },
            },
          },
        },
      },
    },
    orderBy: { repair: { createdAt: "desc" } },
  });

  const byRepair = new Map();
  for (const item of items) {
    const current = byRepair.get(item.repair.id);
    if (current) {
      current.quantity += Number(item.quantity);
      current.total += Number(item.quantity) * item.unitPrice;
      if (
        isTypedName(item.itemName) &&
        !current.itemNames.includes(item.itemName)
      ) {
        current.itemNames.push(item.itemName);
      }
    } else {
      byRepair.set(item.repair.id, {
        repair: item.repair,
        quantity: Number(item.quantity),
        total: Number(item.quantity) * item.unitPrice,
        itemNames: isTypedName(item.itemName) ? [item.itemName] : [],
      });
    }
  }

  res.json([...byRepair.values()]);
};

// ไม่มีรายการตั้งต้นในโค้ด หน่วยที่พิมพ์เพิ่มจะโผล่ให้เลือกครั้งต่อไปเอง เรียงตามที่ใช้บ่อย
exports.listUnits = async (req, res) => {
  const [parts, services, partLines, serviceLines, groups] = await Promise.all([
    prisma.part.groupBy({ by: ["unit"], _count: { _all: true } }),
    prisma.service.groupBy({
      by: ["unit"],
      where: { unit: { not: null } },
      _count: { _all: true },
    }),
    prisma.repairItem.groupBy({
      by: ["itemUnit"],
      where: { itemUnit: { not: null }, service: { name: "อะไหล่อื่นๆ" } },
      _count: { _all: true },
    }),
    prisma.repairItem.groupBy({
      by: ["itemUnit"],
      where: {
        itemUnit: { not: null },
        serviceId: { not: null },
        service: { name: { not: "อะไหล่อื่นๆ" } },
      },
      _count: { _all: true },
    }),
    // กลุ่มบริการที่ตั้งไว้แล้ว ให้ช่องกลุ่มในฟอร์มบริการเลือกได้ ไม่ต้องพิมพ์ซ้ำจนสะกดไม่ตรงกัน
    prisma.service.groupBy({
      by: ["groupName"],
      where: { groupName: { not: null } },
      _count: { _all: true },
    }),
  ]);

  const rank = (...sources) => {
    const counts = new Map();
    for (const [rows, field] of sources) {
      for (const row of rows) {
        const name = String(row[field] || "").trim();
        if (name) counts.set(name, (counts.get(name) || 0) + row._count._all);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0]))
      .map(([name]) => name);
  };

  res.json({
    partUnits: rank([parts, "unit"], [partLines, "itemUnit"]),
    serviceUnits: rank([services, "unit"], [serviceLines, "itemUnit"]),
    serviceGroups: rank([groups, "groupName"]),
  });
};

const sameText = (a, b) =>
  String(a || "")
    .trim()
    .toLowerCase() ===
  String(b || "")
    .trim()
    .toLowerCase();

// อะไหล่ที่เคยลงบิลกับรถรุ่นที่ยังไม่อยู่ใน "รุ่นรถที่ใส่ได้" ให้พนักงานไปเพิ่มรุ่นและชื่อเอง
// เฉพาะอะไหล่ที่ระบุรุ่นรถไว้แล้ว ของที่ใส่ได้ทุกรุ่น (ไม่ระบุรุ่น) ไม่ต้องตรวจ
// ใบเสนอราคาไม่นับ ยังไม่ได้ใส่จริง เพิ่มรุ่นนั้นแล้วแถวหายเอง
exports.listVehicleSuggestions = async (req, res) => {
  const items = await prisma.repairItem.findMany({
    where: {
      partId: { not: null },
      repair: {
        status: { notIn: ["ESTIMATE", "CANCELLED"] },
        vehicleId: { not: null },
      },
    },
    select: {
      partId: true,
      repairId: true,
      part: { select: { compatibleVehicles: true } },
      repair: {
        select: {
          createdAt: true,
          vehicle: {
            select: { vehicleModel: { select: { brand: true, model: true } } },
          },
        },
      },
    },
  });

  const byKey = new Map();
  for (const item of items) {
    const compatible = item.part?.compatibleVehicles;
    const vehicle = item.repair.vehicle?.vehicleModel;
    if (!Array.isArray(compatible) || compatible.length === 0 || !vehicle) {
      continue;
    }
    const listed = compatible.some(
      (entry) =>
        sameText(entry?.brand, vehicle.brand) &&
        sameText(entry?.model, vehicle.model),
    );
    if (listed) continue;

    const key = `${item.partId}|${vehicle.brand}|${vehicle.model}`;
    const entry = byKey.get(key) || {
      partId: item.partId,
      brand: vehicle.brand,
      model: vehicle.model,
      repairIds: new Set(),
      lastUsedAt: item.repair.createdAt,
    };
    entry.repairIds.add(item.repairId);
    if (item.repair.createdAt > entry.lastUsedAt) {
      entry.lastUsedAt = item.repair.createdAt;
    }
    byKey.set(key, entry);
  }

  res.json(
    [...byKey.values()]
      .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
      .map(({ repairIds, ...entry }) => ({
        ...entry,
        repairCount: repairIds.size,
      })),
  );
};

// อะไหล่/บริการที่รูปถูกลบออกจาก Cloudinary แล้ว ต้องเลือกรูปใหม่ [{ type, id }]
// GET /inventory/broken-images
exports.listBrokenImages = async (req, res) => {
  const [parts, services] = await Promise.all([
    prisma.part.findMany({
      where: { secureUrl: { not: null } },
      select: { id: true, secureUrl: true },
    }),
    prisma.service.findMany({
      where: { secureUrl: { not: null } },
      select: { id: true, secureUrl: true },
    }),
  ]);
  const gone = await filterGoneImages([
    ...parts.map((part) => ({ ...part, type: "part" })),
    ...services.map((service) => ({ ...service, type: "service" })),
  ]);
  res.json(gone.map(({ type, id }) => ({ type, id })));
};

// ลิตรน้ำมันเครื่องที่รถรุ่นนี้เคยใช้ต่อบิล (ช่วงต่ำสุด-สูงสุด) แนะนำตอนเลือกน้ำมันลงบิล
// GET /inventory/oil-usage?brand=&model=
exports.getOilUsage = async (req, res) => {
  const brand = String(req.query.brand || "").trim();
  const model = String(req.query.model || "").trim();
  if (!brand || !model) {
    return res.json({ min: null, max: null, billCount: 0 });
  }

  const items = await prisma.repairItem.findMany({
    where: {
      repair: {
        status: { notIn: ["ESTIMATE", "CANCELLED"] },
        vehicle: { vehicleModel: { brand, model } },
      },
      // คัดกว้างๆ ในฐานข้อมูลก่อน ส่วนที่ไม่ใช่ตัวน้ำมันตัดใน engineOilLitersOf
      OR: [
        { itemName: { contains: "น้ำมันเครื่อง" } },
        { part: { name: { contains: "น้ำมันเครื่อง" } } },
        { part: { oilLiters: { not: null } } },
      ],
    },
    select: {
      repairId: true,
      itemName: true,
      itemUnit: true,
      quantity: true,
      serviceId: true,
      part: { select: { name: true, unit: true, oilLiters: true } },
    },
  });

  res.json(engineOilRangeOf(items));
};
