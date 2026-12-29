const prisma = require("../config/prisma");
const createError = require("../utils/createError");
const {
  LABOR_PART_CATEGORIES,
  laborTypesOf,
  suggestLabor,
} = require("../utils/laborSuggestion");
const { OIL_SOURCE_SELECT, withOilKitStock } = require("../utils/oilKit");
const { buildReceiptHtml, buildJobSheetHtml } = require("../utils/receiptHtml");
const { printReceipt, htmlToImages } = require("../utils/printReceipt");
const {
  assignRepairDocumentNo,
  releaseRepairDocumentNo,
  releaseReceiptNo,
  docNosSkippedOnDelete,
} = require("../utils/documentNumber");
const {
  resolveVehicleForNewBill,
  resolveVehicleForEdit,
  removeOrphanVehicle,
} = require("../utils/repairVehicle");
const {
  resolveCustomer,
  removeOrphanCustomer,
} = require("../utils/repairCustomer");
const {
  checkAlignmentRedeems,
  checkRedeemsOnConfirm,
  pendingAlignmentsFor,
} = require("../utils/repairAlignment");
const {
  restoreTireLotsFromSoldLots,
  moveStock,
  restoreStockForRepair,
  deductStockForRepair,
  createRepairItemsAndDecrementStock,
} = require("../utils/repairStock");
const {
  TAX_STATUSES,
  activeTaxInvoice,
  latestTaxInvoice,
  taxInvoiceView,
  syncTaxInvoice,
  cancelActiveTaxInvoice,
  ensureTaxInvoice,
  issueTaxInvoiceOnPaid,
  taxInvoiceForView,
} = require("../utils/taxInvoice");
const { getVatSetting, vatAppliesTo } = require("../utils/vat");

// บิลที่ยังไม่ปิด ใช้ในหน้าหลัก สถานะการซ่อม และหน้าเครดิต
const OPEN_STATUSES = ["ESTIMATE", "IN_PROGRESS", "COMPLETED", "CREDIT"];

// from/to (ISO) = บิลที่ยังไม่ปิด และบิลที่มีเงินเข้าออกในช่วงนั้น (ชำระ รับมัดจำ คืนมัดจำ)
// ไม่ส่งบิลทั้งร้าน เดิมส่งทุกบิลทุกครั้ง ข้อมูลโตปีละพันบิลจนหน้าโหลดช้าในวง Wi-Fi
// (ช่วงเงินต้องตรงกับ salesEntriesOf ฝั่งหน้าเว็บ)
const repairListWhere = (query) => {
  if (!query.from && !query.to) return {};
  const from = new Date(query.from);
  const to = new Date(query.to);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    createError(400, "ช่วงเวลาไม่ถูกต้อง");
  }
  const range = { gte: from, lte: to };
  return {
    OR: [
      ...(query.open === "0" ? [] : [{ status: { in: OPEN_STATUSES } }]),
      { paidAt: range },
      { depositPaidAt: range },
      { depositRefundedAt: range },
    ],
  };
};

