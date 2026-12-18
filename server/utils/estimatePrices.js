// ใบเสนอราคายังไม่เริ่มงาน ราคาอะไหล่ตามราคาขายในสต็อกเสมอ ลูกค้ากลับมาทำทีหลังได้ราคาปัจจุบัน
// บริการไม่ทำ เพราะราคาในสต็อกส่วนใหญ่เป็น 0 ให้ช่างกรอกเองในบิล

const billTotalOf = (items) =>
  Math.round(
    items.reduce(
      (sum, item) => sum + item.unitPrice * Number(item.quantity),
      0,
    ),
  );

const syncEstimatePartPrices = async (tx, partId, newPrice) => {
  const lines = await tx.repairItem.findMany({
    where: {
      partId,
      unitPrice: { not: newPrice },
      repair: { status: "ESTIMATE" },
    },
    select: { repairId: true },
  });
  const repairIds = [...new Set(lines.map((line) => line.repairId))];
  if (!repairIds.length) return 0;

  await tx.repairItem.updateMany({
    where: {
      partId,
      unitPrice: { not: newPrice },
      repairId: { in: repairIds },
    },
    data: { unitPrice: newPrice },
  });
  const repairs = await tx.repair.findMany({
    where: { id: { in: repairIds } },
    select: {
      id: true,
      repairItems: { select: { unitPrice: true, quantity: true } },
    },
  });
  for (const repair of repairs) {
    await tx.repair.update({
      where: { id: repair.id },
      data: { totalPrice: billTotalOf(repair.repairItems) },
    });
  }
  return repairIds.length;
};

module.exports = { billTotalOf, syncEstimatePartPrices };
