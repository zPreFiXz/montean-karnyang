import { z } from "zod";
import {
  isValidTaxId,
  PURCHASE_TAX_CLAIM_MONTHS,
  taxMonthGap,
} from "@/utils/vat";

export const loginSchema = z.object({
  email: z.string().min(1, "กรุณากรอกอีเมล").email("กรุณากรอกอีเมลที่ถูกต้อง"),
  password: z.string().min(1, "กรุณากรอกรหัสผ่าน"),
});

export const createEmployeeSchema = z.object({
  zkUserId: z.string().min(1, "กรุณากรอกรหัสพนักงาน (เครื่องสแกน)"),
  name: z.string().min(1, "กรุณากรอกชื่อ"),
});

export const editEmployeeSchema = z.object({
  zkUserId: z.string().min(1, "กรุณากรอกรหัสพนักงาน (เครื่องสแกน)"),
  name: z.string().min(1, "กรุณากรอกชื่อ"),
});

export const createUserAccountSchema = z
  .object({
    name: z.string().min(1, "กรุณากรอกชื่อ"),
    email: z
      .string()
      .min(1, "กรุณากรอกอีเมล")
      .email("กรุณากรอกอีเมลที่ถูกต้อง"),
    password: z
      .string()
      .min(1, "กรุณากรอกรหัสผ่าน")
      .min(8, "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร"),
    confirmPassword: z.string().min(1, "กรุณายืนยันรหัสผ่าน"),
    role: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.confirmPassword && data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "รหัสผ่านไม่ตรงกัน",
        path: ["confirmPassword"],
      });
    }

    if (!data.role || data.role.trim() === "") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "กรุณาเลือกบทบาท",
        path: ["role"],
      });
    }
  });

export const editUserAccountSchema = z
  .object({
    name: z.string().min(1, "กรุณากรอกชื่อ"),
    email: z
      .string()
      .min(1, "กรุณากรอกอีเมล")
      .email("กรุณากรอกอีเมลที่ถูกต้อง"),
    password: z.string().optional(),
    confirmPassword: z.string().optional(),
    role: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.password && data.password.trim() !== "") {
      if (data.password.length < 8) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร",
          path: ["password"],
        });
      }

      if (data.password !== data.confirmPassword) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "รหัสผ่านไม่ตรงกัน",
          path: ["confirmPassword"],
        });
      }
    }

    if (!data.role || data.role.trim() === "") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "กรุณาเลือกบทบาท",
        path: ["role"],
      });
    }
  });

export const repairSchema = z
  .object({
    name: z.string().optional(),
    address: z.string().optional(),
    phoneNumber: z
      .string()
      .regex(/^[0-9]{10}$/, "กรุณากรอกเบอร์โทรศัพท์ 10 หลัก")
      .optional()
      .or(z.literal("")),
    taxId: z
      .string()
      .regex(/^[0-9]{13}$/, "กรุณากรอกเลขประจำตัวผู้เสียภาษีอากร 13 หลัก")
      .refine(isValidTaxId, "เลขประจำตัวผู้เสียภาษีอากรไม่ถูกต้อง")
      .optional()
      .or(z.literal("")),
    // 00000 = สำนักงานใหญ่ (ต้องตรงกับ repairSchema ฝั่งเซิร์ฟเวอร์)
    branchCode: z
      .string()
      .regex(/^[0-9]{5}$/, "กรุณากรอกรหัสสาขา 5 หลัก")
      .optional()
      .or(z.literal("")),
    brand: z.string().optional(),
    model: z.string().optional(),
    plateLetters: z.string().optional(),
    plateNumbers: z.string().optional(),
    province: z.string().optional(),
    fleetNo: z.string().max(20, "เบอร์รถยาวเกิน 20 ตัวอักษร").optional(),
    description: z.string().optional(),
    mileage: z
      .string()
      .regex(/^[0-9]*$/, "เลขกิโลเมตรต้องเป็นตัวเลข")
      .optional()
      .or(z.literal("")),
    type: z.enum(["GENERAL", "SUSPENSION", "SALE"]).optional(),
    noVehicle: z.boolean().optional(),
    // ต้องประกาศไว้ ไม่งั้นตัวตรวจจะตัดช่องนี้ทิ้ง หน้าสรุปจะไม่รู้ว่าเดิมรับเงินทางไหน
    paymentMethod: z.string().optional(),
  })
  // ต้องตรงกับ repairSchema ฝั่งเซิร์ฟเวอร์
  .superRefine((data, ctx) => {
    if (data.type === "SALE" || data.noVehicle) return;

    if (!data.brand) {
      ctx.addIssue({
        code: "custom",
        path: ["brand"],
        message: "กรุณาเลือกยี่ห้อรถ",
      });
    }
    if (!data.model) {
      ctx.addIssue({
        code: "custom",
        path: ["model"],
        message: "กรุณาเลือกรุ่นรถ",
      });
    }
  });

