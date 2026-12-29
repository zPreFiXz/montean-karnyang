const express = require("express");
const router = express.Router();

const validate = require("../middlewares/validate");
const { purchaseTaxInvoiceSchema } = require("../utils/schemas");
const { authCheck, adminCheck } = require("../middlewares/auth");
const {
  getPurchaseTaxReport,
  createPurchaseTaxInvoice,
  updatePurchaseTaxInvoice,
  deletePurchaseTaxInvoice,
} = require("../controllers/purchaseTax");

router.get(
  "/reports/purchase-tax",
  authCheck,
  adminCheck,
  getPurchaseTaxReport,
);
router.post(
  "/purchase-tax-invoices",
  authCheck,
  adminCheck,
  validate(purchaseTaxInvoiceSchema),
  createPurchaseTaxInvoice,
);
router.put(
  "/purchase-tax-invoices/:id",
  authCheck,
  adminCheck,
  validate(purchaseTaxInvoiceSchema),
  updatePurchaseTaxInvoice,
);
router.delete(
  "/purchase-tax-invoices/:id",
  authCheck,
  adminCheck,
  deletePurchaseTaxInvoice,
);

module.exports = router;
