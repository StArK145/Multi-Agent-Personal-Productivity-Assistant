"use client";

import { useState } from "react";
import { AlertTriangle, Calendar, Check, Mail, X } from "lucide-react";
import {
  formatHumanSlot,
  isoToLocalInput,
  localInputToIso,
} from "@/lib/dates";

export default function ApprovalCard({ approval, onResolve, loading }) {
  const { approval_id, action_type, payload } = approval;
  const isEvent = action_type === "create_event";

  const [formState, setFormState] = useState(() => {
    if (isEvent) {
      return {
        summary: payload?.summary || "",
        start_local: isoToLocalInput(payload?.start_iso),
        end_local: isoToLocalInput(payload?.end_iso),
        description: payload?.description || "",
      };
    }
    return {
      to: payload?.to || "",
      subject: payload?.subject || "",
      body: payload?.body || "",
    };
  });

  function updateField(field, value) {
    setFormState((prev) => ({ ...prev, [field]: value }));
  }

  function handleApprove() {
    if (isEvent) {
      onResolve(approval_id, true, {
        summary: formState.summary,
        start_iso: localInputToIso(formState.start_local) || payload?.start_iso,
        end_iso: localInputToIso(formState.end_local) || payload?.end_iso,
        description: formState.description,
      });
    } else {
      onResolve(approval_id, true, formState);
    }
  }

  const previewRange = isEvent
    ? formatHumanSlot(
        localInputToIso(formState.start_local) || payload?.start_iso,
        localInputToIso(formState.end_local) || payload?.end_iso
      )
    : "";

  return (
    <div className="my-2 rounded-2xl border border-[#E85D3F]/30 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[#E85D3F]">
          {isEvent ? (
            <Calendar className="h-4 w-4" />
          ) : (
            <Mail className="h-4 w-4" />
          )}
          <span className="text-[11px] font-bold uppercase tracking-wider">
            Approval Required · {action_type.replace("_", " ")}
          </span>
        </div>
      </div>

      {isEvent && previewRange && (
        <p className="mt-1.5 text-xs font-medium text-neutral-700">
          {previewRange}
        </p>
      )}

      {isEvent && payload?.conflicts?.length > 0 && (
        <div className="mt-2 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            Conflict detected with{" "}
            {payload.conflicts.map((c) => c.summary).join(", ")}
          </div>
        </div>
      )}

      <div className="mt-3 space-y-2.5 text-xs">
        {isEvent ? (
          <>
            <div>
              <label className="block font-medium text-neutral-500">
                Event Title
              </label>
              <input
                type="text"
                value={formState.summary}
                onChange={(e) => updateField("summary", e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-200 bg-[#F7F7F5] px-2.5 py-1.5 text-neutral-900 outline-none focus:border-[#E85D3F] focus:bg-white"
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="block font-medium text-neutral-500">
                  Start Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={formState.start_local}
                  onChange={(e) => updateField("start_local", e.target.value)}
                  className="mt-1 w-full rounded-xl border border-neutral-200 bg-[#F7F7F5] px-2.5 py-1.5 text-neutral-900 outline-none focus:border-[#E85D3F] focus:bg-white"
                />
              </div>
              <div>
                <label className="block font-medium text-neutral-500">
                  End Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={formState.end_local}
                  onChange={(e) => updateField("end_local", e.target.value)}
                  className="mt-1 w-full rounded-xl border border-neutral-200 bg-[#F7F7F5] px-2.5 py-1.5 text-neutral-900 outline-none focus:border-[#E85D3F] focus:bg-white"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-neutral-500">
                Description
              </label>
              <textarea
                rows={2}
                value={formState.description}
                onChange={(e) => updateField("description", e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-200 bg-[#F7F7F5] px-2.5 py-1.5 text-neutral-900 outline-none focus:border-[#E85D3F] focus:bg-white"
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <label className="block font-medium text-neutral-500">To</label>
              <input
                type="email"
                value={formState.to}
                onChange={(e) => updateField("to", e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-200 bg-[#F7F7F5] px-2.5 py-1.5 text-neutral-900 outline-none focus:border-[#E85D3F] focus:bg-white"
              />
            </div>
            <div>
              <label className="block font-medium text-neutral-500">
                Subject
              </label>
              <input
                type="text"
                value={formState.subject}
                onChange={(e) => updateField("subject", e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-200 bg-[#F7F7F5] px-2.5 py-1.5 text-neutral-900 outline-none focus:border-[#E85D3F] focus:bg-white"
              />
            </div>
            <div>
              <label className="block font-medium text-neutral-500">Body</label>
              <textarea
                rows={4}
                value={formState.body}
                onChange={(e) => updateField("body", e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-200 bg-[#F7F7F5] px-2.5 py-1.5 text-neutral-900 outline-none focus:border-[#E85D3F] focus:bg-white"
              />
            </div>
          </>
        )}
      </div>

      <div className="mt-4 flex items-center gap-2">
        <button
          disabled={loading}
          onClick={handleApprove}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#E85D3F] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#d44d30] disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" />
          Approve &amp; Execute
        </button>
        <button
          disabled={loading}
          onClick={() => onResolve(approval_id, false, null)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#EAEAE6] px-4 py-1.5 text-xs font-semibold text-neutral-700 transition hover:bg-neutral-300 disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
          Reject
        </button>
      </div>
    </div>
  );
}