export const partServiceSchema = z
  .object({
    partNumber: z.string().optional(),
    // ไม่มีรหัสอะไหล่ เซิร์ฟเวอร์ออกรหัสร้าน MT-0001 ให้ (ต้องตรงกับ partSchema ฝั่งเซิร์ฟเวอร์)
    autoPartNumber: z.boolean().optional(),
    // ฐานข้อมูลเก็บไม่มียี่ห้อเป็น null แปลงเป็นข้อความว่างก่อน ไม่งั้น error ดิบของไลบรารีจะโผล่
    brand: z.preprocess((v) => v ?? "", z.string().optional()),
    name: z.string().optional(),
    costPrice: z.preprocess(
      (v) => (v === "" || v == null ? undefined : v),
      z.coerce.number().optional(),
    ),
    sellingPrice: z.coerce.number().optional().default(0),
    unit: z.preprocess((v) => v ?? "", z.string().optional()),
    // กลุ่มของบริการ (ต้องตรงกับ groupName ใน serviceSchema ฝั่งเซิร์ฟเวอร์)
    groupName: z.preprocess(
      (v) => v ?? "",
      z.string().trim().max(50, "ชื่อกลุ่มยาวเกิน 50 ตัวอักษร").optional(),
    ),
    stockQuantity: z.coerce.number().optional().default(0),
    minStockLevel: z.coerce.number().optional().default(0),
    // รหัสอะไหล่แท้ แถวละรหัส (useFieldArray ต้องเป็นออบเจ็กต์) แถวว่างตัดทิ้งตอนส่ง
    // (ต้องตรงกับ oemNumbers ใน partSchema ฝั่งเซิร์ฟเวอร์)
    oemNumbers: z
      .array(
        z.object({
          number: z.string().trim().max(50, "รหัสอะไหล่แท้ยาวเกิน 50 ตัวอักษร"),
        }),
      )
      .max(5, "รหัสอะไหล่แท้ใส่ได้ไม่เกิน 5 รหัส")
      .optional(),
    unlimitedStock: z.boolean().optional().default(false),
    attributes: z.any().optional(),
    compatibleVehicles: z.any().optional(),
    description: z.preprocess((v) => v ?? "", z.string().optional()),
    image: z.any().optional(),
    categoryId: z.number().optional(),
    categoryKind: z.string().optional(),

    width: z.string().optional(),
    aspectRatio: z.string().optional(),
    rimDiameter: z.string().optional(),
    // ตัวคั่นขนาดยาง R = เรเดียล ขีด = ผ้าใบ ไม่ได้เลือกถือว่าเรเดียล
    construction: z.enum(["R", "-"]).optional(),
    tireLots: z
      .array(
        z.object({
          dotCode: z.string().optional(),
          // อะไรก็ตามที่ไม่ใช่ตัวเลขจริง (รวม "null", NaN) → undefined กัน "Expected number, received NaN"
          // ช่องว่างต้องดักแยกก่อน เพราะ Number("") = 0 จะกลายเป็นยอด 0 ที่ผ่านการตรวจไปเฉยๆ
          quantity: z.preprocess((v) => {
            if (typeof v === "string" && v.trim() === "") return undefined;
            if (v === null) return undefined;
            const n = Number(v);
            return Number.isFinite(n) ? n : undefined;
          }, z.number().optional()),
        }),
      )
      .optional(),

    suspensionType: z.string().optional(),

    oilSourceId: z.any().optional(),
    oilLiters: z.preprocess(
      (v) => (v == null ? "" : String(v)),
      z.string().optional(),
    ),

    price: z.coerce.number().optional().default(0),
  })
  .superRefine((data, ctx) => {
    if (data.oilSourceId && !(Number(data.oilLiters) > 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "กรุณากรอกปริมาณน้ำมันต่อชุด",
        path: ["oilLiters"],
      });
    }

    if (!data.categoryId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "กรุณาเลือกหมวดหมู่",
        path: ["categoryId"],
      });
      return;
    }

    // ใช้ชนิดหมวดหมู่ (ดู getCategoryKind) เพราะรหัสหมวดของแต่ละเครื่องไม่ตรงกัน
    // เทียบรหัสไว้เป็นตาข่ายรองรับที่เรียกใช้เก่าที่ไม่ได้ส่ง categoryKind
    const kind = data.categoryKind;
    const isServiceCategory = kind ? kind === "service" : data.categoryId === 1;
    const isSuspensionCategory = kind
      ? kind === "suspension"
      : data.categoryId === 2;
    const isTireCategory = kind
      ? kind === "tire" || kind === "usedTire"
      : data.categoryId === 3;

    if (isServiceCategory) {
      if (!data.name || data.name.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณากรอกชื่อบริการ",
          path: ["name"],
        });
      }
    } else if (isTireCategory) {
      if (
        !data.autoPartNumber &&
        (!data.partNumber || data.partNumber.trim() === "")
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณากรอกรหัสอะไหล่",
          path: ["partNumber"],
        });
      }

      // ยางเปอร์เซ็นต์ไม่มีช่องรุ่น ชื่อถูกตั้งให้เองตอนบันทึก
      if (kind !== "usedTire" && (!data.name || data.name.trim() === "")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณากรอกรุ่น",
          path: ["name"],
        });
      }

      if (!data.width || data.width.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณากรอกหน้ายาง",
          path: ["width"],
        });
      }

      if (!data.rimDiameter || data.rimDiameter.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณากรอกขอบ",
          path: ["rimDiameter"],
        });
      }

      // TireLotInput เตรียมแถวแรกและปิดปุ่มลบเมื่อเหลือแถวเดียว จำนวนแถวจึงเป็น 0 ไม่ได้
      const lots = kind === "usedTire" ? [] : data.tireLots || [];
      lots.forEach((lot, index) => {
        const dot = String(lot.dotCode ?? "").trim();
        // "ไม่ระบุ" = ยางเก่าที่ backfill มา (ไม่รู้ DOT) — ยอมรับได้ ไม่ต้องบังคับ 4 หลัก
        if (dot === "") {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "กรุณากรอกสัปดาห์/ปีผลิต",
            path: ["tireLots", index, "dotCode"],
          });
        } else if (dot !== "ไม่ระบุ" && !/^\d{4}$/.test(dot)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "สัปดาห์/ปีผลิตต้องเป็นเลข 4 หลัก",
            path: ["tireLots", index, "dotCode"],
          });
        }
        // 0 ได้ แต่ต้องกรอก ห้ามเว้นว่าง — ล็อตที่จำนวนเป็น 0 จะถูกตัดทิ้งตอนบันทึก (normalizeLots)
        const quantity = Number(lot.quantity);
        if (lot.quantity === undefined || !Number.isFinite(quantity)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "กรุณากรอกจำนวน",
            path: ["tireLots", index, "quantity"],
          });
        } else if (quantity < 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "จำนวนต้องไม่ติดลบ",
            path: ["tireLots", index, "quantity"],
          });
        }
      });

      if (!data.unit || data.unit.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณาเลือกหน่วย",
          path: ["unit"],
        });
      }
    } else if (isSuspensionCategory) {
      if (
        !data.autoPartNumber &&
        (!data.partNumber || data.partNumber.trim() === "")
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณากรอกรหัสอะไหล่",
          path: ["partNumber"],
        });
      }

      if (!data.name || data.name.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณากรอกชื่ออะไหล่",
          path: ["name"],
        });
      }
      if (!data.suspensionType || data.suspensionType.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณาเลือกข้าง",
          path: ["suspensionType"],
        });
      }

      if (!data.unit || data.unit.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณาเลือกหน่วย",
          path: ["unit"],
        });
      }
    } else {
      if (
        !data.autoPartNumber &&
        (!data.partNumber || data.partNumber.trim() === "")
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณากรอกรหัสอะไหล่",
          path: ["partNumber"],
        });
      }

      if (!data.name || data.name.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณากรอกชื่ออะไหล่",
          path: ["name"],
        });
      }

      if (!data.unit || data.unit.trim() === "") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณาเลือกหน่วย",
          path: ["unit"],
        });
      }
    }
  });

