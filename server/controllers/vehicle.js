const prisma = require("../config/prisma");
const createError = require("../utils/createError");
const { pendingAlignmentsFor } = require("../utils/repairAlignment");

const DOC_NO_FIELDS = ["receiptNo", "jobNo", "deliveryNo", "quotationNo"];
const repairMatch = (search) => ({
  OR: [
    { customer: { name: { contains: search } } },
    ...DOC_NO_FIELDS.map((field) => ({ [field]: { contains: search } })),
  ],
});

exports.listVehicles = async (req, res) => {
  const { search } = req.query;

  let filter = {};

  if (search) {
    filter = {
      OR: [
        {
          vehicleModel: {
            OR: [
              { brand: { contains: search } },
              { model: { contains: search } },
            ],
          },
        },
        {
          licensePlate: {
            OR: [
              { plateNumber: { contains: search } },
              { province: { contains: search } },
            ],
          },
        },
        // ค้นจากชื่อลูกค้าและเลขเอกสารในบิลของรถคันนั้น
        // (ข้อมูลลูกค้าผูกกับบิลเป็นรายใบ ไม่ได้ผูกกับตัวรถ จึงต้องไล่ผ่านบิล)
        { repairs: { some: repairMatch(search) } },
      ],
    };
  }

  const vehicles = await prisma.vehicle.findMany({
    where: filter,
    include: {
      licensePlate: true,
      vehicleModel: true,
      ...(search
        ? {
            repairs: {
              where: repairMatch(search),
              select: {
                receiptNo: true,
                jobNo: true,
                deliveryNo: true,
                quotationNo: true,
                customer: { select: { name: true } },
              },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          }
        : {}),
    },
  });

  res.json(vehicles);
};

// ข้อมูลลูกค้าผูกกับบิลรายใบ ไม่ได้ผูกกับรถ จึงหยิบจากบิลล่าสุด
exports.lookupVehicleByPlate = async (req, res) => {
  const { plate, province, excludeRepairId } = req.query;

  if (!plate || !province) {
    return res.json(null);
  }

  // กำลังแก้บิลเดิมอยู่ บิลใบนั้นไม่นับเป็นครั้งที่เคยมา ไม่งั้นรถที่มาครั้งแรกจะขึ้นว่ามาแล้ว 1 ครั้ง
  const excludeId = Number(excludeRepairId) || null;
  // ใบเสนอราคาไม่นับเป็นครั้งที่มา รถยังไม่ได้เข้ามาซ่อมจริง ลูกค้าแค่ถามราคา
  const otherRepairs = {
    status: { notIn: ["ESTIMATE", "CANCELLED"] },
    ...(excludeId ? { id: { not: excludeId } } : {}),
  };

  const vehicle = await prisma.vehicle.findFirst({
    where: {
      licensePlate: { plateNumber: plate, province },
    },
    include: {
      licensePlate: true,
      vehicleModel: true,
      _count: { select: { repairs: { where: otherRepairs } } },
      repairs: {
        where: otherRepairs,
        select: {
          createdAt: true,
          mileage: true,
          customer: {
            select: { name: true, phoneNumber: true, address: true },
          },
          repairItems: {
            select: {
              itemName: true,
              part: { select: { name: true } },
              service: { select: { name: true } },
            },
            orderBy: { id: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  // ใบเสนอราคาที่ค้างของรถคันนี้ เปิดบิลใหม่ซ้ำจะได้รู้ว่ามีใบเดิมรอเริ่มซ่อมอยู่ (ไม่นับใบที่กำลังแก้)
  const openEstimates = vehicle
    ? await prisma.repair.findMany({
        where: {
          vehicleId: vehicle.id,
          status: "ESTIMATE",
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
        select: { id: true, createdAt: true, totalPrice: true },
        orderBy: { createdAt: "desc" },
      })
    : [];

  res.json(
    vehicle
      ? {
          ...vehicle,
          pendingAlignments: await pendingAlignmentsFor(
            prisma,
            vehicle.id,
            excludeId,
          ),
          openEstimates,
        }
      : null,
  );
};

exports.getVehicle = async (req, res) => {
  const { id } = req.params;

  const vehicle = await prisma.vehicle.findFirst({
    where: { id: Number(id) },
    include: {
      licensePlate: {
        select: {
          plateNumber: true,
          province: true,
        },
      },
      vehicleModel: true,
      repairs: {
        select: {
          id: true,
          createdAt: true,
          repairItems: true,
          customer: { select: { name: true } },
          totalPrice: true,
          status: true,
          // ป้ายมัดจำ/ชำระบางส่วนบนการ์ดประวัติการซ่อม (ดู depositBadgeOf ฝั่งหน้าเว็บ)
          depositAmount: true,
          depositPaidAt: true,
          depositRefundedAt: true,
          cancelledStatus: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!vehicle) {
    createError(404, "ไม่พบข้อมูลรถ");
  }

  res.json(vehicle);
};

// ฐานข้อมูลตั้ง onDelete: Restrict ไว้แล้ว แต่กันตรงนี้เพื่อให้ได้ข้อความที่อ่านรู้เรื่อง
exports.deleteVehicle = async (req, res) => {
  const { id } = req.params;

  const vehicle = await prisma.vehicle.findUnique({
    where: { id: Number(id) },
    include: { _count: { select: { repairs: true } } },
  });

  if (!vehicle) {
    createError(404, "ไม่พบข้อมูลรถ");
  }

  if (vehicle._count.repairs > 0) {
    createError(400, "ลบไม่ได้ เพราะรถคันนี้ยังมีประวัติการซ่อมอยู่");
  }

  await prisma.$transaction(async (tx) => {
    await tx.vehicle.delete({ where: { id: Number(id) } });

    // ทะเบียนผูกกับรถแบบหนึ่งต่อหนึ่ง ถ้าไม่ลบตามจะค้างเป็นแถวกำพร้าที่กันทะเบียนซ้ำโดยเปล่าประโยชน์
    if (vehicle.licensePlateId) {
      await tx.licensePlate.delete({ where: { id: vehicle.licensePlateId } });
    }
  });

  res.json({ message: "ลบรถเรียบร้อยแล้ว" });
};
