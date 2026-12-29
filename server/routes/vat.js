const express = require("express");
const router = express.Router();

const validate = require("../middlewares/validate");
const { vatSettingSchema } = require("../utils/schemas");
const { authCheck, adminCheck } = require("../middlewares/auth");
const {
  getVatSetting,
  updateVatSetting,
  getSalesTaxReport,
} = require("../controllers/vat");

router.get("/vat-setting", authCheck, getVatSetting);
router.put(
  "/vat-setting",
  authCheck,
  adminCheck,
  validate(vatSettingSchema),
  updateVatSetting,
);
router.get("/reports/sales-tax", authCheck, adminCheck, getSalesTaxReport);

module.exports = router;