// nameLabel ตามชนิดบรรทัด (ชื่ออะไหล่ ชื่อบริการ ชื่อส่วนลด) ข้อความเตือนจะตรงกับหัวช่อง
export const editNamePriceSchemaFor = (nameLabel = "ชื่อบริการ") =>
  z.object({
    name: z.string().min(1, `กรุณากรอก${nameLabel}`),
    // ต้องดักช่องว่างก่อน เพราะ coerce.number แปลง "" เป็น 0 แล้วผ่านไปเงียบๆ
    price: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? undefined : value,
      z.coerce
        .number({ error: "กรุณากรอกราคาต่อหน่วย" })
        .min(0, "ราคาต้องไม่ติดลบ"),
    ),
  });

// schema เดียวทั้งอะไหล่และยาง ดูจากรูปร่างข้อมูล
// แยกสอง schema ไม่ได้ เพราะเรนเดอร์แรกยังไม่รู้ชนิดสินค้า resolver จะผูกผิดตัวค้างไว้
const toOptionalNumber = (v) => {
  if (typeof v === "string" && v.trim() === "") return undefined;
  if (v === null) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

export const updateStockSchema = z
  .object({
    quantity: z.preprocess(toOptionalNumber, z.number().optional()),
    tireLots: z
      .array(
        z.object({
          dotCode: z.string().optional(),
          quantity: z.preprocess(toOptionalNumber, z.number().optional()),
        }),
      )
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (Array.isArray(data.tireLots)) {
      if (data.tireLots.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "กรุณาเพิ่มอย่างน้อย 1 รายการ",
          path: ["tireLots"],
        });
      }

      data.tireLots.forEach((lot, index) => {
        const dot = String(lot.dotCode ?? "").trim();
        if (dot === "") {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "กรุณากรอกสัปดาห์/ปีผลิต",
            path: ["tireLots", index, "dotCode"],
          });
        } else if (!/^\d{4}$/.test(dot)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "สัปดาห์/ปีผลิตต้องเป็นเลข 4 หลัก",
            path: ["tireLots", index, "dotCode"],
          });
        }

        // ต่างจากฟอร์มแก้ไขรายการตรงที่นี่คือ "จำนวนที่รับเข้า" กรอก 0 ไม่มีความหมาย
        if (lot.quantity === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "กรุณากรอกจำนวน",
            path: ["tireLots", index, "quantity"],
          });
        } else if (lot.quantity < 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "จำนวนต้องมากกว่า 0",
            path: ["tireLots", index, "quantity"],
          });
        }
      });
      return;
    }

    if (data.quantity === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "กรุณากรอกจำนวน",
        path: ["quantity"],
      });
    } else if (data.quantity < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "จำนวนต้องมากกว่า 0",
        path: ["quantity"],
      });
    }
  });

