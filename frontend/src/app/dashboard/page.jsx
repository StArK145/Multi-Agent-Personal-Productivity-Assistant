"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AlertBell from "@/components/AlertBell";
import ChatPanel from "@/components/ChatPanel";
import GoogleConnectBtn from "@/components/GoogleConnectBtn";
import LoadingScreen from "@/components/LoadingScreen";
import ProductivitySummary from "@/components/ProductivitySummary";
import SidebarNav from "@/components/SidebarNav";
import TaskBoard from "@/components/TaskBoard";
import {
  clearToken,
  createTask,
  deleteTask,
  getGoogleAuthUrl,
  getMe,
  getToken,
  listAlerts,
  listTasks,
  markAlertRead,
  updateTask,
} from "@/lib/api";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");
  const [queuedPrompt, setQueuedPrompt] = useState("");
  const [toastError, setToastError] = useState("");

  const showError = useCallback((msg) => {
    setToastError(msg);
    setTimeout(() => setToastError(""), 4000);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const [taskList, alertList] = await Promise.all([
        listTasks(),
        listAlerts(),
      ]);
      setTasks(taskList);
      setAlerts(alertList);
    } catch (err) {
      console.error("Failed to refresh dashboard data:", err);
    }
  }, []);

  useEffect(() => {
    async function init() {
      const token = getToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      try {
        const me = await getMe();
        setUser(me);
        await refreshData();
      } catch {
        clearToken();
        router.replace("/login");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [router, refreshData]);

  // Optimistic Task Add
  async function handleAddTask(payload) {
    const tempId = `temp-${Date.now()}`;
    const optimisticTask = {
      id: tempId,
      user_id: user?.id || "",
      title: payload.title,
      description: null,
      due_at: payload.due_at,
      estimated_mins: payload.estimated_mins,
      impact: payload.impact ?? 3,
      urgency: payload.urgency ?? 3,
      priority_score: null,
      quadrant: null,
      status: "todo",
      related_email_id: null,
      created_at: new Date().toISOString(),
    };

    setTasks((prev) => [optimisticTask, ...prev]);
    try {
      const created = await createTask(payload);
      setTasks((prev) =>
        prev.map((t) => (t.id === tempId ? created : t))
      );
    } catch (err) {
      setTasks((prev) => prev.filter((t) => t.id !== tempId));
      showError(err.message || "Failed to create task");
    }
  }

  // Optimistic Task Toggle (instant <5ms UI update)
  async function handleToggleTask(task) {
    const nextStatus = task.status === "done" ? "todo" : "done";
    const prevStatus = task.status;

    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t))
    );
    try {
      const updated = await updateTask(task.id, { status: nextStatus });
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? updated : t))
      );
    } catch (err) {
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, status: prevStatus } : t))
      );
      showError(err.message || "Failed to update task");
    }
  }

  // Optimistic Task Delete
  async function handleDeleteTask(taskId) {
    const previous = tasks;
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    try {
      await deleteTask(taskId);
    } catch (err) {
      setTasks(previous);
      showError(err.message || "Failed to delete task");
    }
  }

  // Optimistic Alert Mark-Read
  async function handleMarkAlertRead(alertId) {
    setAlerts((prev) =>
      prev.map((a) => (a.id === alertId ? { ...a, is_read: true } : a))
    );
    try {
      await markAlertRead(alertId);
    } catch (err) {
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, is_read: false } : a))
      );
      showError(err.message || "Failed to mark alert read");
    }
  }

  async function handleConnectGoogle() {
    if (user?.google_connected) return;
    try {
      const { authorization_url } = await getGoogleAuthUrl();
      window.location.href = authorization_url;
    } catch (err) {
      showError(err.message || "Failed to start Google OAuth");
    }
  }

  function handleLogout() {
    clearToken();
    router.push("/login");
  }

  const unreadAlertsCount = alerts.filter((a) => !a.is_read).length;

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <div className="min-h-screen bg-[#ECECE9] p-3 pb-24 sm:p-5 lg:h-screen lg:overflow-hidden lg:pb-5">
      {toastError && (
        <div className="fixed right-5 top-5 z-50 rounded-2xl bg-rose-600 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toastError}
        </div>
      )}

      <div className="mx-auto flex max-w-[1440px] gap-4 lg:h-full">
        <SidebarNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          unreadAlerts={unreadAlertsCount}
          googleConnected={Boolean(user?.google_connected)}
          onConnectGoogle={handleConnectGoogle}
          onLogout={handleLogout}
          userEmail={user?.email}
        />

        {/* Main Warm-Canvas Surface */}
        <main className="flex flex-1 flex-col rounded-[32px] bg-[#F7F7F5] p-5 shadow-sm ring-1 ring-black/5 sm:p-6 lg:h-full lg:min-h-0 lg:overflow-hidden">
          {/* Compact Top Bar */}
          <div className="mb-5 flex shrink-0 flex-wrap items-center justify-between gap-3 lg:hidden">
            <span className="text-sm font-bold text-neutral-900">
              GravityAgent
            </span>
            <div className="flex items-center gap-2">
              <GoogleConnectBtn connected={Boolean(user?.google_connected)} />
              <AlertBell
                alerts={alerts}
                onMarkAlertRead={handleMarkAlertRead}
              />
            </div>
          </div>

          <div className="hidden shrink-0 items-center justify-end gap-2.5 pb-2 lg:flex">
            <span className="text-xs text-neutral-400">
              {user?.timezone}
            </span>
            <AlertBell alerts={alerts} onMarkAlertRead={handleMarkAlertRead} />
          </div>

          {activeTab === "overview" && (
            <div className="grid flex-1 grid-cols-1 gap-6 lg:min-h-0 xl:grid-cols-12">
              <div className="thin-scrollbar space-y-6 pr-2 lg:h-full lg:min-h-0 lg:overflow-y-auto xl:col-span-7">
                <ProductivitySummary
                  tasks={tasks}
                  alerts={alerts}
                  googleConnected={Boolean(user?.google_connected)}
                  onQuickPrompt={(p) => setQueuedPrompt(p)}
                  onConnectGoogle={handleConnectGoogle}
                  onDismissAlert={handleMarkAlertRead}
                />
                <div className="min-h-[380px]">
                  <TaskBoard
                    tasks={tasks}
                    onAddTask={handleAddTask}
                    onToggleTask={handleToggleTask}
                    onDeleteTask={handleDeleteTask}
                  />
                </div>
              </div>

              <div className="h-[72vh] lg:h-full lg:min-h-0 xl:col-span-5">
                <ChatPanel
                  onActionComplete={refreshData}
                  queuedPrompt={queuedPrompt}
                  onClearQueuedPrompt={() => setQueuedPrompt("")}
                />
              </div>
            </div>
          )}

          {activeTab === "tasks" && (
            <div className="h-[78vh] lg:h-full lg:min-h-0">
              <TaskBoard
                tasks={tasks}
                onAddTask={handleAddTask}
                onToggleTask={handleToggleTask}
                onDeleteTask={handleDeleteTask}
              />
            </div>
          )}

          {activeTab === "insights" && (
            <div className="grid flex-1 grid-cols-1 gap-6 lg:min-h-0 xl:grid-cols-12">
              <div className="thin-scrollbar pr-2 lg:h-full lg:min-h-0 lg:overflow-y-auto xl:col-span-7">
                <ProductivitySummary
                  tasks={tasks}
                  alerts={alerts}
                  googleConnected={Boolean(user?.google_connected)}
                  onQuickPrompt={(p) => {
                    setActiveTab("overview");
                    setQueuedPrompt(p);
                  }}
                  onConnectGoogle={handleConnectGoogle}
                  onDismissAlert={handleMarkAlertRead}
                />
              </div>
              <div className="h-[72vh] lg:h-full lg:min-h-0 xl:col-span-5">
                <ChatPanel
                  onActionComplete={refreshData}
                  queuedPrompt={queuedPrompt}
                  onClearQueuedPrompt={() => setQueuedPrompt("")}
                />
              </div>
            </div>
          )}

          {activeTab === "alerts" && (
            <div className="thin-scrollbar flex-1 overflow-y-auto rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">
              <h2 className="text-lg font-semibold text-neutral-900">
                Deadline Alerts
              </h2>
              <p className="mt-1 text-xs text-neutral-500">
                Generated automatically when upcoming tasks have less than 2
                hours of calendar slack or are overdue.
              </p>
              <div className="mt-4 space-y-3">
                {alerts.length === 0 ? (
                  <p className="py-10 text-center text-sm text-neutral-400">
                    No deadline alerts yet.
                  </p>
                ) : (
                  alerts.map((alert) => (
                    <div
                      key={alert.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
                        alert.is_read
                          ? "border-neutral-100 bg-neutral-50 opacity-65"
                          : "border-neutral-200 bg-[#F7F7F5]"
                      }`}
                    >
                      <div>
                        <span className="rounded-full bg-[#E85D3F]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#E85D3F]">
                          {alert.severity} · {alert.slack_hours}h slack
                        </span>
                        <p className="mt-1.5 text-sm font-semibold text-neutral-900">
                          {alert.task_title || "Task"}
                        </p>
                        {alert.ai_recommendation && (
                          <p className="mt-0.5 text-xs text-neutral-600">
                            {alert.ai_recommendation}
                          </p>
                        )}
                      </div>
                      {!alert.is_read && (
                        <button
                          onClick={() => handleMarkAlertRead(alert.id)}
                          className="rounded-full bg-[#242426] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#E85D3F]"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
