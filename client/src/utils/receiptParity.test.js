// ใบเสร็จวาดสองที่: ตัวอย่างบนจอ (client/src/utils/receipt.js) กับใบที่พิมพ์จริง (server/utils/receiptHtml.js)
// สองฝั่งต้องแบ่งหน้าและตั้งชื่อบรรทัดตรงกันทุกกรณี เทสต์นี้ป้อนบิลชุดเดียวกันให้ทั้งสองฝั่งแล้วเทียบผล
import { createRequire } from "module";
import { describe, expect, it } from "vitest";
import {
  asDepositReceipt,
  depositDueDateText,
  receiptSummaryOf,
  asIssued,
  billPages,
  billPageHeight,
  billSheets,
  billItemRows,
  BILL_PAGE_LIMITS,
  buildReceiptPages,
  receiptRowName,
  jobSheetPages,
  receiptDateOf,
  receiptDocNo,
  receiptDocTitle,
  asDeliveryNote,
  rowsLimitOf,
  shopAddressOf,
  taxSubtitleOf,
  customerNameOf,
} from "@/utils/receipt";
import { partLine, repairWith, serviceLine } from "@/test/fixtures";

const require = createRequire(import.meta.url);
const server = require("../../../server/utils/receiptHtml.js")._test;

const longName = "ผ้าเบรกหน้า ".repeat(6).trim();
const bills = [];
const names = [
  ["ลูกหมากปีกนกบน VIGO 4WD", "ช่วงล่าง", "555"],
  ["น้ำมันเกียร์ (80W90)", "น้ำมัน", "VALVOLINE"],
  ["ยางใน 750-16 (จุ๊บเหล็ก)", "ยางใน", "PRI"],
  ["แบตเตอรี่ MF 55B24L", "แบตเตอรี่", "GS"],
  [longName, "เบรก", "BENDIX"],
  ["สายพาน 12.5x1000", "สายพาน", "BANDO"],
  ["ใบปัดน้ำฝน 18 นิ้ว", "ใบปัดน้ำฝน", "BOSCH"],
];
for (const count of [1, 8, 10, 11, 14, 22]) {
  for (const status of ["PAID", "CREDIT", "ESTIMATE", "CANCELLED"]) {
    const items = Array.from({ length: count }, (_, i) => {
      const [name, categoryName, brand] = names[i % names.length];
      return partLine({
        id: i + 1,
        name,
        categoryName,
        brand,
        side: i % 7 === 3 ? "LEFT" : i % 5 === 2 ? "RIGHT" : null,
      });
    });
    if (count % 2 === 0)
      items.push(serviceLine({ name: "ส่วนลด", unitPrice: -50 }));
    // เทิร์นยางเก่าหักแบบส่วนลด ต้องไปอยู่แถวสรุปทั้งสองฝั่ง ไม่ใช่แถวรายการ
    if (count === 11 || count === 22)
      items.push(serviceLine({ name: "เทิร์นยางเก่า", unitPrice: -400 }));
    bills.push(
      repairWith(items, {
        type: count % 2 ? "SUSPENSION" : "GENERAL",
        status,
        cancelledStatus: status === "CANCELLED" ? "PAID" : null,
        // บิลเครดิตที่จ่ายแล้วยังมีเลขใบส่งของ ใบเสร็จจึงมีช่องวิธีจ่ายแทน QR
        deliveryNo: status === "CREDIT" || count % 2 ? "DO-6910-0001" : null,
        // เช็คมีบรรทัดธนาคารสองบรรทัด แผ่นสุดท้ายรับรายการได้น้อยลง
        paymentMethod: status === "PAID" && count % 3 === 2 ? "CHEQUE" : null,
        chequeBank: "ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร",
        chequeNo: "10234567",
        quotationNo: "QT-6910-0001",
        // มัดจำเพิ่มสองแถวใต้ยอดรวม แผ่นสุดท้ายที่มี QR รับรายการได้น้อยลง คืนมัดจำแล้วไม่หัก
        depositAmount: count % 3 === 2 ? 500 : null,
        depositPaidAt: "2026-11-10T03:00:00.000Z",
        depositMethod: "CASH",
        // ข้อความบนใบรับเงินมัดจำที่แก้เอง ว่างใช้ข้อความมาตรฐาน
        depositNote: count === 5 ? "มัดจำยางรถบรรทุก 4 เส้น" : null,
        paymentDueDate: count % 2 ? "2026-12-01T00:00:00.000Z" : null,
        depositRefundedAt:
          status === "CANCELLED" && count === 14 ? "2026-11-13" : null,
        // ช่องวิธีจ่ายมีเฉพาะหน่วยงาน
        customer: { organizationType: count % 4 < 2 ? "GOVERNMENT" : "SHOP" },
      }),
    );
  }
}

