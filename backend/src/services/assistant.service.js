const { GoogleGenAI } = require("@google/genai");

const getConfiguredApiKey = () => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (
    !apiKey ||
    /^(your_gemini_api_key_here|replace_me|placeholder)$/i.test(apiKey)
  ) {
    return null;
  }

  return apiKey;
};

const createProviderError = (status) => {
  const error = new Error("Gemini provider request failed");
  if (status === 401 || status === 403) {
    error.statusCode = 503;
    error.publicMessage =
      "Gemini rejected the configured credentials or model access. Check GEMINI_API_KEY and GEMINI_MODEL.";
  } else if (status === 429) {
    error.statusCode = 503;
    error.publicMessage = "Gemini is rate limited. Please try again shortly.";
  } else if (status === 404) {
    error.statusCode = 502;
    error.publicMessage =
      "The configured Gemini model is unavailable. Check GEMINI_MODEL and model access.";
  } else if (status === 503 || status === 504) {
    error.statusCode = status;
    error.publicMessage =
      "Gemini is temporarily unavailable. Please try again shortly.";
  } else {
    error.statusCode = 502;
    error.publicMessage = "AI assistant is temporarily unavailable.";
  }

  return error;
};

const createTimeoutError = () => {
  const error = new Error("Gemini request timed out");
  error.statusCode = 504;
  error.publicMessage = "Gemini took too long to respond. Please try again.";
  return error;
};

const createAssistantReply = async (messages) => {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    const error = new Error("GEMINI_API_KEY is missing or still a placeholder");
    error.statusCode = 503;
    error.publicMessage =
      "AI assistant is not configured. Set a valid GEMINI_API_KEY in backend/.env or the backend environment.";
    throw error;
  }

  const ai = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      fetch: global.fetch,
      retryOptions: { attempts: 1 },
      timeout: 90_000,
    },
  });

  let response;
  try {
    response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash",
      contents: messages.map(({ role, content }) => ({
        role: role === "assistant" ? "model" : "user",
        parts: [{ text: content }],
      })),
      config: {
        systemInstruction:
          "You are NexaBusiness Assistant. Give concise, practical business operations guidance. You do not have access to the user's NexaBusiness database; never claim to have checked real sales, customers, stock, or account data. Ask users not to share passwords, payment credentials, or unnecessary personal data.",
      },
    });
  } catch (providerError) {
    if (
      providerError?.name === "TimeoutError" ||
      providerError?.name === "AbortError"
    ) {
      throw createTimeoutError();
    }

    throw createProviderError(providerError?.status);
  }

  const answer = response.text?.trim();
  if (!answer) {
    throw createProviderError();
  }

  return answer;
};

module.exports = {
  createAssistantReply,
  getConfiguredApiKey,
};
