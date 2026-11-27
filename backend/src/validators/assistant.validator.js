const { z } = require("zod");

const assistantChatSchema = z
  .object({
    messages: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().trim().min(1).max(2000),
        })
      )
      .min(1)
      .max(8),
  })
  .refine(
    (value) => value.messages[value.messages.length - 1].role === "user",
    {
      message: "The latest message must be from the user",
      path: ["messages"],
    }
  );

module.exports = {
  assistantChatSchema,
};
