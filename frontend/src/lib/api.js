const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const TOKEN_KEY = "pa_access_token";

export function getToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
}

async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return null;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data.detail === "string"
        ? data.detail
        : "Request failed. Please try again.";
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return data;
}

// Auth
export async function registerUser({ email, password, timezone }) {
  const data = await apiFetch("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, timezone }),
  });
  setToken(data.access_token);
  return data;
}

export async function loginUser({ email, password }) {
  const data = await apiFetch("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  setToken(data.access_token);
  return data;
}

export function getMe() {
  return apiFetch("/auth/me");
}

// Google OAuth
export function getGoogleStatus() {
  return apiFetch("/integrations/google/status");
}

export function getGoogleAuthUrl() {
  return apiFetch("/integrations/google/authorize");
}

// Tasks
export function listTasks(status = null) {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return apiFetch(`/tasks${qs}`);
}

export function createTask(payload) {
  return apiFetch("/tasks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateTask(taskId, payload) {
  return apiFetch(`/tasks/${taskId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteTask(taskId) {
  return apiFetch(`/tasks/${taskId}`, {
    method: "DELETE",
  });
}

// Chat & HITL
export function sendChatMessage(message, threadId = null) {
  return apiFetch("/chat", {
    method: "POST",
    body: JSON.stringify({ message, thread_id: threadId }),
  });
}

export function approveChatAction(approvalId, approved, editedPayload = null) {
  return apiFetch("/chat/approve", {
    method: "POST",
    body: JSON.stringify({
      approval_id: approvalId,
      approved,
      edited_payload: editedPayload,
    }),
  });
}

// Alerts
export function listAlerts(unreadOnly = false) {
  const qs = unreadOnly ? "?unread_only=true" : "";
  return apiFetch(`/alerts${qs}`);
}

export function markAlertRead(alertId) {
  return apiFetch(`/alerts/${alertId}/read`, {
    method: "PATCH",
  });
}