const shape = (pages, nameOf) =>
  pages.map((page) =>
    page.map((row) => [nameOf(row), row.quantity, row.sideLabel]),
  );

describe("ตัวอย่างบนจอกับใบที่พิมพ์ตรงกัน", () => {
  it.each(bills.map((b, i) => [i, b]))("บิลชุดที่ %i", (_, raw) => {
    const client = asIssued(raw);
    const serverBill = server.asIssued(raw);
    expect(receiptDocTitle(client)).toBe(server.receiptDocTitle(serverBill));
    expect(receiptDocNo(client)).toBe(server.receiptDocNo(serverBill));

    for (const showBrand of [true, false]) {
      const c = buildReceiptPages(client, { showBrand });
      const s = server.receiptPages(serverBill, { showBrand });
      const clientName = (row) => receiptRowName(row, showBrand);
      expect(shape(c.pages, clientName)).toEqual(shape(s.pages, s.rowName));
      expect(c.discountItems).toEqual(s.discountItems);
      expect(receiptSummaryOf(client, c.discountItems)).toEqual(
        server.receiptSummaryOf(serverBill, s.discountItems),
      );
    }
  });

  // ใบรับเงินมัดจำ ใช้เลขของบิลเดิม รายการเดียว
  it.each(
    bills
      .map((b, i) => [i, b])
      .filter(([, b]) => b.depositAmount && b.status !== "CREDIT"),
  )("ใบรับเงินมัดจำของบิลชุดที่ %i", (_, raw) => {
    const client = asDepositReceipt(asIssued(raw));
    const serverBill = server.asDepositReceipt(server.asIssued(raw));
    expect(receiptDocTitle(client)).toBe(server.receiptDocTitle(serverBill));
    expect(receiptDocNo(client)).toBe(server.receiptDocNo(serverBill));
    expect(receiptDocNo(client)).toBe(receiptDocNo(asIssued(raw)));
    expect(receiptDateOf(client)).toEqual(server.receiptDateOf(serverBill));
    const c = buildReceiptPages(client);
    const s = server.receiptPages(serverBill);
    const clientName = (row) => receiptRowName(row, true);
    expect(shape(c.pages, clientName)).toEqual(shape(s.pages, s.rowName));
    expect(receiptSummaryOf(client, c.discountItems)).toEqual(
      server.receiptSummaryOf(serverBill, s.discountItems),
    );
    expect(depositDueDateText(client)).toBe(
      server.depositDueDateText(serverBill),
    );
  });
});

