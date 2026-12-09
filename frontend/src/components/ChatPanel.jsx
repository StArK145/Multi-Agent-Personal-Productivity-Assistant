"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import ApprovalCard from "@/components/ApprovalCard";
import FormattedMessage from "@/components/FormattedMessage";
import { approveChatAction, sendChatMessage } from "@/lib/api";
import { formatHumanSlot } from "@/lib/dates";

const QUICK_CHIPS = [
  "Plan my day",
  "Summarize unread emails",
  "Check deadline risks",
];

export default function ChatPanel({
  onActionComplete,
  queuedPrompt,
  onClearQueuedPrompt,
}) {
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Hi! Ask me to check your calendar, draft an email, prioritize your tasks, or audit upcoming deadlines.",
      meta: null,
    },
  ]);
  const [input, setInput] = useState("");
  const [threadId, setThreadId] = useState(null);
  const [pendingApproval, setPendingApproval] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleApiResult = useCallback(
    (res) => {
      setThreadId(res.thread_id);
      if (res.status === "needs_approval") {
        setPendingApproval({
          approval_id: res.approval_id,
          action_type: res.action_type,
          payload: res.payload,
        });
      } else {
        setPendingApproval(null);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: res.response || "Done.",
            meta: {
              free_slots: res.calendar_result?.free_slots?.slice(0, 4) || [],
              ranked_tasks:
                res.prioritized_plan?.ranked_tasks?.slice(0, 3) || [],
            },
          },
        ]);
        if (onActionComplete) onActionComplete();
      }
    },
    [onActionComplete]
  );

  const dispatchPrompt = useCallback(
    async (apiText, displayText = null) => {
      const trimmed = apiText.trim();
      if (!trimmed || loading || pendingApproval) return;

      setMessages((prev) => [
        ...prev,
        { role: "user", content: displayText || trimmed, meta: null },
      ]);
      setInput("");
      setLoading(true);
      try {
        const res = await sendChatMessage(trimmed, threadId);
        handleApiResult(res);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `Error: ${err.message || "Failed to reach assistant."}`,
            meta: null,
          },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [loading, pendingApproval, threadId, handleApiResult]
  );

  useEffect(() => {
    if (queuedPrompt) {
      const text = queuedPrompt;
      if (onClearQueuedPrompt) onClearQueuedPrompt();
      dispatchPrompt(text);
    }
  }, [queuedPrompt, onClearQueuedPrompt, dispatchPrompt]);

  function handleSend(e) {
    e.preventDefault();
    dispatchPrompt(input);
  }

  async function handleResolveApproval(approvalId, approved, editedPayload) {
    setLoading(true);
    try {
      const res = await approveChatAction(approvalId, approved, editedPayload);
      handleApiResult(res);
    } catch (err) {
      setPendingApproval(null);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Approval error: ${err.message || "Failed to resume action."}`,
          meta: null,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="relative flex h-full flex-col rounded-[28px] bg-[#EAEAE6] p-4 shadow-inner">
      {/* Floating Burnt-Orange AI Chatbot Pill */}
      <div className="mb-3 flex items-center justify-between">
        <div className="w-16" />
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E85D3F] px-4 py-1.5 text-xs font-semibold text-white shadow-md">
          <Sparkles className="h-3.5 w-3.5" />
          GravityAgent
        </div>
        <div className="w-16 text-right">
          {threadId && (
            <button
              onClick={() => {
                setThreadId(null);
                setPendingApproval(null);
                setMessages([
                  {
                    role: "assistant",
                    content: "Started a new conversation thread.",
                    meta: null,
                  },
                ]);
              }}
              className="text-[11px] font-medium text-neutral-500 hover:text-neutral-900"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Chat Feed */}
      <div className="thin-scrollbar flex-1 space-y-3 overflow-y-auto overflow-x-hidden px-1 pr-2">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${
              msg.role === "user" ? "items-end" : "items-start"
            }`}
          >
            <div
              className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                msg.role === "user"
                  ? "bg-[#DEDED9] text-neutral-800 break-words [overflow-wrap:anywhere]"
                  : "bg-white text-neutral-800"
              }`}
            >
              {msg.role === "assistant" ? (
                <FormattedMessage content={msg.content} />
              ) : (
                msg.content
              )}
            </div>

            {/* Inline Rich Mini-Cards (Free Slots / Prioritized Tasks) */}
            {msg.meta?.free_slots?.length > 0 && (
              <div className="mt-2 flex max-w-[92%] flex-wrap gap-1.5">
                {msg.meta.free_slots.map((slot, sIdx) => {
                  const humanLabel = formatHumanSlot(slot.start, slot.end);
                  return (
                    <button
                      key={sIdx}
                      onClick={() =>
                        dispatchPrompt(
                          `Schedule a focus block from ${slot.start} to ${slot.end}`,
                          `Schedule a focus block on ${humanLabel}`
                        )
                      }
                      className="rounded-xl bg-white px-2.5 py-1.5 text-[11px] font-medium text-neutral-700 shadow-sm ring-1 ring-black/5 transition hover:bg-[#E85D3F] hover:text-white"
                    >
                      {humanLabel} ({slot.duration_mins}m)
                    </button>
                  );
                })}
              </div>
            )}

            {msg.meta?.ranked_tasks?.length > 0 && (
              <div className="mt-2 grid w-full max-w-[92%] grid-cols-1 gap-1.5 sm:grid-cols-3">
                {msg.meta.ranked_tasks.map((t) => (
                  <div
                    key={t.task_id}
                    className="rounded-2xl bg-white p-2.5 text-xs shadow-sm ring-1 ring-black/5"
                  >
                    <p className="truncate font-semibold text-neutral-900">
                      {t.title}
                    </p>
                    <p className="mt-0.5 text-[10px] font-medium text-[#E85D3F]">
                      {t.quadrant} · {t.priority_score}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {pendingApproval && (
          <ApprovalCard
            key={pendingApproval.approval_id}
            approval={pendingApproval}
            onResolve={handleResolveApproval}
            loading={loading}
          />
        )}

        {loading && !pendingApproval && (
          <div className="inline-flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2 text-xs text-neutral-500 shadow-sm">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E85D3F]" />
            Coordinating agents...
          </div>
        )}
      </div>

      {/* Quick Prompt Chips */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {QUICK_CHIPS.map((chip) => (
          <button
            key={chip}
            disabled={loading || Boolean(pendingApproval)}
            onClick={() => dispatchPrompt(chip)}
            className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-medium text-neutral-700 shadow-sm transition hover:bg-white disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Rounded Pill Input */}
      <form
        onSubmit={handleSend}
        className="mt-2 flex items-center gap-2 rounded-full bg-white p-1.5 pl-4 shadow-sm ring-1 ring-black/5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading || Boolean(pendingApproval)}
          placeholder={
            pendingApproval
              ? "Approve or reject the pending action above..."
              : "Type something..."
          }
          className="flex-1 bg-transparent text-sm text-neutral-900 outline-none placeholder:text-neutral-400 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={loading || Boolean(pendingApproval) || !input.trim()}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#242426] text-white transition hover:bg-[#E85D3F] disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </section>
  );
}
