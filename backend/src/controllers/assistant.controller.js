const {
  createAssistantReply,
  getConfiguredApiKey,
} = require("../services/assistant.service");

const createAssistantMessage = async (req, res) => {
  if (!getConfiguredApiKey()) {
    return res.status(503).json({
      message:
        "AI assistant is not configured. Set a valid GEMINI_API_KEY in backend/.env or the backend environment.",
    });
  }

  try {
    const reply = await createAssistantReply(req.body.messages);

    return res.status(200).json({ reply });
  } catch (error) {
    console.error("AI assistant request failed:", error.statusCode || "unknown");

    return res.status(error.statusCode || 502).json({
      message: error.publicMessage || "AI assistant is temporarily unavailable.",
    });
  }
};

module.exports = {
  createAssistantMessage,
};
