const { createAssistantReply } = require("../services/assistant.service");

const createAssistantMessage = async (req, res) => {
  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({
      message:
        "AI assistant is not configured. Set OPENAI_API_KEY in the backend environment.",
    });
  }

  try {
    const reply = await createAssistantReply(req.body.messages);

    return res.status(200).json({ reply });
  } catch (error) {
    console.error("AI assistant request failed:", error.message);

    return res.status(error.statusCode || 502).json({
      message: "AI assistant is temporarily unavailable.",
    });
  }
};

module.exports = {
  createAssistantMessage,
};
