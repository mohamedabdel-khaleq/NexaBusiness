const assert = require("node:assert/strict");
const { after, test } = require("node:test");
const { createAssistantReply } = require("../src/services/assistant.service");
const { assistantChatSchema } = require("../src/validators/assistant.validator");

const originalFetch = global.fetch;
const originalApiKey = process.env.OPENAI_API_KEY;
const originalModel = process.env.OPENAI_MODEL;

after(() => {
  global.fetch = originalFetch;

  if (originalApiKey === undefined) {
    delete process.env.OPENAI_API_KEY;
  } else {
    process.env.OPENAI_API_KEY = originalApiKey;
  }

  if (originalModel === undefined) {
    delete process.env.OPENAI_MODEL;
  } else {
    process.env.OPENAI_MODEL = originalModel;
  }
});

test("assistant validates a bounded conversation ending with a user message", () => {
  assert.equal(
    assistantChatSchema.safeParse({
      messages: [{ role: "user", content: "Plan a stock count." }],
    }).success,
    true
  );
  assert.equal(
    assistantChatSchema.safeParse({
      messages: [{ role: "assistant", content: "I can help." }],
    }).success,
    false
  );
  assert.equal(
    assistantChatSchema.safeParse({
      messages: Array.from({ length: 9 }, () => ({
        role: "user",
        content: "Question",
      })),
    }).success,
    false
  );
});

test("assistant sends only chat messages to the configured provider", async () => {
  process.env.OPENAI_API_KEY = "test-key";
  process.env.OPENAI_MODEL = "test-model";

  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      json: async () => ({
        output: [
          {
            content: [{ type: "output_text", text: "Count stock weekly." }],
          },
        ],
      }),
    };
  };

  const reply = await createAssistantReply([
    { role: "user", content: "How often should I count stock?" },
  ]);

  assert.equal(reply, "Count stock weekly.");
  assert.equal(request.url, "https://api.openai.com/v1/responses");
  assert.equal(request.options.headers.Authorization, "Bearer test-key");
  const body = JSON.parse(request.options.body);
  assert.equal(body.model, "test-model");
  assert.match(body.instructions, /do not have access/i);
  assert.deepEqual(body.input, [
    { role: "user", content: "How often should I count stock?" },
  ]);
});

test("assistant converts provider rate limits into a retryable service error", async () => {
  process.env.OPENAI_API_KEY = "test-key";
  global.fetch = async () => ({ ok: false, status: 429 });

  await assert.rejects(
    createAssistantReply([{ role: "user", content: "Help plan inventory." }]),
    (error) => error.statusCode === 503
  );
});
