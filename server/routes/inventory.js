const express = require("express");
const router = express.Router();

const { authCheck } = require("../middlewares/auth");

const {
  listInventory,
  getInventory,
  listInventoryRepairs,
  listUnits,
  listVehicleSuggestions,
  getOilUsage,
  listBrokenImages,
} = require("../controllers/inventory");

router.get("/inventory", authCheck, listInventory);
// วางก่อน "/inventory/:id" ไม่งั้นคำว่า units / vehicle-suggestions / oil-usage / broken-images จะถูกจับเป็น id
router.get("/inventory/units", authCheck, listUnits);
router.get("/inventory/vehicle-suggestions", authCheck, listVehicleSuggestions);
router.get("/inventory/oil-usage", authCheck, getOilUsage);
router.get("/inventory/broken-images", authCheck, listBrokenImages);
// วางก่อน "/inventory/:id" ไม่งั้นคำว่า part/service จะถูกจับเป็น id
router.get("/inventory/:type/:id/repairs", authCheck, listInventoryRepairs);
router.get("/inventory/:id", authCheck, getInventory);

module.exports = router;