// เงินก้อนแรกที่รับตอนเป็นใบเสนอราคาเป็นมัดจำ รับหลังเริ่มซ่อมเป็นชำระบางส่วน ทั้งสองฝั่งต้องใช้คำเดียวกัน
describe("มัดจำกับชำระบางส่วนใช้คำตรงกันทั้งสองฝั่ง", () => {
  const items = [serviceLine({ name: "ค่าแรง", unitPrice: 900 })];
  // เริ่มซ่อม 2026-10-20 (createdAt ของ fixture)
  const cases = [
    [
      "มัดจำตอนเป็นใบเสนอราคา",
      "ESTIMATE",
      "2026-10-25T03:00:00.000Z",
      "ใบรับเงินมัดจำ",
      "หักมัดจำ",
    ],
    [
      "มัดจำก่อนเริ่มซ่อม",
      "IN_PROGRESS",
      "2026-10-15T03:00:00.000Z",
      "ใบรับเงินมัดจำ",
      "หักมัดจำ",
    ],
    [
      "ชำระบางส่วนระหว่างซ่อม",
      "IN_PROGRESS",
      "2026-10-22T03:00:00.000Z",
      "ใบรับเงิน (ชำระบางส่วน)",
      "หักชำระล่วงหน้า",
    ],
  ];
  it.each(cases)("%s", (_, status, depositPaidAt, title, deduct) => {
    const raw = repairWith(items, {
      status,
      depositAmount: 300,
      depositMethod: "CASH",
      depositPaidAt,
    });
    const c = asDepositReceipt(asIssued(raw));
    const s = server.asDepositReceipt(server.asIssued(raw));
    expect(receiptDocTitle(c)).toBe(title);
    expect(server.receiptDocTitle(s)).toBe(title);
    expect(c.repairItems).toEqual(s.repairItems);
    expect(receiptSummaryOf(c, [])).toEqual(server.receiptSummaryOf(s, []));
    expect(
      shape(buildReceiptPages(c).pages, (row) => receiptRowName(row, true)),
    ).toEqual(
      shape(server.receiptPages(s).pages, server.receiptPages(s).rowName),
    );
    const clientSummary = receiptSummaryOf(asIssued(raw), []);
    expect(clientSummary).toEqual(
      server.receiptSummaryOf(server.asIssued(raw), []),
    );
    expect(clientSummary.above.at(-1).label).toBe(deduct);
  });
});

// ใบวางบิลแบ่งแผ่นตามความสูงแถว (รถสองบรรทัด ค่าอะไหล่/ค่าบริการบรรทัดเดียว)
// แผ่นสุดท้ายรับได้น้อยกว่าเพราะต้องมีที่ให้ QR
describe("ใบวางบิลแบ่งแผ่นตรงกันทั้งสองฝั่ง", () => {
  const ids = (pages) => pages.map((page) => page.map((bill) => bill.id));
  const bill = (id) =>
    id % 3 === 0
      ? { id, type: "SALE" }
      : {
          id,
          type: "GENERAL",
          vehicle: {
            fleetNo: id % 2 ? "12" : null,
            licensePlate: { plateNumber: "กข 1234", province: "ศรีสะเกษ" },
            vehicleModel: { brand: "Toyota", model: "Revo" },
          },
        };
  for (const count of [0, 1, 5, 6, 7, 11, 12, 16, 17, 23, 37]) {
    it(`${count} บิล`, () => {
      const repairs = Array.from({ length: count }, (_, i) => bill(i + 1));
      const client = billPages(repairs);
      expect(ids(server.billPages(repairs))).toEqual(ids(client));
      expect(client.flat()).toHaveLength(count);
      expect(billPageHeight(client.at(-1))).toBeLessThanOrEqual(
        BILL_PAGE_LIMITS.lastPage,
      );
      for (const page of client) {
        expect(billPageHeight(page)).toBeLessThanOrEqual(BILL_PAGE_LIMITS.page);
      }
    });
  }
});

