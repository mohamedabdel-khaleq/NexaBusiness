const express = require("express");

const {
  getDashboard,
} = require("../controllers/dashboard.controller");

const authMiddleware = require("../middleware/auth.middleware");
const requirePermission = require("../middleware/permission.middleware");

const router = express.Router();

router.get(
  "/",
  authMiddleware,
  requirePermission("sales.read"),
  getDashboard
);

module.exports = router;