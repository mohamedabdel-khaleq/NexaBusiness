const assert = require("node:assert/strict");
const { after, test } = require("node:test");
const { createAssistantReply } = require("../src/services/assistant.service");
const { assistantChatSchema } = require("../src/validators/assistant.validator");

const originalFetch = global.fetch;
const originalApiKey = process.env.GEMINI_API_KEY;
const originalModel = process.env.GEMINI_MODEL;

after(() => {
  global.fetch = originalFetch;

  if (originalApiKey === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = originalApiKey;
  }

  if (originalModel === undefined) {
    delete process.env.GEMINI_MODEL;
  } else {
    process.env.GEMINI_MODEL = originalModel;
  }
});

const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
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

test("assistant sends only chat messages to the configured Gemini provider", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GEMINI_MODEL = "test-model";

  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return jsonResponse({
      candidates: [
        {
          content: {
            role: "model",
            parts: [{ text: "Count stock weekly." }],
          },
          finishReason: "STOP",
        },
      ],
    });
  };

  const reply = await createAssistantReply([
    { role: "user", content: "How often should I count stock?" },
    { role: "assistant", content: "A weekly count is a good starting point." },
    { role: "user", content: "How should I begin?" },
  ]);

  assert.equal(reply, "Count stock weekly.");
  assert.match(
    request.url,
    /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/test-model:generateContent/
  );
  assert.equal(
    new Headers(request.options.headers).get("x-goog-api-key"),
    "test-gemini-key"
  );
  const body = JSON.parse(request.options.body);
  assert.match(body.systemInstruction.parts[0].text, /do not have access/i);
  assert.deepEqual(body.contents, [
    {
      role: "user",
      parts: [{ text: "How often should I count stock?" }],
    },
    {
      role: "model",
      parts: [{ text: "A weekly count is a good starting point." }],
    },
    { role: "user", parts: [{ text: "How should I begin?" }] },
  ]);
});

test("assistant defaults to the current Gemini flash model when none is configured", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  delete process.env.GEMINI_MODEL;

  let requestUrl;
  global.fetch = async (url) => {
    requestUrl = url;
    return jsonResponse({
      candidates: [
        {
          content: {
            role: "model",
            parts: [{ text: "OK" }],
          },
          finishReason: "STOP",
        },
      ],
    });
  };

  await createAssistantReply([{ role: "user", content: "Check default model." }]);

  assert.match(requestUrl, /models\/gemini-3\.8-flash:generateContent/);
});

test("assistant treats the example key as unconfigured without calling the provider", async () => {
  process.env.GEMINI_API_KEY = "your_gemini_api_key_here";
  let fetchCalled = false;
  global.fetch = async () => {
    fetchCalled = true;
    return jsonResponse({});
  };

  await assert.rejects(
    createAssistantReply([{ role: "user", content: "Check configuration." }]),
    (error) => error.statusCode === 503
  );
  assert.equal(fetchCalled, false);
});

test("assistant converts provider rate limits into a retryable service error", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  global.fetch = async () =>
    jsonResponse({ error: { code: 429, message: "Rate limited" } }, 429);

  await assert.rejects(
    createAssistantReply([{ role: "user", content: "Help plan inventory." }]),
    (error) =>
      error.statusCode === 503 &&
      /try again shortly/i.test(error.publicMessage)
  );
});

test("assistant reports provider timeouts with a safe gateway timeout", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  global.fetch = async () => {
    const error = new Error("Request timed out");
    error.name = "TimeoutError";
    throw error;
  };

  await assert.rejects(
    createAssistantReply([{ role: "user", content: "Try a short response." }]),
    (error) => {
      assert.equal(error.statusCode, 504);
      assert.match(error.publicMessage, /too long to respond/i);
      assert.doesNotMatch(error.message, /test-gemini-key/);
      return true;
    }
  );
});

test("assistant preserves provider gateway timeouts as a safe 504", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  global.fetch = async () =>
    jsonResponse({ error: { code: 504, message: "Private gateway detail" } }, 504);

  await assert.rejects(
    createAssistantReply([{ role: "user", content: "Try a short response." }]),
    (error) => {
      assert.equal(error.statusCode, 504);
      assert.match(error.publicMessage, /temporarily unavailable/i);
      assert.doesNotMatch(error.message, /Private gateway detail/);
      return true;
    }
  );
});

test("assistant reports rejected provider credentials without exposing them", async () => {
  const testKey = "invalid-test-key";
  process.env.GEMINI_API_KEY = testKey;
  global.fetch = async () =>
    jsonResponse(
      {
        error: {
          code: 401,
          message: `Rejected credential ${testKey}`,
          status: "UNAUTHENTICATED",
        },
      },
      401
    );

  await assert.rejects(
    createAssistantReply([{ role: "user", content: "Check configuration." }]),
    (error) => {
      assert.equal(error.statusCode, 503);
      assert.match(error.publicMessage, /check GEMINI_API_KEY/i);
      assert.doesNotMatch(error.message, new RegExp(testKey));
      assert.doesNotMatch(error.publicMessage, new RegExp(testKey));
      return true;
    }
  );
});

test("assistant reports an unavailable model without exposing provider details", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  global.fetch = async () =>
    jsonResponse(
      { error: { code: 404, message: "Private model detail" } },
      404
    );

  await assert.rejects(
    createAssistantReply([{ role: "user", content: "Check configuration." }]),
    (error) => {
      assert.equal(error.statusCode, 502);
      assert.match(error.publicMessage, /check GEMINI_MODEL/i);
      assert.doesNotMatch(error.message, /Private model detail/);
      return true;
    }
  );
});

test("assistant hides provider details for other Gemini API failures", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  global.fetch = async () =>
    jsonResponse(
      { error: { code: 500, message: "Private provider detail" } },
      500
    );

  await assert.rejects(
    createAssistantReply([{ role: "user", content: "Check configuration." }]),
    (error) => {
      assert.equal(error.statusCode, 502);
      assert.equal(
        error.publicMessage,
        "AI assistant is temporarily unavailable."
      );
      assert.doesNotMatch(error.message, /Private provider detail/);
      return true;
    }
  );
});