// ร้านค้ามีอะไหล่ที่เรารับจากร้านต่อท้ายบิล ตัวอย่างบนจอต้องแบ่งแผ่นเหมือนใบที่พิมพ์
describe("ใบวางบิลร้านค้าที่มีอะไหล่หักกลบแบ่งแผ่นตรงกันทั้งสองฝั่ง", () => {
  const bill = (id) => ({
    id,
    type: "GENERAL",
    vehicle: {
      fleetNo: id % 2 ? "12" : null,
      licensePlate: { plateNumber: "กข 1234", province: "ศรีสะเกษ" },
      vehicleModel: { brand: "Toyota", model: "Revo" },
    },
  });
  const purchase = (id) => ({
    id,
    itemName: `อะไหล่ ${id}`,
    quantity: 2,
    unitPrice: 350,
  });
  const shapeOf = (pages) =>
    pages.map((page) => page.map((entry) => `${entry.kind}:${entry.item.id}`));
  for (const [bills, purchases] of [
    [0, 1],
    [1, 1],
    [5, 3],
    [6, 4],
    [11, 5],
    [0, 12],
    [16, 10],
  ]) {
    it(`${bills} บิล ${purchases} อะไหล่`, () => {
      const repairs = Array.from({ length: bills }, (_, i) => bill(i + 1));
      const items = Array.from({ length: purchases }, (_, i) =>
        purchase(i + 1),
      );
      const client = billSheets(repairs, items);
      expect(shapeOf(server.billSheets(repairs, items))).toEqual(
        shapeOf(client),
      );
      expect(client.flat()).toHaveLength(bills + purchases);
    });
  }
});

// ใบวางบิลแบบแสดงรายการอะไหล่ แถวละรายการ ตัวอย่างบนจอต้องแบ่งแผ่นและเขียนแถวเหมือนใบที่พิมพ์
describe("ใบวางบิลแบบแสดงรายการอะไหล่ตรงกันทั้งสองฝั่ง", () => {
  const line = (itemName, quantity, unitPrice, extra = {}) => ({
    itemName,
    quantity,
    unitPrice,
    ...extra,
  });
  const bill = (id) => ({
    id,
    type: "SALE",
    deliveryNo: `DN-6911-${String(id).padStart(4, "0")}`,
    repairItems: [
      line("555 ลูกหมากปีกนกล่าง D-Max", 1, 650, { part: { unit: "ตัว" } }),
      // ซ้ายขวาเก็บแยกบรรทัด ชื่อและราคาเดียวกันรวมเป็นแถวเดียว
      line("555 ลูกหมากปีกนกล่าง D-Max", 1, 650, { part: { unit: "ตัว" } }),
      ...Array.from({ length: id % 4 }, (_, i) =>
        line(`น้ำมัน ${i}`, 1.5, 120, { part: { unit: "ลิตร" } }),
      ),
      ...(id % 3
        ? []
        : [line("ส่วนลด", 1, -50, { service: { name: "ส่วนลด" } })]),
    ],
  });
  const shapeOf = (pages) =>
    pages.map((page) =>
      page.map(
        (e) => `${e.kind}:${e.item.id}:${e.row?.key ?? ""}:${e.isFirst ?? ""}`,
      ),
    );

  it("รวมชื่อและราคาเดียวกัน บรรทัดล่างเป็นจำนวน × ราคา", () => {
    const rows = billItemRows(bill(1));
    expect(rows.map((r) => r.lines)).toEqual([
      ["555 ลูกหมากปีกนกล่าง D-Max", "2 ตัว × 650"],
      ["น้ำมัน 0", "1.5 ลิตร × 120"],
    ]);
    expect(rows.map((r) => r.amount)).toEqual([1300, 180]);
    expect(rows).toEqual(server.billItemRows(bill(1)));
  });

  it("บิลที่มีรถยังเป็นแถวเดียวแบบเดิม", () => {
    const withCar = {
      ...bill(2),
      vehicle: {
        licensePlate: { plateNumber: "กข 1234", province: "ศรีสะเกษ" },
        vehicleModel: { brand: "Toyota", model: "Revo" },
      },
    };
    const [page] = billSheets([bill(1), withCar], [], { itemized: true });
    expect(page.map((e) => [e.item.id, !!e.row])).toEqual([
      [1, true],
      [1, true],
      [2, false],
    ]);
  });

  for (const bills of [1, 5, 12, 30]) {
    it(`${bills} บิล`, () => {
      // บิลเลขคู่มีรถ ปนกับบิลขายอะไหล่ที่แตกเป็นรายการ
      const repairs = Array.from({ length: bills }, (_, i) =>
        i % 2
          ? {
              ...bill(i + 1),
              vehicle: {
                licensePlate: { plateNumber: "กข 1234", province: "ศรีสะเกษ" },
                vehicleModel: { brand: "Toyota", model: "Revo" },
              },
            }
          : bill(i + 1),
      );
      const options = { itemized: true };
      expect(shapeOf(server.billSheets(repairs, [], options))).toEqual(
        shapeOf(billSheets(repairs, [], options)),
      );
    });
  }
});

