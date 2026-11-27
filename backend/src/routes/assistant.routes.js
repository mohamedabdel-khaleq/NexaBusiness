const express = require("express");
const authMiddleware = require("../middleware/auth.middleware");
const requirePermission = require("../middleware/permission.middleware");
const validate = require("../middleware/validation.middleware");
const { createAssistantMessage } = require("../controllers/assistant.controller");
const { assistantChatSchema } = require("../validators/assistant.validator");

const router = express.Router();

router.post(
  "/chat",
  authMiddleware,
  requirePermission("assistant.use"),
  validate(assistantChatSchema),
  createAssistantMessage
);

module.exports = router;
