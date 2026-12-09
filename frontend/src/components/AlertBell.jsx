"use client";

import { useState } from "react";
import { Bell, Check } from "lucide-react";

const SEVERITY_STYLES = {
  overdue: "bg-rose-50 text-rose-700 border-rose-200",
  critical: "bg-amber-50 text-amber-700 border-amber-200",
  warning: "bg-yellow-50 text-yellow-700 border-yellow-200",
};

export default function AlertBell({ alerts, onMarkAlertRead }) {
  const [open, setOpen] = useState(false);
  const unreadCount = alerts.filter((a) => !a.is_read).length;

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="relative rounded-full bg-white p-2.5 text-neutral-700 shadow-sm ring-1 ring-black/5 transition hover:text-[#E85D3F]"
        aria-label="Deadline Alerts"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-[#E85D3F] px-1 text-[10px] font-bold text-white">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 rounded-3xl border border-neutral-200 bg-white p-4 shadow-xl">
          <div className="mb-2 flex items-center justify-between border-b border-neutral-100 pb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Deadline Alerts ({unreadCount} unread)
            </span>
          </div>

          {alerts.length === 0 ? (
            <p className="py-4 text-center text-xs text-neutral-400">
              No deadline alerts right now.
            </p>
          ) : (
            <ul className="max-h-80 space-y-2 overflow-y-auto">
              {alerts.map((alert) => (
                <li
                  key={alert.id}
                  className={`rounded-2xl border p-3 text-xs ${
                    alert.is_read
                      ? "border-neutral-100 bg-neutral-50 opacity-60"
                      : "border-neutral-200 bg-[#F7F7F5]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        SEVERITY_STYLES[alert.severity] ||
                        "border-neutral-200 bg-neutral-100 text-neutral-600"
                      }`}
                    >
                      {alert.severity}
                    </span>
                    <span className="text-[11px] text-neutral-500">
                      Slack: {alert.slack_hours}h
                    </span>
                  </div>
                  <p className="mt-1.5 font-semibold text-neutral-900">
                    {alert.task_title || "Task"}
                  </p>
                  {alert.ai_recommendation && (
                    <p className="mt-1 text-neutral-600">
                      {alert.ai_recommendation}
                    </p>
                  )}
                  {!alert.is_read && (
                    <button
                      onClick={() => onMarkAlertRead(alert.id)}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#E85D3F] hover:underline"
                    >
                      <Check className="h-3 w-3" />
                      Mark read
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
