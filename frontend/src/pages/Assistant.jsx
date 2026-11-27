import { useState } from "react";
import { Bot, Send, Sparkles } from "lucide-react";
import API from "../services/api";

function Assistant() {
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  const sendMessage = async (event) => {
    event.preventDefault();
    const content = question.trim();

    if (!content || isSending) {
      return;
    }

    const nextMessages = [...messages, { role: "user", content }].slice(-8);
    setMessages(nextMessages);
    setQuestion("");
    setError("");
    setIsSending(true);

    try {
      const { data } = await API.post("/assistant/chat", {
        messages: nextMessages,
      });

      setMessages((current) =>
        [...current, { role: "assistant", content: data.reply }].slice(-8)
      );
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          "Unable to reach the assistant. Please try again."
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-sm font-medium text-blue-600">AI workspace</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Business Assistant
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Ask for general help with planning, operations, and business
          workflows.
        </p>
      </header>

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
        Do not include passwords, payment details, customer personal
        information, or other sensitive data. Messages are sent to the
        configured AI provider. The assistant does not access your business
        database.
      </div>

      <section
        aria-label="Assistant conversation"
        className="flex min-h-[420px] flex-col rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex items-center gap-3 border-b border-slate-100 p-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Sparkles size={19} />
          </div>
          <div>
            <h2 className="font-semibold text-slate-900">NexaBusiness AI</h2>
            <p className="text-xs text-slate-500">
              General guidance; no live account data
            </p>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite">
          {messages.length === 0 && (
            <div className="flex h-full min-h-56 flex-col items-center justify-center text-center">
              <Bot size={32} className="text-blue-500" />
              <p className="mt-3 font-semibold text-slate-800">
                What would you like help with?
              </p>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                Try asking for a stock-count checklist or a framework for
                planning next month’s promotions.
              </p>
            </div>
          )}

          {messages.map((message, index) => (
            <div
              key={`${message.role}-${index}`}
              className={`flex ${
                message.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <p
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${
                  message.role === "user"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-100 text-slate-800"
                }`}
              >
                {message.content}
              </p>
            </div>
          ))}

          {isSending && (
            <p className="text-sm text-slate-500" role="status">
              Assistant is responding…
            </p>
          )}

          {error && (
            <p
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              role="alert"
            >
              {error}
            </p>
          )}
        </div>

        <form
          onSubmit={sendMessage}
          className="flex items-end gap-3 border-t border-slate-100 p-4 sm:p-5"
        >
          <label className="sr-only" htmlFor="assistant-question">
            Your message
          </label>
          <textarea
            id="assistant-question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={2000}
            rows={2}
            placeholder="Ask a general business question..."
            className="min-h-12 flex-1 resize-y rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
          <button
            type="submit"
            disabled={!question.trim() || isSending}
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send size={16} />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </section>
    </div>
  );
}

export default Assistant;