// ใบสั่งซ่อมแบ่งแผ่นตามความสูงโดยประมาณ ตัวอย่างบนจอต้องได้แผ่นเท่ากับใบที่พิมพ์
describe("ใบสั่งซ่อมแบ่งแผ่นตรงกันทั้งสองฝั่ง", () => {
  const shapeOf = ({ pages }) =>
    pages.map((page) => ({
      sides: page.sides.map((pair) => pair.map((row) => row?.item.id ?? null)),
      others: page.others.map((row) => row.item.id),
      extra: page.extra,
    }));
  for (const bill of bills) {
    it(`บิล ${bill.repairItems.length} รายการ ${bill.type}`, () => {
      const repair = { ...bill, description: "ช่วงล่างมีเสียง ".repeat(4) };
      expect(shapeOf(jobSheetPages(repair))).toEqual(
        shapeOf(server.jobSheetPages(repair)),
      );
    });
  }
});

// ใบเสร็จที่จ่ายแล้วลงวันที่รับเงิน ใบส่งของลงวันที่ส่งมอบ ใบอื่นลงวันเปิดบิล
describe("วันที่บนใบเสร็จตรงกันทั้งสองฝั่ง", () => {
  const createdAt = "2026-10-06T03:00:00.000Z";
  const paidAt = "2026-11-05T03:00:00.000Z";
  it.each([
    [{ status: "PAID", createdAt, paidAt }, paidAt],
    [
      { status: "CANCELLED", cancelledStatus: "PAID", createdAt, paidAt },
      paidAt,
    ],
    [{ status: "CREDIT", createdAt }, createdAt],
    [{ status: "CREDIT", createdAt, completedAt: paidAt }, paidAt],
    [
      {
        status: "CANCELLED",
        cancelledStatus: "CREDIT",
        createdAt,
        completedAt: paidAt,
      },
      paidAt,
    ],
    [{ status: "COMPLETED", createdAt }, createdAt],
    [{ status: "COMPLETED", createdAt, completedAt: paidAt }, paidAt],
    [{ status: "IN_PROGRESS", createdAt }, createdAt],
    [{ status: "ESTIMATE", createdAt }, createdAt],
  ])("%o", (raw, expected) => {
    expect(receiptDateOf(asIssued(raw))).toBe(expected);
    expect(server.receiptDateOf(server.asIssued(raw))).toBe(expected);
  });
});

