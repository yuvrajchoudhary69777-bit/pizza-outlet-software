// Dev / preview run the screen on port 4000 and the API on 4001.
// The desktop app serves both from one address, so there the API is simply "/api".
export const API_BASE = window.location.port === "4000" ? "http://localhost:4001/api" : "/api";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Login token lives only while the app window is open: closing the POS means logging in again.
const KEY = "pp_token";
let token: string | null = null;
try { token = sessionStorage.getItem(KEY); } catch { /* storage blocked: stay logged out on reload */ }

export function setToken(value: string | null) {
  token = value;
  try {
    if (value) sessionStorage.setItem(KEY, value);
    else sessionStorage.removeItem(KEY);
  } catch { /* ignore */ }
}
export const hasToken = () => !!token;

// The login provider plugs these in: what to do when the server says "log in again",
// and how to ask a manager for their PIN when a cashier needs approval.
export const handlers: {
  onLoggedOut?: () => void;
  askApproval?: (reason: string, wrong: boolean) => Promise<string | null>;
} = {};

async function request<T>(path: string, init: RequestInit = {}, approvalPin?: string, round = 0): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", "Bearer " + token);
  if (approvalPin) headers.set("X-Approval-Pin", approvalPin);

  let res: Response;
  try {
    res = await fetch(API_BASE + path, { ...init, headers });
  } catch {
    throw new ApiError("Local POS API is not running on port 4001.", 0);
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null) as { error?: string; code?: string } | null;
    const message = body?.error || res.statusText;

    if (res.status === 401 && body?.code === "login_required") handlers.onLoggedOut?.();

    // A cashier needs a manager's PIN for this: ask once, then try the same request again.
    if (res.status === 403 && (body?.code === "approval_required" || body?.code === "approval_wrong") && handlers.askApproval && round < 3) {
      const pin = await handlers.askApproval(message, body.code === "approval_wrong");
      if (!pin) throw new ApiError("Manager ki PIN nahi di gayi, isliye ye kaam nahi hua.", 403, "approval_cancelled");
      return request<T>(path, init, pin, round + 1);
    }
    throw new ApiError(message, res.status, body?.code);
  }

  return res.json() as Promise<T>;
}

export const api = {
  get<T>(path: string) {
    return request<T>(path);
  },
  post<T>(path: string, body?: unknown) {
    return request<T>(path, {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  },
  del<T>(path: string) {
    return request<T>(path, { method: "DELETE" });
  },
  put<T>(path: string, body?: unknown) {
    return request<T>(path, {
      method: "PUT",
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  }
};

export function photoUrl(item: { photo_key?: string; photo_v?: string | null }): string | null {
  if (!item.photo_key || !item.photo_v) return null;
  return API_BASE + "/menu/photo/" + item.photo_key + "?v=" + encodeURIComponent(item.photo_v);
}
