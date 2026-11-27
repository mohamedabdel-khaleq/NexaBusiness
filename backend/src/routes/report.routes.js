const express = require("express");

const {
  getSalesReportController,
  getSalesTrendController,
} = require("../controllers/report.controller");

const authMiddleware = require("../middleware/auth.middleware");
const requirePermission = require("../middleware/permission.middleware");

const router = express.Router();

router.get(
  "/sales/trend",
  authMiddleware,
  requirePermission("sales.read"),
  getSalesTrendController
);

router.get(
  "/sales",
  authMiddleware,
  requirePermission("sales.read"),
  getSalesReportController
);

module.exports = router;