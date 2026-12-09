"use client";

import {
  Bell,
  CheckCircle2,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Sparkles,
  Zap,
} from "lucide-react";

const NAV_ITEMS = [
  { id: "overview", label: "Dashboard", icon: LayoutDashboard },
  { id: "tasks", label: "Tasks", icon: ListTodo },
  { id: "insights", label: "Insights", icon: Sparkles },
  { id: "alerts", label: "Alerts", icon: Bell },
];

export default function SidebarNav({
  activeTab,
  onSelectTab,
  unreadAlerts,
  googleConnected,
  onConnectGoogle,
  onLogout,
  userEmail,
}) {
  return (
    <>
      {/* Desktop Charcoal Sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col justify-between rounded-[28px] bg-gradient-to-b from-[#2C2C2E] to-[#1D1D1F] p-4 text-white shadow-xl lg:flex">
        <div>
          <div className="mb-6 flex items-center gap-2.5 px-2 pt-1">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E85D3F] text-white shadow">
              <Zap className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight">
                GravityAgent
              </p>
              <p className="truncate text-[10px] text-neutral-400">
                {userEmail || "Workspace"}
              </p>
            </div>
          </div>

          <nav className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-full px-2.5 py-2 text-left text-xs font-medium transition ${
                    isActive
                      ? "bg-white/10 text-white"
                      : "text-neutral-400 hover:bg-white/5 hover:text-neutral-200"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full transition ${
                        isActive
                          ? "bg-white text-[#E85D3F] shadow-sm"
                          : "bg-white/10 text-neutral-300"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    {item.label}
                  </span>
                  {item.id === "alerts" && unreadAlerts > 0 && (
                    <span className="rounded-full bg-[#E85D3F] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {unreadAlerts}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-2xl bg-[#2A2A2D] p-4 ring-1 ring-white/10">
            <div className="pointer-events-none absolute -bottom-6 -right-6 h-20 w-20 rounded-full bg-[#E85D3F]/30 blur-xl" />
            <p className="text-xs font-semibold text-white">
              Google Workspace
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-neutral-400">
              {googleConnected
                ? "Calendar & Gmail synced for live scheduling and drafts."
                : "Connect Calendar & Gmail to unlock live AI actions."}
            </p>
            {googleConnected ? (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1.5 text-[11px] font-medium text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Connected
              </div>
            ) : (
              <button
                onClick={onConnectGoogle}
                className="mt-3 w-full rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-neutral-900 transition hover:bg-[#E85D3F] hover:text-white"
              >
                Connect Google
              </button>
            )}
          </div>

          <button
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-white/10 px-3 py-2 text-xs font-medium text-neutral-300 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Floating Bottom Pill Bar */}
      <nav className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#242426] p-1.5 text-white shadow-2xl ring-1 ring-white/10 lg:hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition ${
                isActive ? "bg-white text-neutral-900" : "text-neutral-300"
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 ${isActive ? "text-[#E85D3F]" : ""}`}
              />
              {isActive && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>
    </>
  );
}
