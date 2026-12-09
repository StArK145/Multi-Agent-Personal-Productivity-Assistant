"use client";

import { useState } from "react";
import {
  Calendar,
  Clock,
  ListChecks,
  Mail,
  RefreshCw,
  Zap,
} from "lucide-react";

export default function ProductivitySummary({
  tasks,
  alerts,
  googleConnected,
  onQuickPrompt,
  onConnectGoogle,
  onDismissAlert,
}) {
  const [timeframe, setTimeframe] = useState("Weekly");

  const totalTasks = tasks.length;
  const doneTasks = tasks.filter((t) => t.status === "done").length;
  const openTasks = tasks.filter((t) => t.status !== "done");
  const pct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  const doFirstCount = openTasks.filter(
    (t) => t.quadrant === "Do First" || (t.impact >= 3 && t.urgency >= 3)
  ).length;
  const scheduleCount = openTasks.filter(
    (t) => t.quadrant === "Schedule" || (t.impact >= 3 && t.urgency < 3)
  ).length;

  const totalOpenMins = openTasks.reduce(
    (sum, t) => sum + (t.estimated_mins || 30),
    0
  );
  const effortHours = (totalOpenMins / 60).toFixed(1);

  const urgentAlert = alerts.find(
    (a) => !a.is_read && (a.severity === "overdue" || a.severity === "critical")
  );

  // Bar heights derived from Eisenhower / status buckets
  const barCounts = [
    openTasks.filter((t) => t.impact === 1).length,
    openTasks.filter((t) => t.impact === 2).length,
    openTasks.filter((t) => t.impact === 3).length,
    openTasks.filter((t) => t.impact === 4).length,
    openTasks.filter((t) => t.impact === 5).length,
    doneTasks,
  ];
  const maxBar = Math.max(1, ...barCounts);

  const quickActions = [
    {
      label: "Prioritize",
      icon: ListChecks,
      onClick: () =>
        onQuickPrompt("Prioritize my open tasks using the Eisenhower Matrix."),
    },
    {
      label: "Free Slots",
      icon: Calendar,
      onClick: () =>
        onQuickPrompt("What free slots do I have on my calendar this week?"),
    },
    {
      label: "Inbox",
      icon: Mail,
      onClick: () => onQuickPrompt("Summarize my recent unread emails."),
    },
    {
      label: "Deadlines",
      icon: Clock,
      onClick: () =>
        onQuickPrompt("Audit my upcoming task deadlines against my calendar."),
    },
    {
      label: googleConnected ? "Synced" : "Sync",
      icon: RefreshCw,
      onClick: onConnectGoogle,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Hero + Daily Progress Card */}
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-neutral-900 sm:text-4xl">
          Let&apos;s start
          <br />
          strong!
        </h1>

        <div className="mt-4 rounded-3xl bg-[#EAEAE6] p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium leading-snug text-neutral-800">
              You&apos;re {pct}% to your
              <br />
              task goal
            </p>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E85D3F] text-white shadow-sm">
              <Zap className="h-4 w-4" />
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <div className="h-6 flex-1 overflow-hidden rounded-full bg-white/60 p-1">
              <div
                className="h-full rounded-full bg-white shadow-sm transition-all duration-300"
                style={{ width: `${Math.max(pct, 8)}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-neutral-700">
              {doneTasks}
              <span className="text-neutral-400">/{totalTasks || 0}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Proactive Burnt-Orange Deadline Alert Banner */}
      {urgentAlert && (
        <div className="rounded-3xl bg-[#E85D3F] p-4 text-white shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
            {urgentAlert.severity} Deadline Alert · Slack {urgentAlert.slack_hours}h
          </p>
          <p className="mt-1 text-sm font-medium leading-snug">
            {urgentAlert.task_title || "Upcoming task"}:{" "}
            {urgentAlert.ai_recommendation ||
              "Not enough calendar slack before deadline."}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button
              onClick={() => onDismissAlert(urgentAlert.id)}
              className="flex-1 rounded-full bg-white/20 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/30"
            >
              Dismiss
            </button>
            <button
              onClick={() =>
                onQuickPrompt(
                  `Schedule a focus block on my calendar for "${
                    urgentAlert.task_title || "my urgent task"
                  }"`
                )
              }
              className="flex-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-neutral-900 transition hover:bg-neutral-100"
            >
              Auto-Schedule
            </button>
          </div>
        </div>
      )}

      {/* 5 Circular Quick-Action Pills */}
      <div className="grid grid-cols-5 gap-2">
        {quickActions.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              onClick={item.onClick}
              className="group flex flex-col items-center gap-1.5 rounded-2xl bg-[#EAEAE6]/70 py-3 transition hover:bg-white hover:shadow-sm"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#242426] text-white transition group-hover:bg-[#E85D3F]">
                <Icon className="h-3.5 w-3.5" />
              </span>
              <span className="text-[11px] font-medium text-neutral-600">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Summary Bento Row */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-neutral-900">Summary</h2>
          <div className="flex rounded-full bg-[#EAEAE6] p-0.5 text-[11px]">
            {["Daily", "Weekly", "Monthly"].map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`rounded-full px-2.5 py-1 font-medium transition ${
                  timeframe === tf
                    ? "bg-white text-neutral-900 shadow-sm"
                    : "text-neutral-500 hover:text-neutral-800"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {/* Card 1: Eisenhower Rings */}
          <div className="flex items-center justify-between rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5">
            <svg viewBox="0 0 64 64" className="h-14 w-14 shrink-0">
              <circle
                cx="32"
                cy="32"
                r="24"
                fill="none"
                stroke="#EFEFEA"
                strokeWidth="5"
              />
              <circle
                cx="32"
                cy="32"
                r="24"
                fill="none"
                stroke="#242426"
                strokeWidth="5"
                strokeDasharray="110 150"
                strokeLinecap="round"
                transform="rotate(-90 32 32)"
              />
              <circle
                cx="32"
                cy="32"
                r="16"
                fill="none"
                stroke="#EFEFEA"
                strokeWidth="5"
              />
              <circle
                cx="32"
                cy="32"
                r="16"
                fill="none"
                stroke="#E85D3F"
                strokeWidth="5"
                strokeDasharray="65 100"
                strokeLinecap="round"
                transform="rotate(-90 32 32)"
              />
            </svg>
            <div className="space-y-1.5 text-right">
              <div>
                <p className="text-[10px] text-neutral-400">Do First</p>
                <p className="text-sm font-bold text-neutral-900">
                  {doFirstCount} tasks
                </p>
              </div>
              <div>
                <p className="text-[10px] text-neutral-400">Schedule</p>
                <p className="text-sm font-bold text-[#E85D3F]">
                  {scheduleCount} tasks
                </p>
              </div>
            </div>
          </div>

          {/* Card 2: Velocity Bars */}
          <div className="flex flex-col justify-between rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5">
            <div className="flex h-12 items-end justify-between gap-1.5 px-1">
              {barCounts.map((count, idx) => (
                <div
                  key={idx}
                  className="flex h-full flex-1 items-end justify-center rounded-full bg-[#F2F2EE]"
                >
                  <div
                    className={`w-full rounded-full transition-all ${
                      idx === barCounts.length - 1
                        ? "bg-[#E85D3F]"
                        : "bg-[#242426]"
                    }`}
                    style={{
                      height: `${Math.max(18, Math.round((count / maxBar) * 100))}%`,
                    }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-[11px] text-neutral-400">Completed</span>
              <span className="text-lg font-bold text-neutral-900">
                {doneTasks}
              </span>
            </div>
          </div>

          {/* Card 3: Dark Charcoal Highlight Card */}
          <div className="flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#2C2C2E] to-[#1D1D1F] p-4 text-white shadow-sm">
            <svg viewBox="0 0 100 36" className="h-9 w-full">
              <path
                d="M4 28 C 20 8, 36 30, 52 16 C 68 4, 82 26, 96 10"
                fill="none"
                stroke="#E85D3F"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
            <div>
              <p className="text-[11px] text-neutral-400">Open Effort</p>
              <p className="text-lg font-bold text-white">{effortHours}h</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
