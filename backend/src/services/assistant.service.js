const createAssistantReply = async (messages) => {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      instructions:
        "You are NexaBusiness Assistant. Give concise, practical business operations guidance. You do not have access to the user's NexaBusiness database; never claim to have checked real sales, customers, stock, or account data. Ask users not to share passwords, payment credentials, or unnecessary personal data.",
      input: messages.map(({ role, content }) => ({ role, content })),
    }),
  });

  if (!response.ok) {
    const error = new Error("AI provider request failed");
    error.statusCode = response.status === 429 ? 503 : 502;
    throw error;
  }

  const result = await response.json();
  const answer = result.output
    ?.flatMap((item) => item.content || [])
    .find((item) => item.type === "output_text")?.text;

  if (typeof answer !== "string" || !answer.trim()) {
    throw new Error("AI provider returned no text");
  }

  return answer.trim();
};

module.exports = {
  createAssistantReply,
};