export const vehicleModelSchema = z.object({
  brand: z.string().trim().min(1, "กรุณาเลือกยี่ห้อรถ"),
  model: z.string().trim().min(1, "กรุณากรอกรุ่นรถ"),
});

// ต้องตรงกับ repairDepositSchema และ setRepairDeposit ฝั่งเซิร์ฟเวอร์ เพดานคือยอดบิล
// terms = ชุดคำมัดจำหรือชำระบางส่วน (ดู DEPOSIT_TERMS)
export const depositSchemaFor = (total, terms) =>
  z.object({
    amount: z.preprocess(
      (value) =>
        typeof value === "string" && value.trim() === "" ? undefined : value,
      z.coerce
        .number({ error: terms.required })
        .int("จำนวนเงินต้องเป็นจำนวนเต็ม")
        .min(1, terms.required)
        .max(total, `${terms.max} ${total.toLocaleString()} บาท`),
    ),
    method: z.string().min(1, "กรุณาเลือกวิธีชำระเงิน"),
  });

// ข้อความบนใบรับเงินมัดจำ (ต้องตรงกับ repairDocumentSchema ฝั่งเซิร์ฟเวอร์)
export const DEPOSIT_NOTE_MAX = 100;

// อะไหล่ที่รับจากร้านค้า (ต้องตรงกับ shopPurchaseSchema ใน server/utils/schemas.js)
// ยางต้องเป็นจำนวนเต็ม เซิร์ฟเวอร์ตรวจจากหมวดของอะไหล่ หน้าเว็บกันไว้ที่ช่องแก้จำนวน
const purchaseItemNameField = z
  .string()
  .trim()
  .max(200, "ชื่ออะไหล่ยาวเกินไป")
  .optional();
const purchaseUnitField = z
  .string()
  .trim()
  .max(20, "หน่วยยาวเกินไป")
  .optional();
const purchaseUnitPriceField = z.coerce
  .number({ message: "กรุณากรอกราคาต่อหน่วย" })
  .int("ราคาต้องเป็นจำนวนเต็ม")
  .min(0, "ราคาต้องไม่ติดลบ");
const purchaseTakenAtField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "กรุณาเลือกวันที่รับ");

