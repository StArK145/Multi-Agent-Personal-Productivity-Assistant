"use client";

import { useState } from "react";
import { CheckCircle2, Circle, Plus, Trash2 } from "lucide-react";
import { formatHumanDateTime } from "@/lib/dates";

const QUADRANT_BADGES = {
  "Do First": "bg-[#E85D3F]/15 text-[#c94529]",
  Schedule: "bg-neutral-900/10 text-neutral-800",
  Delegate: "bg-amber-500/15 text-amber-800",
  Eliminate: "bg-neutral-200 text-neutral-600",
};

export default function TaskBoard({
  tasks,
  onAddTask,
  onToggleTask,
  onDeleteTask,
}) {
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [estimatedMins, setEstimatedMins] = useState("60");
  const [impact, setImpact] = useState("3");
  const [urgency, setUrgency] = useState("3");
  const [filter, setFilter] = useState("all");

  function handleAdd(e) {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      due_at: dueAt ? new Date(dueAt).toISOString() : null,
      estimated_mins: estimatedMins ? Number(estimatedMins) : null,
      impact: Number(impact),
      urgency: Number(urgency),
    };
    setTitle("");
    setDueAt("");
    onAddTask(payload);
  }

  const visibleTasks =
    filter === "all" ? tasks : tasks.filter((t) => t.status === filter);

  return (
    <section className="flex h-full flex-col rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <h2 className="text-base font-semibold text-neutral-900">Tasks</h2>
        <div className="flex rounded-full bg-[#F2F2EE] p-0.5 text-xs">
          {["all", "todo", "in_progress", "done"].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-full px-2.5 py-1 capitalize transition ${
                filter === f
                  ? "bg-white font-medium text-neutral-900 shadow-sm"
                  : "text-neutral-500 hover:text-neutral-800"
              }`}
            >
              {f.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleAdd}
        className="space-y-2 border-y border-neutral-100 py-3"
      >
        <div className="flex gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add a new task..."
            className="flex-1 rounded-full border border-neutral-200 bg-[#F7F7F5] px-4 py-1.5 text-sm text-neutral-900 outline-none focus:border-[#E85D3F] focus:bg-white"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-full bg-[#242426] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#E85D3F]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <input
            type="datetime-local"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
            title="Due Date"
            className="rounded-xl border border-neutral-200 bg-[#F7F7F5] px-2.5 py-1 text-neutral-700 outline-none focus:border-[#E85D3F]"
          />
          <input
            type="number"
            min="5"
            step="5"
            value={estimatedMins}
            onChange={(e) => setEstimatedMins(e.target.value)}
            placeholder="Mins"
            title="Estimated Minutes"
            className="rounded-xl border border-neutral-200 bg-[#F7F7F5] px-2.5 py-1 text-neutral-700 outline-none focus:border-[#E85D3F]"
          />
          <select
            value={impact}
            onChange={(e) => setImpact(e.target.value)}
            title="Impact (1-5)"
            className="rounded-xl border border-neutral-200 bg-[#F7F7F5] px-2.5 py-1 text-neutral-700 outline-none focus:border-[#E85D3F]"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                Impact: {n}
              </option>
            ))}
          </select>
          <select
            value={urgency}
            onChange={(e) => setUrgency(e.target.value)}
            title="Urgency (1-5)"
            className="rounded-xl border border-neutral-200 bg-[#F7F7F5] px-2.5 py-1 text-neutral-700 outline-none focus:border-[#E85D3F]"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                Urgency: {n}
              </option>
            ))}
          </select>
        </div>
      </form>

      <div className="thin-scrollbar mt-3 flex-1 space-y-2 overflow-y-auto pr-1.5">
        {visibleTasks.length === 0 ? (
          <p className="py-10 text-center text-xs text-neutral-400">
            No tasks in this view.
          </p>
        ) : (
          visibleTasks.map((task) => (
            <div
              key={task.id}
              className="flex items-start justify-between gap-2.5 rounded-2xl bg-[#F7F7F5] p-3 transition hover:bg-[#F0F0EC]"
            >
              <button
                onClick={() => onToggleTask(task)}
                className="mt-0.5 text-neutral-400 transition hover:text-[#E85D3F]"
                title="Toggle complete"
              >
                {task.status === "done" ? (
                  <CheckCircle2 className="h-4 w-4 text-[#E85D3F]" />
                ) : (
                  <Circle className="h-4 w-4" />
                )}
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-sm font-medium ${
                      task.status === "done"
                        ? "text-neutral-400 line-through"
                        : "text-neutral-900"
                    }`}
                  >
                    {task.title}
                  </span>
                  {task.quadrant && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        QUADRANT_BADGES[task.quadrant] ||
                        "bg-neutral-200 text-neutral-700"
                      }`}
                    >
                      {task.quadrant}
                    </span>
                  )}
                  {task.priority_score != null && (
                    <span className="text-[11px] font-semibold text-[#E85D3F]">
                      {task.priority_score}
                    </span>
                  )}
                </div>

                <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-neutral-500">
                  <span>Impact {task.impact}/5</span>
                  <span>Urgency {task.urgency}/5</span>
                  {task.estimated_mins && <span>{task.estimated_mins}m</span>}
                  {task.due_at && (
                    <span>Due {formatHumanDateTime(task.due_at)}</span>
                  )}
                </div>
              </div>

              <button
                onClick={() => onDeleteTask(task.id)}
                className="text-neutral-400 transition hover:text-rose-600"
                title="Delete task"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