// ใบกำกับภาษี: ชื่อใบ เลขที่ วันที่ แถวภาษี และจำนวนแถวต่อแผ่นที่ลดลง ต้องตรงกันทั้งสองฝั่ง
describe("ใบกำกับภาษีตรงกันทั้งสองฝั่ง", () => {
  const issuedAt = "2027-01-15T04:00:00.000Z";
  const taxBills = [];
  for (const count of [1, 6, 7, 8, 9, 10, 16]) {
    for (const meta of [
      {},
      { isCopy: true },
      { replacesNo: "RE-7001-0009" },
      { isCopy: true, replacesNo: "RE-7001-0009" },
    ]) {
      const items = Array.from({ length: count }, (_, i) => {
        const [name, categoryName, brand] = names[i % names.length];
        return partLine({ id: i + 1, name, categoryName, brand });
      });
      if (count % 2 === 0)
        items.push(serviceLine({ name: "ส่วนลด", unitPrice: -50 }));
      taxBills.push(
        repairWith(items, {
          status: count % 3 === 0 ? "COMPLETED" : "PAID",
          // บิลเครดิตที่จ่ายด้วยเช็ค ใบกำกับภาษียังต้องมีรายการครบ ไม่ใช่บรรทัดอ้างใบส่งของ
          deliveryNo: count === 7 ? "DO-7001-0001" : null,
          paymentMethod: count === 7 ? "CHEQUE" : "CASH",
          depositAmount: count === 8 ? 500 : null,
          depositPaidAt: "2027-01-10T03:00:00.000Z",
          customer: {
            name: "บริษัท ศรีสะเกษขนส่ง จำกัด",
            address: "99 ถนนกสิกรรม",
            taxId: "0105550123451",
            branchCode: count === 9 ? "00002" : null,
          },
          taxInvoice: {
            number: "RE-7001-0013",
            issuedAt,
            vatRate: 7,
            baseAmount: 6495.33,
            vatAmount: 454.67,
            replacesNo: null,
            isCopy: false,
            ...meta,
          },
        }),
      );
    }
  }

  it.each(taxBills.map((b, i) => [i, b]))("ใบกำกับภาษีชุดที่ %i", (_, raw) => {
    const client = asIssued(raw);
    const serverBill = server.asIssued(raw);
    expect(receiptDocTitle(client)).toBe("ใบเสร็จรับเงิน/ใบกำกับภาษี");
    expect(server.receiptDocTitle(serverBill)).toBe(receiptDocTitle(client));
    expect(receiptDocNo(client)).toBe("RE-7001-0013");
    expect(server.receiptDocNo(serverBill)).toBe(receiptDocNo(client));
    expect(receiptDateOf(client)).toBe(issuedAt);
    expect(server.receiptDateOf(serverBill)).toBe(issuedAt);
    expect(taxSubtitleOf(client)).toBe(server.taxSubtitleOf(serverBill));
    expect(rowsLimitOf(client)).toBe(server.rowsLimitOf(serverBill));

    for (const showBrand of [true, false]) {
      const c = buildReceiptPages(client, { showBrand });
      const s = server.receiptPages(serverBill, { showBrand });
      const clientName = (row) => receiptRowName(row, showBrand);
      expect(shape(c.pages, clientName)).toEqual(shape(s.pages, s.rowName));
      const summary = receiptSummaryOf(client, c.discountItems);
      expect(summary).toEqual(
        server.receiptSummaryOf(serverBill, s.discountItems),
      );
      expect(summary.fixed).toBe(true);
      expect(summary.above.map((row) => row.key)).toContain("vat");
    }
  });

  // ใบส่งของกับใบรับเงินมัดจำของบิลเดียวกันยังเป็นเอกสารแบบเดิม
  it("ใบส่งของและใบรับเงินมัดจำไม่ใช่ใบกำกับภาษี", () => {
    const raw = taxBills.find((b) => b.depositAmount);
    expect(asDepositReceipt(asIssued(raw)).taxInvoice).toBeNull();
    expect(server.asDepositReceipt(server.asIssued(raw)).taxInvoice).toBeNull();
    const delivery = taxBills.find((b) => b.deliveryNo);
    expect(asDeliveryNote(asIssued(delivery)).taxInvoice).toBeNull();
  });
});