export const shopPurchaseSchema = z.object({
  takenAt: purchaseTakenAtField,
  items: z
    .array(
      z
        .object({
          partId: z.number().int().positive().optional(),
          itemName: purchaseItemNameField,
          unit: purchaseUnitField,
          quantity: z
            .number({ message: "กรุณากรอกจำนวน" })
            .positive("จำนวนต้องมากกว่า 0"),
          unitPrice: purchaseUnitPriceField,
        })
        .refine((data) => data.partId || data.itemName, {
          path: ["itemName"],
          message: "กรุณากรอกชื่ออะไหล่",
        }),
    )
    .min(1, "กรุณาเพิ่มอะไหล่")
    .max(100, "เพิ่มได้ครั้งละไม่เกิน 100 รายการ"),
});

// ต้องตรงกับ updateShopPurchaseSchema แก้ได้แค่วันที่กับราคา needsName = อะไหล่อื่นๆ แก้ชื่อได้ด้วย
export const updateShopPurchaseSchemaFor = (needsName) =>
  z.object({
    itemName: needsName
      ? z
          .string()
          .trim()
          .min(1, "กรุณากรอกชื่ออะไหล่")
          .max(200, "ชื่ออะไหล่ยาวเกินไป")
      : z.string().optional(),
    unit: purchaseUnitField,
    takenAt: purchaseTakenAtField,
    unitPrice: purchaseUnitPriceField,
  });

// ต้องตรงกับ vatSettingSchema ฝั่งเซิร์ฟเวอร์
export const vatSettingSchema = z.object({
  startDate: z.string(),
  rate: z
    .string()
    .min(1, "กรุณากรอกอัตราภาษี")
    .refine((v) => Number(v) > 0, "อัตราภาษีต้องมากกว่า 0")
    .refine((v) => Number(v) <= 30, "อัตราภาษีต้องไม่เกิน 30%"),
  abbreviatedEnabled: z.boolean(),
});

// ต้องตรงกับ purchaseTaxInvoiceSchema ฝั่งเซิร์ฟเวอร์ (ช่องเงินเป็นข้อความในฟอร์ม)
const satangText = (label) =>
  z
    .string()
    .min(1, `กรุณากรอก${label}`)
    .regex(/^\d+(\.\d{1,2})?$/, `${label}มีทศนิยมได้ไม่เกิน 2 ตำแหน่ง`)
    .refine((v) => Number(v) <= 99999999.99, `${label}สูงเกินไป`);

export const purchaseTaxInvoiceSchema = z
  .object({
    taxMonth: z.string().regex(/^\d{4}-\d{2}$/, "กรุณาเลือกเดือนที่ยื่น"),
    issuedAt: z.string().min(1, "กรุณาเลือกวันที่ใบกำกับภาษี"),
    number: z
      .string()
      .trim()
      .min(1, "กรุณากรอกเลขที่ใบกำกับภาษี")
      .max(50, "เลขที่ใบกำกับภาษียาวเกิน 50 ตัวอักษร"),
    sellerName: z
      .string()
      .trim()
      .min(1, "กรุณากรอกชื่อผู้ขาย")
      .max(200, "ชื่อผู้ขายยาวเกิน 200 ตัวอักษร"),
    sellerTaxId: z
      .string()
      .regex(/^[0-9]{13}$/, "กรุณากรอกเลขประจำตัวผู้เสียภาษีอากร 13 หลัก")
      .refine(isValidTaxId, "เลขประจำตัวผู้เสียภาษีอากรไม่ถูกต้อง"),
    // ว่าง = สำนักงานใหญ่
    sellerBranchCode: z
      .string()
      .regex(/^[0-9]{5}$/, "กรุณากรอกรหัสสาขา 5 หลัก")
      .or(z.literal("")),
    baseAmount: satangText("มูลค่าสินค้าหรือบริการ").refine(
      (v) => Number(v) > 0,
      "มูลค่าสินค้าหรือบริการต้องมากกว่า 0",
    ),
    vatAmount: satangText("ภาษีมูลค่าเพิ่ม"),
  })
  .superRefine((data, ctx) => {
    if (!data.issuedAt) return;
    const gap = taxMonthGap(data.issuedAt, data.taxMonth);
    if (gap < 0) {
      ctx.addIssue({
        code: "custom",
        path: ["issuedAt"],
        message: "วันที่ใบกำกับภาษีต้องไม่เกินเดือนที่ยื่น",
      });
    } else if (gap > PURCHASE_TAX_CLAIM_MONTHS) {
      ctx.addIssue({
        code: "custom",
        path: ["issuedAt"],
        message: `ใบกำกับภาษีซื้อใช้ได้ภายใน ${PURCHASE_TAX_CLAIM_MONTHS} เดือนนับจากเดือนที่ออกใบ`,
      });
    }
  });
