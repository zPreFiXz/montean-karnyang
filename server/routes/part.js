const express = require("express");
const router = express.Router();

const validate = require("../middlewares/validate");
const {
  partSchema,
  updatePartStockSchema,
  partLabelSchema,
  partLabelPrintSchema,
} = require("../utils/schemas");

const { authCheck } = require("../middlewares/auth");

const {
  listParts,
  createPart,
  updatePart,
  updatePartStock,
  deletePart,
  listPartHints,
  checkPartNumber,
  getNextShopPartNumber,
  previewPartLabel,
  printPartLabel,
} = require("../controllers/part");

router.get("/parts", authCheck, listParts);
router.get("/parts/hints", authCheck, listPartHints);
// วางก่อน "/parts/:id" ไม่งั้นคำว่า check-number จะถูกจับเป็น id
router.get("/parts/check-number", authCheck, checkPartNumber);
router.get("/parts/next-number", authCheck, getNextShopPartNumber);
router.post("/parts", authCheck, validate(partSchema), createPart);
router.put("/parts/:id", authCheck, validate(partSchema), updatePart);
router.patch(
  "/parts/:id/stock",
  authCheck,
  validate(updatePartStockSchema),
  updatePartStock,
);
router.post(
  "/parts/:id/label/preview",
  authCheck,
  validate(partLabelSchema),
  previewPartLabel,
);
router.post(
  "/parts/:id/label/print",
  authCheck,
  validate(partLabelPrintSchema),
  printPartLabel,
);
router.delete("/parts/:id", authCheck, deletePart);

module.exports = router;