// ใบอย่างย่อ: ชื่อใบต่างจากเต็มรูป ไม่มีแถวแยกภาษี บอกรวมภาษีแล้วต่อท้ายยอดรวม
describe("ใบกำกับภาษีอย่างย่อตรงกันทั้งสองฝั่ง", () => {
  const cases = [1, 7, 8, 12].map((count) =>
    repairWith(
      Array.from({ length: count }, (_, i) => {
        const [name, categoryName, brand] = names[i % names.length];
        return partLine({ id: i + 1, name, categoryName, brand });
      }),
      {
        depositAmount: count === 8 ? 500 : null,
        depositPaidAt: "2027-01-10T03:00:00.000Z",
        taxInvoice: {
          number: "RE-7001-0004",
          kind: "ABBREVIATED",
          issuedAt: "2027-01-15T04:00:00.000Z",
          vatRate: 7,
          baseAmount: 1121.5,
          vatAmount: 78.5,
          replacesNo: count === 12 ? "RE-7001-0002" : null,
          isCopy: count === 7,
        },
      },
    ),
  );
  it.each(cases.map((b, i) => [i, b]))("ใบอย่างย่อชุดที่ %i", (_, raw) => {
    const client = asIssued(raw);
    const serverBill = server.asIssued(raw);
    expect(receiptDocTitle(client)).toBe("ใบเสร็จรับเงิน/ใบกำกับภาษีอย่างย่อ");
    expect(server.receiptDocTitle(serverBill)).toBe(receiptDocTitle(client));
    expect(server.receiptDocNo(serverBill)).toBe("RE-7001-0004");
    expect(server.isAbbreviatedTaxInvoice(serverBill)).toBe(true);
    const c = buildReceiptPages(client);
    const s = server.receiptPages(serverBill);
    expect(shape(c.pages, (row) => receiptRowName(row, true))).toEqual(
      shape(s.pages, s.rowName),
    );
    const summary = receiptSummaryOf(client, c.discountItems);
    expect(summary).toEqual(
      server.receiptSummaryOf(serverBill, s.discountItems),
    );
    const keys = summary.above.map((row) => row.key);
    expect(keys).not.toContain("vat");
    expect(summary.sum.vatIncluded).toBe(true);
  });
});

describe("สำนักงานใหญ่นำหน้าที่อยู่ร้านตรงกันทั้งสองฝั่ง", () => {
  it.each([
    [{}, false],
    [{ taxInvoice: { kind: "FULL" } }, true],
  ])("%o", (repair, headOffice) => {
    expect(shopAddressOf(repair).startsWith("สำนักงานใหญ่ ")).toBe(headOffice);
    expect(server.shopAddressOf(repair)).toBe(shopAddressOf(repair));
  });
});

describe("ใบเต็มรูปต่อสาขาของผู้ซื้อท้ายชื่อ ตรงกันทั้งสองฝั่ง", () => {
  const company = { name: "บริษัท ก จำกัด", taxId: "0105550123451" };
  it.each([
    [{ customer: company }, "บริษัท ก จำกัด"],
    [
      { customer: company, taxInvoice: { kind: "FULL" } },
      "บริษัท ก จำกัด (สำนักงานใหญ่)",
    ],
    [
      {
        customer: { ...company, branchCode: "00002" },
        taxInvoice: { kind: "FULL" },
      },
      "บริษัท ก จำกัด (สาขาที่ 00002)",
    ],
    [
      { customer: company, taxInvoice: { kind: "ABBREVIATED" } },
      "บริษัท ก จำกัด",
    ],
    [
      {
        customer: { name: "สมศรี", taxId: null },
        taxInvoice: { kind: "FULL" },
      },
      "สมศรี",
    ],
    [
      {
        customer: { ...company, name: "บริษัท ก จำกัด (สำนักงานใหญ่)" },
        taxInvoice: { kind: "FULL" },
      },
      "บริษัท ก จำกัด (สำนักงานใหญ่)",
    ],
  ])("%o", (repair, name) => {
    expect(customerNameOf(repair)).toBe(name);
    expect(server.customerNameOf(repair)).toBe(name);
  });
});