exports.listRepairs = async (req, res) => {
  const repairs = await prisma.repair.findMany({
    where: repairListWhere(req.query),
    include: {
      customer: {
        select: {
          name: true,
          organizationType: true,
        },
      },
      // ชื่อรายการใช้ตั้งหัวการ์ดของบิลที่ไม่ผูกรถ (ดู getRepairTitle ฝั่งหน้าเว็บ)
      // หมวดใช้ติดป้ายบิลงานซ่อมที่มีอะไหล่ช่วงล่าง (ควรเปิดเป็นเช็กช่วงล่าง)
      repairItems: {
        select: {
          itemName: true,
          partId: true,
          part: { select: { category: { select: { name: true } } } },
        },
      },
      // ลูกค้าถือใบกำกับภาษีเลข IV มาถาม ค้นจากเลขนั้นได้ รวมใบที่ยกเลิกไปแล้ว
      taxInvoices: { select: { number: true } },
      vehicle: {
        include: {
          licensePlate: {
            select: {
              plateNumber: true,
              province: true,
            },
          },
          vehicleModel: {
            select: {
              brand: true,
              model: true,
            },
          },
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  res.json(repairs);
};

// เลขเอกสารของเดือนหนึ่งเรียงครบตั้งแต่ 0001 ถึงเลขล่าสุดที่ออก เลขที่ไม่มีเอกสารคือบิลที่ถูกลบไปแล้ว
const DOC_NO_FIELDS = {
  RE: "receiptNo",
  JO: "jobNo",
  DO: "deliveryNo",
  QT: "quotationNo",
};
const DOC_NO_PREFIXES = [...Object.keys(DOC_NO_FIELDS), "BL"];

exports.listDocumentNumbers = async (req, res) => {
  const prefix = String(req.query.prefix || "");
  const period = String(req.query.period || "");
  if (!DOC_NO_PREFIXES.includes(prefix) || !/^\d{4}$/.test(period)) {
    createError(400, "ประเภทเอกสารหรือเดือนไม่ถูกต้อง");
  }

  const start = `${prefix}-${period}-`;
  const counter = await prisma.documentCounter.findUnique({
    where: { prefix_period: { prefix, period } },
  });

  const docs =
    prefix === "BL"
      ? (
          await prisma.billingNote.findMany({
            where: { number: { startsWith: start } },
            select: {
              number: true,
              createdAt: true,
              customer: {
                select: { id: true, name: true, organizationType: true },
              },
            },
          })
        ).map((note) => ({ no: note.number, billingNote: note }))
      : (
          await prisma.repair.findMany({
            where: { [DOC_NO_FIELDS[prefix]]: { startsWith: start } },
            include: {
              customer: { select: { name: true, organizationType: true } },
              repairItems: {
                select: {
                  itemName: true,
                  partId: true,
                  part: { select: { category: { select: { name: true } } } },
                },
              },
              vehicle: {
                include: {
                  licensePlate: {
                    select: { plateNumber: true, province: true },
                  },
                  vehicleModel: { select: { brand: true, model: true } },
                },
              },
            },
          })
        ).map((repair) => ({ no: repair[DOC_NO_FIELDS[prefix]], repair }));

  const bySeq = new Map(
    docs.map((doc) => [Number(doc.no.slice(start.length)), doc]),
  );
  const lastNo = Math.max(counter?.lastNo || 0, ...bySeq.keys(), 0);
  const entries = Array.from({ length: lastNo }, (_, index) => {
    const seq = index + 1;
    const no = `${start}${String(seq).padStart(4, "0")}`;
    return bySeq.get(seq) || { no, missing: true };
  });

  res.json({ prefix, period, lastNo, entries });
};

// ธนาคารที่เคยรับเช็ค ไว้เป็นตัวเลือกตอนกรอก ใช้บ่อยขึ้นก่อน ชื่อจะได้สะกดตรงกันทุกบิล
exports.listChequeBanks = async (req, res) => {
  const rows = await prisma.repair.groupBy({
    by: ["chequeBank"],
    where: { chequeBank: { not: null } },
    _count: { _all: true },
  });
  const collator = new Intl.Collator("th");
  res.json(
    rows
      .filter((row) => String(row.chequeBank || "").trim())
      .sort(
        (a, b) =>
          b._count._all - a._count._all ||
          collator.compare(a.chequeBank, b.chequeBank),
      )
      .map((row) => row.chequeBank),
  );
};

exports.getRepair = async (req, res) => {
  const { id } = req.params;

  const repair = await prisma.repair.findUnique({
    where: { id: Number(id) },
    include: {
      vehicle: {
        include: {
          licensePlate: {
            select: {
              plateNumber: true,
              province: true,
            },
          },
          vehicleModel: {
            select: {
              brand: true,
              model: true,
            },
          },
        },
      },
      customer: true,
      user: {
        select: {
          name: true,
        },
      },
      repairItems: {
        include: {
          part: {
            include: {
              category: true,
              oilSource: OIL_SOURCE_SELECT,
            },
          },
          service: {
            include: {
              category: true,
            },
          },
          alignmentFromRepair: {
            select: { id: true, receiptNo: true, createdAt: true },
          },
        },
      },
      // สิทธิ์ตั้งศูนย์ที่ค้างในบิลนี้ ถูกใช้ไปในบิลไหนแล้ว
      alignmentRedeems: {
        where: { repair: { status: { notIn: ["CANCELLED", "ESTIMATE"] } } },
        select: {
          repair: { select: { id: true, receiptNo: true, createdAt: true } },
        },
      },
    },
  });

  if (!repair) {
    createError(404, "ไม่พบงานซ่อม");
  }

  res.json({
    ...repair,
    // ชุดน้ำมันบอกสต็อกเป็นจำนวนชุด หน้าแก้ไขบิลจะได้กันเบิกเกินของจริง
    repairItems: repair.repairItems.map((item) =>
      item.part ? { ...item, part: withOilKitStock(item.part) } : item,
    ),
    docNosSkippedOnDelete: await docNosSkippedOnDelete(prisma, repair),
    taxInvoice: await taxInvoiceForView(prisma, repair),
    // บิลที่ออกใบกำกับภาษีแล้วลบไม่ได้ ต้องยกเลิกแทน
    hasTaxInvoice:
      (await prisma.taxInvoice.count({ where: { repairId: repair.id } })) > 0,
    // ส่งไปพร้อมหน้าแก้บิล แถวสิทธิ์ตั้งศูนย์จะขึ้นได้ตั้งแต่เฟรมแรก ไม่ต้องรอค้นทะเบียน
    pendingAlignments: await pendingAlignmentsFor(
      prisma,
      repair.vehicleId,
      repair.id,
    ),
  });
};

exports.createRepair = async (req, res) => {
  const {
    name,
    address,
    taxId,
    branchCode,
    phoneNumber,
    brand,
    model,
    plate,
    province,
    fleetNo,
    description,
    mileage,
    totalPrice,
    type,
    paymentMethod,
    noVehicle,
    repairItems,
  } = req.body;
  const fleet = fleetNo?.trim() || null;

  const isSale = type === "SALE";
  const skipVehicle = isSale || !!noVehicle;

  // เปิดบิลไว้ก่อนแล้วค่อยเพิ่มรายการได้เฉพาะงานที่มีรถ บิลขายรับเงินทันที บิลไม่มีรถไม่มีอะไรให้ระบุ
  if (skipVehicle && !repairItems?.length) {
    createError(400, "กรุณาเพิ่มอย่างน้อย 1 รายการ");
  }

  // บิลเครดิตใหม่ หน้าเว็บพาไปกองเครดิตของประเภทลูกค้า (หน่วยงาน ร้านค้า หรือลูกค้าทั่วไป)
  let organizationType = null;

  await prisma.$transaction(async (tx) => {
    const vehicle = skipVehicle
      ? null
      : await resolveVehicleForNewBill(tx, {
          brand,
          model,
          plate,
          province,
          fleet,
        });

    const customer = await resolveCustomer(tx, {
      name,
      address,
      taxId,
      branchCode,
      phoneNumber,
    });
    organizationType = customer?.organizationType ?? null;

    // ขายหน้าร้านบันทึกจบในครั้งเดียว ยกเว้นเลือกเครดิต บิลไปพักที่สถานะเครดิต ยอดยังไม่เข้ารายงาน
    // ชำระทีหลัง (ลูกค้าไปเอาเงินแป๊บเดียว) พักไว้ที่ซ่อมเสร็จสิ้นแบบงานซ่อมที่รอจ่าย ไม่ออกเลขใบส่งของ
    const isCreditSale = isSale && paymentMethod === "CREDIT";
    const isPayLaterSale = isSale && paymentMethod === "PAY_LATER";
    const paidNow =
      isSale && !isCreditSale && !isPayLaterSale ? new Date() : null;

    const repair = await tx.repair.create({
      data: {
        description: description || null,
        mileage: mileage ?? null,
        totalPrice,
        type,
        ...(isCreditSale
          ? { status: "CREDIT", completedAt: new Date() }
          : isPayLaterSale
            ? { status: "COMPLETED", completedAt: new Date() }
            : isSale
              ? {
                  status: "PAID",
                  completedAt: paidNow,
                  paidAt: paidNow,
                  paymentMethod: paymentMethod || "CASH",
                }
              : {}),
        user: { connect: { id: req.user.id } },
        ...(vehicle ? { vehicle: { connect: { id: vehicle.id } } } : {}),
        ...(customer ? { customer: { connect: { id: customer.id } } } : {}),
      },
    });

    if (repairItems?.length) {
      await checkAlignmentRedeems(tx, repairItems, vehicle?.id, repair.id);
      await createRepairItemsAndDecrementStock(tx, repair.id, repairItems);
    }

    await assignRepairDocumentNo(tx, repair.id);
    await issueTaxInvoiceOnPaid(tx, repair.id);
  });

  res.json({ message: "สร้างงานซ่อมเรียบร้อยแล้ว", organizationType });
};

exports.updateRepair = async (req, res) => {
  const { id } = req.params;
  const {
    name,
    address,
    taxId,
    branchCode,
    phoneNumber,
    brand,
    model,
    plate,
    province,
    fleetNo,
    description,
    mileage,
    totalPrice,
    type,
    paymentMethod,
    noVehicle,
    repairItems,
  } = req.body;
  const fleet = fleetNo?.trim() || null;

  const isSale = type === "SALE";
  const skipVehicle = isSale || !!noVehicle;

  await prisma.$transaction(async (tx) => {
    const currentRepair = await tx.repair.findUnique({
      where: { id: Number(id) },
      select: {
        vehicleId: true,
        status: true,
        depositAmount: true,
        customer: {
          select: {
            id: true,
            name: true,
            phoneNumber: true,
            address: true,
            taxId: true,
            branchCode: true,
          },
        },
      },
    });

    if (currentRepair?.status === "CANCELLED") {
      createError(400, CANNOT_EDIT_CANCELLED);
    }
    // บิลว่างมีได้เฉพาะงานที่ยังไม่ปิด ปิดงานแล้วมีเลขเอกสารและยอดเงินผูกอยู่
    if (
      !repairItems?.length &&
      (skipVehicle ||
        !["ESTIMATE", "IN_PROGRESS"].includes(currentRepair?.status))
    ) {
      createError(400, "กรุณาเพิ่มอย่างน้อย 1 รายการ");
    }
    if (currentRepair?.depositAmount > Number(totalPrice)) {
      createError(
        400,
        "ยอดบิลน้อยกว่าเงินที่รับไว้แล้ว กรุณาแก้จำนวนเงินที่รับไว้ก่อน",
      );
    }

    const vehicle = skipVehicle
      ? null
      : await resolveVehicleForEdit(
          tx,
          { brand, model, plate, province, fleet },
          currentRepair.vehicleId,
        );

    const customer = await resolveCustomer(
      tx,
      { name, address, taxId, branchCode, phoneNumber },
      currentRepair.customer,
    );

    // ใบเสนอราคายังไม่เคยตัดสต็อก ไม่มีอะไรให้คืนและไม่ต้องตัดใหม่
    const isEstimate = currentRepair.status === "ESTIMATE";

    const existingItems = await tx.repairItem.findMany({
      where: { repairId: Number(id) },
      include: {
        part: { select: { name: true, oilSourceId: true, oilLiters: true } },
      },
    });

    if (!isEstimate) {
      for (const item of existingItems) {
        if (item.partId) {
          await moveStock(
            tx,
            item.part,
            item.partId,
            item.quantity,
            "increment",
          );
          await restoreTireLotsFromSoldLots(tx, item.partId, item.soldLots);
        }
      }
    }

    await tx.repairItem.deleteMany({ where: { repairId: Number(id) } });

    if (repairItems?.length) {
      await checkAlignmentRedeems(tx, repairItems, vehicle?.id, Number(id));
      await createRepairItemsAndDecrementStock(
        tx,
        Number(id),
        repairItems,
        !isEstimate,
      );
    }

    await tx.repair.update({
      where: { id: Number(id) },
      data: {
        description: description || null,
        mileage: mileage ?? null,
        totalPrice,
        type,
        // บิลขาย: เลือกวิธีจ่ายให้บิลเครดิตหรือบิลรอชำระ = รับเงิน, เลือกเครดิต/ชำระทีหลังให้บิลที่จ่ายแล้ว = แก้ที่บันทึกผิด
        ...(isSale && paymentMethod
          ? paymentMethod === "CREDIT"
            ? { status: "CREDIT", paidAt: null, paymentMethod: null }
            : paymentMethod === "PAY_LATER"
              ? { status: "COMPLETED", paidAt: null, paymentMethod: null }
              : {
                  paymentMethod,
                  ...(["CREDIT", "COMPLETED"].includes(currentRepair.status)
                    ? { status: "PAID", paidAt: new Date() }
                    : {}),
                }
          : {}),
        ...(vehicle
          ? { vehicle: { connect: { id: vehicle.id } } }
          : { vehicle: { disconnect: true } }),
        ...(customer
          ? { customer: { connect: { id: customer.id } } }
          : { customer: { disconnect: true } }),
      },
    });

    if (currentRepair.vehicleId !== vehicle?.id) {
      await removeOrphanVehicle(tx, currentRepair.vehicleId);
    }
    if (currentRepair.customer && currentRepair.customer.id !== customer?.id) {
      await removeOrphanCustomer(tx, currentRepair.customer.id);
    }
    await assignRepairDocumentNo(tx, Number(id));
    await syncTaxInvoice(tx, Number(id));
    if (currentRepair.status !== "PAID") {
      await issueTaxInvoiceOnPaid(tx, Number(id));
    }
  });

  res.json({ message: "แก้ไขงานซ่อมเรียบร้อยแล้ว" });
};

const CANNOT_EDIT_CANCELLED = "แก้ไขไม่ได้ เพราะบิลนี้ยกเลิกแล้ว";

// ยกเลิกแทนการลบสำหรับบิลที่ไม่ใช่เลขล่าสุด เลขยังอยู่ ลำดับไม่ขาด
// คืนของเข้าคลัง และไม่นับเป็นยอดขายหรือครั้งที่มาซ่อม
exports.cancelRepair = async (req, res) => {
  const { id } = req.params;

  const repair = await prisma.repair.findUnique({
    where: { id: Number(id) },
  });
  if (!repair) {
    createError(404, "ไม่พบงานซ่อม");
  }
  if (repair.status === "CANCELLED") {
    createError(400, "บิลนี้ยกเลิกไปแล้ว");
  }
  // บิลที่ชำระแล้ว มัดจำหักไปในยอดแล้ว เหลือแต่บิลที่ยังไม่จ่ายที่ต้องเลือกว่าคืนหรือริบ
  const hasOpenDeposit = !!repair.depositAmount && repair.status !== "PAID";
  const { depositAction } = req.body;
  if (hasOpenDeposit && !depositAction) {
    createError(400, "กรุณาเลือกว่าจะคืนเงินที่รับไว้หรือไม่");
  }

  await prisma.$transaction(async (tx) => {
    if (repair.status !== "ESTIMATE") {
      await restoreStockForRepair(tx, Number(id));
    }
    const now = new Date();
    await tx.repair.update({
      where: { id: Number(id) },
      data: {
        status: "CANCELLED",
        cancelledStatus: repair.status,
        cancelledAt: now,
        ...(hasOpenDeposit && depositAction === "REFUND"
          ? { depositRefundedAt: now }
          : {}),
      },
    });
    await cancelActiveTaxInvoice(tx, Number(id), "ยกเลิกบิล");
  });

  res.json({ message: "ยกเลิกบิลเรียบร้อยแล้ว" });
};

// ลบได้เฉพาะบิลที่ทุกเลขเป็นเลขล่าสุด เลขจะคืนให้บิลถัดไป บิลอื่นต้องยกเลิกแทน
// ต้องคืนสต็อกก่อนเสมอ
exports.deleteRepair = async (req, res) => {
  const { id } = req.params;

  const repair = await prisma.repair.findUnique({
    where: { id: Number(id) },
  });

  if (!repair) {
    createError(404, "ไม่พบงานซ่อม");
  }

  if ((await docNosSkippedOnDelete(prisma, repair)).length > 0) {
    createError(
      400,
      "ลบไม่ได้ เพราะไม่ใช่บิลล่าสุด เลขที่บิลจะขาดช่วง ให้ยกเลิกบิลแทน",
    );
  }
  // เลขใบกำกับภาษีต้องอยู่ในรายงานภาษีขายครบทุกใบ รวมใบที่ยกเลิก
  if (await prisma.taxInvoice.count({ where: { repairId: repair.id } })) {
    createError(
      400,
      "ลบไม่ได้ เพราะบิลนี้ออกใบกำกับภาษีแล้ว กรุณายกเลิกบิลแทน",
    );
  }
  // ลบแล้วเงินมัดจำจะหายจากรายงานยอดขายของวันที่รับ
  if (repair.depositAmount) {
    createError(400, "ลบไม่ได้ เพราะรับเงินไว้แล้ว ให้ยกเลิกบิลแทน");
  }

  await prisma.$transaction(async (tx) => {
    const items = await tx.repairItem.findMany({
      where: { repairId: Number(id) },
      include: {
        part: { select: { name: true, oilSourceId: true, oilLiters: true } },
      },
    });

    // ใบเสนอราคาไม่เคยเบิกของออกจากคลัง บิลที่ยกเลิกคืนของไปแล้วตอนยกเลิก ลบทิ้งจึงไม่มีอะไรให้คืน
    if (!["ESTIMATE", "CANCELLED"].includes(repair.status)) {
      for (const item of items) {
        if (item.partId) {
          await moveStock(
            tx,
            item.part,
            item.partId,
            item.quantity,
            "increment",
          );
          await restoreTireLotsFromSoldLots(tx, item.partId, item.soldLots);
        }
      }
    }

    await tx.repairItem.deleteMany({ where: { repairId: Number(id) } });
    await releaseRepairDocumentNo(tx, repair);
    await tx.repair.delete({ where: { id: Number(id) } });
    await removeOrphanCustomer(tx, repair.customerId);
  });

  res.json({ message: "ลบงานซ่อมเรียบร้อยแล้ว" });
};

// ลำดับงานไว้ตรวจการถอยสถานะ (แก้สถานะที่กดผิด) ต้องตรงกับ revertTargetsOf ฝั่งหน้าเว็บ
const STATUS_RANK = { IN_PROGRESS: 1, COMPLETED: 2, CREDIT: 3, PAID: 4 };
const STATUS_TEXT = {
  IN_PROGRESS: "กำลังซ่อม",
  COMPLETED: "ซ่อมเสร็จสิ้น",
  CREDIT: "เครดิต",
};
const isStatusRevert = (from, to) =>
  !!STATUS_RANK[from] &&
  !!STATUS_RANK[to] &&
  STATUS_RANK[to] < STATUS_RANK[from];

exports.updateRepairStatus = async (req, res) => {
  const { id } = req.params;
  // status/paymentMethod/เช็ค ผ่าน zod (updateRepairStatusSchema) มาแล้ว
  const { status, paymentMethod, chequeBank, chequeNo, chequeDate } = req.body;

  const repair = await prisma.repair.findUnique({
    where: { id: Number(id) },
  });

  if (!repair) {
    createError(404, "ไม่พบงานซ่อม");
  }
  if (repair.status === "CANCELLED") {
    createError(400, CANNOT_EDIT_CANCELLED);
  }

  // ถอยได้หลายขั้น ล้างเวลาและเงินของขั้นที่ถอยออกมา เลขเอกสารกับสต็อกคงเดิม (ทุกขั้นนี้ตัดสต็อกแล้ว)
  if (isStatusRevert(repair.status, status)) {
    // ยกเลิกการรับเงินได้ด้วย จึงให้เฉพาะผู้ดูแลระบบ
    if (req.user?.role !== "ADMIN") {
      createError(403, "แก้สถานะย้อนกลับได้เฉพาะผู้ดูแลระบบ");
    }
    if (repair.type === "SALE") {
      createError(400, "บิลขายอะไหล่แก้สถานะย้อนกลับไม่ได้");
    }
    if (status === "CREDIT" && (!repair.deliveryNo || repair.depositAmount)) {
      createError(400, "บิลนี้ไม่เคยลงเครดิต ย้อนกลับเป็นเครดิตไม่ได้");
    }

    const revert = {
      status,
      paidAt: null,
      paymentMethod: null,
      chequeBank: null,
      chequeNo: null,
      chequeDate: null,
      ...(status === "IN_PROGRESS" ? { completedAt: null } : {}),
    };
    // กำหนดชำระใช้ได้เฉพาะบิลที่ยังค้างเงิน ถอยแล้วไม่เข้าเงื่อนไขต้องล้างทิ้ง
    if (
      repair.paymentDueDate &&
      !canSetPaymentDueDate({ ...repair, ...revert })
    ) {
      revert.paymentDueDate = null;
    }

    await prisma.$transaction(async (tx) => {
      await tx.repair.update({ where: { id: Number(id) }, data: revert });
      await assignRepairDocumentNo(tx, Number(id));
    });

    return res.json({
      message: `เปลี่ยนสถานะเป็น${STATUS_TEXT[status]}เรียบร้อยแล้ว`,
    });
  }

  if (["COMPLETED", "CREDIT", "PAID"].includes(status)) {
    const itemCount = await prisma.repairItem.count({
      where: { repairId: Number(id) },
    });
    if (itemCount === 0) {
      createError(
        400,
        "เปลี่ยนสถานะไม่ได้ เพราะบิลนี้ไม่มีรายการซ่อม กรุณาเพิ่มรายการก่อน",
      );
    }
  }

  const data = { status };

  if (status === "COMPLETED") {
    data.completedAt = new Date();
  } else if (status === "CREDIT") {
    // ยอดค้างของเครดิตและใบวางบิลนับเต็มยอดบิล ยังไม่รองรับการหักมัดจำ
    if (repair.depositAmount) {
      createError(400, "บิลที่รับเงินไว้แล้ว ลงเครดิตไม่ได้");
    }
    // ติดเครดิตไม่ตั้งเวลาชำระเงิน ยอดจะยังไม่เข้ารายงานจนกว่าจะตัดเครดิต
    if (!repair.completedAt) {
      data.completedAt = new Date();
    }
    data.paymentMethod = null;
    data.chequeBank = null;
    data.chequeNo = null;
    data.chequeDate = null;
  } else if (status === "PAID") {
    // แค่แก้วิธีชำระเงินต้องคงเวลาเก็บเงินเดิม ไม่งั้นยอดย้ายไปวันที่มาแก้
    data.paidAt = repair.paidAt ?? new Date();

    if (repair.status === "IN_PROGRESS" && !repair.completedAt) {
      data.completedAt = new Date();
    }

    if (paymentMethod) {
      // เช็ครับเฉพาะบิลเครดิต (กำลังตัดเครดิต หรือเคยเป็นใบส่งของแล้วมาแก้วิธีจ่ายทีหลัง)
      const wasCredit = repair.status === "CREDIT" || !!repair.deliveryNo;
      if (paymentMethod === "CHEQUE" && !wasCredit) {
        createError(400, "รับเช็คได้เฉพาะบิลเครดิต");
      }
      data.paymentMethod = paymentMethod;
      data.chequeBank = paymentMethod === "CHEQUE" ? chequeBank : null;
      data.chequeNo = paymentMethod === "CHEQUE" ? chequeNo : null;
      // คอลัมน์เก็บแค่วันที่ แปลงเป็นเที่ยงคืน UTC วันจะได้ไม่เลื่อนตามเขตเวลา
      data.chequeDate =
        paymentMethod === "CHEQUE" && chequeDate
          ? new Date(`${chequeDate}T00:00:00.000Z`)
          : null;
    }
  }

  // ขยับสต็อกในรายการเดียวกับการเปลี่ยนสถานะ ตัดสต็อกไม่ผ่านสถานะก็ไม่เปลี่ยน
  const toEstimate = status === "ESTIMATE" && repair.status !== "ESTIMATE";
  const fromEstimate = repair.status === "ESTIMATE" && status !== "ESTIMATE";

  if (toEstimate) {
    data.completedAt = null;
    data.paidAt = null;
    data.paymentMethod = null;
    data.chequeBank = null;
    data.chequeNo = null;
    data.chequeDate = null;
  }

  // ใบเสนอราคาเปิดไว้ล่วงหน้าได้นาน วันที่บิลจึงนับใหม่ตอนเริ่มซ่อมจริง
  if (fromEstimate) {
    data.createdAt = new Date();
  }

  await prisma.$transaction(async (tx) => {
    if (toEstimate) await restoreStockForRepair(tx, Number(id));
    if (fromEstimate) {
      await checkRedeemsOnConfirm(tx, Number(id));
      await deductStockForRepair(tx, Number(id));
    }

    await tx.repair.update({
      where: { id: Number(id) },
      data,
    });

    // กลับเป็นใบเสนอราคา = ยังไม่ได้ขาย ใบกำกับภาษีที่ออกไปแล้วใช้ไม่ได้
    if (toEstimate) {
      await cancelActiveTaxInvoice(tx, Number(id), "เปลี่ยนเป็นใบเสนอราคา");
      await releaseReceiptNo(tx, Number(id));
    }
    await assignRepairDocumentNo(tx, Number(id));
    if (status === "PAID" && repair.status !== "PAID") {
      await issueTaxInvoiceOnPaid(tx, Number(id));
    }
  });

  res.json({
    message: "อัปเดตสถานะการซ่อมเรียบร้อยแล้ว",
  });
};

// มัดจำรับได้ก่อนชำระเงิน ใบเสนอราคาก็รับได้ (สั่งอะไหล่รอรถเข้า) บิลขายจ่ายจบในครั้งเดียวจึงไม่มีมัดจำ
const DEPOSIT_STATUSES = ["ESTIMATE", "IN_PROGRESS", "COMPLETED"];

exports.setRepairDeposit = async (req, res) => {
  const { id } = req.params;
  const { amount, method } = req.body;

  const repair = await prisma.repair.findUnique({
    where: { id: Number(id) },
  });
  if (!repair) {
    createError(404, "ไม่พบงานซ่อม");
  }
  if (repair.type === "SALE" || !DEPOSIT_STATUSES.includes(repair.status)) {
    createError(400, "บิลนี้รับมัดจำหรือชำระบางส่วนไม่ได้");
  }
  if (amount > repair.totalPrice) {
    createError(400, "จำนวนเงินที่รับไว้ต้องไม่เกินยอดบิล");
  }

  // แก้จำนวนหรือวิธีจ่ายคือแก้ที่บันทึกผิด วันที่รับยังเป็นวันเดิม
  const data = amount
    ? {
        depositAmount: amount,
        depositMethod: method,
        depositPaidAt: repair.depositPaidAt ?? new Date(),
      }
    : {
        depositAmount: null,
        depositMethod: null,
        depositPaidAt: null,
        depositNote: null,
        // ไม่มีมัดจำแล้วไม่เข้าเงื่อนไขตั้งกำหนดชำระ (บิลเครดิตรับมัดจำไม่ได้อยู่แล้ว)
        paymentDueDate: null,
      };

  await prisma.$transaction(async (tx) => {
    await tx.repair.update({ where: { id: Number(id) }, data });
    await syncTaxInvoice(tx, Number(id));
  });

  res.json({
    message: amount ? "บันทึกมัดจำเรียบร้อยแล้ว" : "ลบมัดจำเรียบร้อยแล้ว",
  });
};

// ตั้งกำหนดชำระได้เฉพาะบิลที่ยังค้างเงิน: เครดิต หรือรับชำระบางส่วน/มัดจำไว้แล้วแต่ยังไม่จ่ายครบ (รวมใบเสนอราคาที่รับมัดจำ)
// (ต้องตรงกับ canSetPaymentDueDate ฝั่งหน้าเว็บ)
const canSetPaymentDueDate = (repair) =>
  repair.status === "CREDIT" ||
  (["ESTIMATE", "IN_PROGRESS", "COMPLETED"].includes(repair.status) &&
    Number(repair.depositAmount) > 0);

exports.setRepairDueDate = async (req, res) => {
  const { id } = req.params;
  const { dueDate } = req.body;

  const repair = await prisma.repair.findUnique({
    where: { id: Number(id) },
  });
  if (!repair) {
    createError(404, "ไม่พบงานซ่อม");
  }
  if (!canSetPaymentDueDate(repair)) {
    createError(400, "บิลนี้ตั้งกำหนดชำระไม่ได้");
  }

  await prisma.repair.update({
    where: { id: Number(id) },
    data: {
      paymentDueDate: dueDate ? new Date(`${dueDate}T00:00:00.000Z`) : null,
    },
  });

  res.json({
    message: dueDate
      ? "บันทึกกำหนดชำระเรียบร้อยแล้ว"
      : "ลบกำหนดชำระเรียบร้อยแล้ว",
  });
};

const buildRepairDocument = async (id, body, { forImage = false } = {}) => {
  const repair = await prisma.repair.findUnique({
    where: { id: Number(id) },
    include: {
      customer: true,
      vehicle: {
        include: {
          licensePlate: { select: { plateNumber: true, province: true } },
          vehicleModel: { select: { brand: true, model: true } },
        },
      },
      user: { select: { name: true } },
      repairItems: {
        include: {
          part: {
            select: {
              unit: true,
              name: true,
              // ใบที่ปิดชื่อเต็มต้องรู้ยี่ห้อ ถึงจะตัดยี่ห้อออกจากหน้าชื่อได้
              brand: true,
              // บิลช่วงล่างเรียงตามกลุ่มข้าง บิลเก่าที่ไม่ระบุฝั่งดูจากว่าเป็นของแยกข้างไหม
              attributes: true,
              // อะไหล่ช่วงล่างที่ไม่ได้ระบุรุ่นรถคันนี้อยู่ในรายการซ่อมเพิ่มเติม
              compatibleVehicles: true,
              category: { select: { name: true } },
            },
          },
          service: { select: { name: true, unit: true } },
        },
      },
    },
  });

  if (!repair) {
    createError(404, "ไม่พบงานซ่อม");
  }

  // ข้อความบนใบรับเงินมัดจำที่แก้ในหน้าตัวอย่าง บันทึกไว้กับบิล พิมพ์ซ้ำได้ข้อความเดิม ว่าง = ข้อความมาตรฐาน
  if (
    body?.docType === "deposit" &&
    body.depositNote !== undefined &&
    repair.depositAmount
  ) {
    const depositNote = body.depositNote || null;
    if (depositNote !== repair.depositNote) {
      await prisma.repair.update({
        where: { id: repair.id },
        data: { depositNote },
      });
      repair.depositNote = depositNote;
    }
  }

  const isJobSheet = body?.docType === "job";
  const isReceipt = !body?.docType || body.docType === "receipt";
  const taxInvoice = isReceipt
    ? await taxInvoiceForPrint(
        repair,
        // ไม่ได้เลือกมา = ชนิดเดิมของใบ
        ["FULL", "ABBREVIATED"].includes(body?.taxKind)
          ? body.taxKind
          : undefined,
      )
    : null;

  // ค่าเริ่มต้นเท่ากับสวิตช์ในหน้าตัวอย่าง ใบกำกับภาษีต้องมีชื่อที่อยู่ผู้ซื้อเสมอ
  const showCustomer =
    body?.showCustomer === true || taxInvoice?.kind === "FULL";
  const showBrand = body?.showBrand === true;

  const html = isJobSheet
    ? buildJobSheetHtml(repair)
    : buildReceiptHtml(taxInvoice ? { ...repair, taxInvoice } : repair, {
        showCustomer,
        showBrand,
        asDelivery: body?.docType === "delivery",
        asDeposit: body?.docType === "deposit",
        // รูปส่งให้ลูกค้าทางแชท ไม่ได้บอกมาก็เอาแค่ต้นฉบับ
        copyChoice: body?.copyChoice || (forImage ? "original" : "both"),
      });

  return { repair, html, isJobSheet, taxInvoice };
};

// ใบกำกับภาษีที่จะพิมพ์ ออกเลขตอนพิมพ์ครั้งแรก (หรือตอนรับเงินถ้ายังไม่เคยพิมพ์) null = ใบเสร็จแบบเดิม
const taxInvoiceForPrint = async (repair, preferredKind) => {
  if (repair.status === "CANCELLED") {
    const latest = await latestTaxInvoice(prisma, repair.id);
    // ตรงกับ taxInvoiceForView ใบที่ยกเลิกมีคำว่ายกเลิกทับอยู่แล้ว
    return latest ? taxInvoiceView(latest, { isCopy: false }) : null;
  }
  if (!TAX_STATUSES.includes(repair.status)) return null;

  const setting = await getVatSetting(prisma);
  const active = await activeTaxInvoice(prisma, repair.id);
  if (!active && !vatAppliesTo(setting, repair)) return null;

  const invoice = await prisma.$transaction((tx) =>
    ensureTaxInvoice(tx, repair, setting, new Date(), preferredKind),
  );
  return { ...taxInvoiceView(invoice), id: invoice.id };
};

// นับหลังพิมพ์หรือได้รูปแล้ว พิมพ์ไม่ออกครั้งแรก ครั้งถัดไปยังเป็นต้นฉบับ
const countTaxInvoicePrint = (taxInvoice) =>
  taxInvoice
    ? prisma.taxInvoice.update({
        where: { id: taxInvoice.id },
        data: { printCount: { increment: 1 } },
      })
    : null;

exports.printRepairReceipt = async (req, res) => {
  const { repair, html, isJobSheet, taxInvoice } = await buildRepairDocument(
    req.params.id,
    req.body,
  );

  await printReceipt(html, repair.id);
  await countTaxInvoicePrint(taxInvoice);

  res.json({
    message: isJobSheet
      ? "สั่งพิมพ์ใบสั่งซ่อมแล้ว"
      : req.body?.docType === "delivery"
        ? "สั่งพิมพ์ใบส่งของแล้ว"
        : taxInvoice
          ? "สั่งพิมพ์ใบกำกับภาษีแล้ว"
          : "สั่งพิมพ์ใบเสร็จแล้ว",
  });
};

exports.renderRepairImages = async (req, res) => {
  const { html, taxInvoice } = await buildRepairDocument(
    req.params.id,
    req.body,
    { forImage: true },
  );
  const images = await htmlToImages(html);
  await countTaxInvoicePrint(taxInvoice);
  res.json({ images });
};

// ค่าแรงจากบิลเก่าที่เปลี่ยนอะไหล่ช่วงล่างคล้ายกัน
// GET /repairs/labor-suggestions?brand=&model=&excludeId=&items=[{ name, categoryName, quantity }]
exports.getLaborSuggestions = async (req, res) => {
  let lines = [];
  try {
    lines = JSON.parse(req.query.items || "[]");
  } catch {
    createError(400, "รายการซ่อมไม่ถูกต้อง");
  }
  if (!Array.isArray(lines)) createError(400, "รายการซ่อมไม่ถูกต้อง");
  const types = laborTypesOf(lines);
  const empty = {
    min: null,
    max: null,
    sameModel: false,
    exact: false,
    bills: [],
  };
  if (!Object.keys(types).length) return res.json(empty);

  const laborService = await prisma.service.findFirst({
    where: { name: "ค่าแรง" },
    select: { id: true },
  });
  if (!laborService) return res.json(empty);

  // ราคาที่ตกลงกันจริง ไม่เอาใบเสนอราคาที่ยังไม่ได้ทำ และบิลที่ยกเลิก
  const repairs = await prisma.repair.findMany({
    where: {
      status: { in: ["IN_PROGRESS", "COMPLETED", "PAID", "CREDIT"] },
      ...(Number(req.query.excludeId)
        ? { id: { not: Number(req.query.excludeId) } }
        : {}),
      repairItems: { some: { serviceId: laborService.id } },
    },
    select: {
      id: true,
      createdAt: true,
      vehicle: {
        select: { vehicleModel: { select: { brand: true, model: true } } },
      },
      repairItems: {
        where: {
          OR: [
            { serviceId: laborService.id },
            { part: { category: { name: { in: LABOR_PART_CATEGORIES } } } },
          ],
        },
        select: {
          serviceId: true,
          unitPrice: true,
          quantity: true,
          part: {
            select: { name: true, category: { select: { name: true } } },
          },
        },
      },
    },
  });

  const history = repairs.map((repair) => ({
    repairId: repair.id,
    date: repair.createdAt,
    brand: repair.vehicle?.vehicleModel?.brand || null,
    model: repair.vehicle?.vehicleModel?.model || null,
    labor: Math.round(
      repair.repairItems
        .filter((item) => item.serviceId === laborService.id)
        .reduce((sum, item) => sum + item.unitPrice * Number(item.quantity), 0),
    ),
    types: laborTypesOf(
      repair.repairItems
        .filter((item) => item.part)
        .map((item) => ({
          name: item.part.name,
          categoryName: item.part.category?.name,
          quantity: item.quantity,
        })),
    ),
  }));

  const result = suggestLabor(
    { types, brand: req.query.brand, model: req.query.model },
    history,
  );
  res.json({
    min: result.min,
    max: result.max,
    sameModel: result.sameModel,
    exact: result.exact,
    bills: result.bills.map((bill) => ({
      repairId: bill.repairId,
      date: bill.date,
      brand: bill.brand,
      model: bill.model,
      labor: bill.labor,
      types: bill.types,
    })),
  });
};
