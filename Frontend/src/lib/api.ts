/**
 * Single client for the Tracleads REST API. Every screen goes through here.
 * Handles bearer tokens, one-at-a-time refresh, 204s and the error envelope.
 */

export const API_URL = (import.meta.env["VITE_API_URL"] as string | undefined)?.replace(/\/+$/, "") || "http://localhost:5000/api";
export const API_ORIGIN = API_URL.replace(/\/api$/, "");

const ACCESS_KEY = "tracleads.accessToken";
const REFRESH_KEY = "tracleads.refreshToken";

export type FieldError = { field: string; message: string };

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: FieldError[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type ListMeta = { page: number; limit: number; total: number };
export type ListResult<T> = { data: T[]; meta: ListMeta };

let accessToken: string | null = null;
let refreshToken: string | null = null;
let loaded = false;

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  accessToken = window.localStorage.getItem(ACCESS_KEY);
  refreshToken = window.localStorage.getItem(REFRESH_KEY);
}

export function hasTokens(): boolean {
  load();
  return Boolean(accessToken && refreshToken);
}

/** Current access token, for the real-time connection. */
export function getAccessToken(): string | null {
  load();
  return accessToken;
}

export function setTokens(access: string, refresh: string) {
  accessToken = access;
  refreshToken = refresh;
  loaded = true;
  if (typeof window !== "undefined") {
    window.localStorage.setItem(ACCESS_KEY, access);
    window.localStorage.setItem(REFRESH_KEY, refresh);
  }
}

export function clearTokens() {
  accessToken = null;
  refreshToken = null;
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(ACCESS_KEY);
    window.localStorage.removeItem(REFRESH_KEY);
  }
}

/** Listeners for global states the UI reacts to (signed out, read-only, suspended). */
type ApiEvent = "signed-out" | "subscription-required" | "workspace-suspended";
const listeners = new Set<(e: ApiEvent) => void>();
export function onApiEvent(fn: (e: ApiEvent) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
const emit = (e: ApiEvent) => listeners.forEach((fn) => fn(e));

const SIGN_OUT_CODES = new Set([
  "UNAUTHENTICATED",
  "INVALID_TOKEN",
  "SESSION_REVOKED",
  "SESSION_EXPIRED",
  "INVALID_REFRESH_TOKEN",
  "REFRESH_TOKEN_REUSED",
]);

async function parseError(res: Response): Promise<ApiError> {
  let body: { error?: { code?: string; message?: string; details?: FieldError[] } } = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON error */
  }
  const code = body.error?.code ?? `HTTP_${res.status}`;
  return new ApiError(res.status, code, body.error?.message ?? friendlyStatus(res.status, code), body.error?.details ?? []);
}

function friendlyStatus(status: number, code: string): string {
  if (code === "ACCOUNT_LOCKED") return "Too many failed attempts, try again later.";
  if (status === 429) return "Too many requests, try again shortly.";
  if (status === 403) return "You don't have permission to do that.";
  return "Something went wrong. Please try again.";
}

let refreshing: Promise<boolean> | null = null;

function refreshOnce(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      load();
      if (!refreshToken) return false;
      try {
        const res = await fetch(`${API_URL}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) return false;
        const json = (await res.json()) as { data: { accessToken: string; refreshToken: string } };
        setTokens(json.data.accessToken, json.data.refreshToken);
        return true;
      } catch {
        return false;
      }
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

/** Refreshes the access token (shared with API calls, so only one refresh runs at a time). */
export const refreshAccessToken = () => refreshOnce();

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | undefined | null>;
  auth?: boolean;
};

async function send(path: string, opts: RequestOptions): Promise<Response> {
  load();
  const url = new URL(`${API_URL}${path}`);
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.auth !== false && accessToken) headers["Authorization"] = `Bearer ${accessToken}`;
  try {
    return await fetch(url, {
      method: opts.method ?? "GET",
      headers,
      ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "We can't reach the Tracleads server. Check your connection and try again.");
  }
}

/** Raw request with refresh + global handling. Returns the Response for 2xx. */
async function request(path: string, opts: RequestOptions = {}): Promise<Response> {
  let res = await send(path, opts);

  if (res.status === 401 && opts.auth !== false) {
    const err = await parseError(res.clone());
    if (err.code === "TOKEN_EXPIRED" && (await refreshOnce())) {
      res = await send(path, opts);
    }
    if (res.status === 401) {
      const final = await parseError(res);
      if (final.code === "TOKEN_EXPIRED" || SIGN_OUT_CODES.has(final.code)) {
        clearTokens();
        emit("signed-out");
      }
      throw final;
    }
  }

  if (!res.ok) {
    const err = await parseError(res);
    if (err.code === "SUBSCRIPTION_REQUIRED") emit("subscription-required");
    if (err.code === "WORKSPACE_SUSPENDED" || err.code === "WORKSPACE_INACTIVE") emit("workspace-suspended");
    throw err;
  }
  return res;
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await request(path, opts);
  if (res.status === 204) return undefined as T;
  const json = (await res.json()) as { data: T };
  return json.data;
}

export async function apiList<T>(path: string, query: RequestOptions["query"] = {}): Promise<ListResult<T>> {
  const res = await request(path, { query });
  return (await res.json()) as ListResult<T>;
}

/** Fetches a file with auth and triggers a browser download. */
export async function apiDownload(path: string, filename: string) {
  const res = await request(path);
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(href);
}

/** Friendly message for toasts. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Something went wrong. Please try again.";
}

/** Maps 400 VALIDATION_ERROR details to { field: message }. */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  return Object.fromEntries(error.details.map((d) => [d.field, d.message]));
}
