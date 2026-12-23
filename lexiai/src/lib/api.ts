/**
 * Backend API client for LEXIAI.
 * Uses NEXT_PUBLIC_API_BASE_URL. Production builds fall back to the Render API
 * when that variable is missing, so a Vercel deploy does not call localhost.
 * JWT is stored in localStorage and sent as a Bearer token. It is never logged.
 */

const PRODUCTION_API_BASE_URL = "https://final-project-nmlf.onrender.com";

function resolveApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (process.env.NODE_ENV === "production") return PRODUCTION_API_BASE_URL;
  return "http://localhost:8000";
}

export const API_BASE_URL = resolveApiBaseUrl();

export function getAuthToken(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem("token") || "";
}

export function clearAuthToken(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem("token");
}

export function formatApiError(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") return fallback;
  const detail = (data as { detail?: unknown }).detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const parts = detail.map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object" && "msg" in item) {
        const record = item as { msg?: unknown; loc?: unknown };
        const loc = Array.isArray(record.loc)
          ? record.loc.filter((part) => part !== "body" && part !== "query").join(".")
          : "";
        const message = typeof record.msg === "string" ? record.msg : "Invalid value";
        return loc ? `${loc}: ${message}` : message;
      }
      return "Invalid request";
    });
    return parts.filter(Boolean).join("; ") || fallback;
  }
  return fallback;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function apiFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});

  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${cleanEndpoint}`;
  const retryDelays = [4000, 10000, 20000];
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    try {
      const response = await fetch(url, { ...options, headers });

      if (response.status === 401 && token) {
        clearAuthToken();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("lexiai:auth-expired"));
        }
      }

      const wakingUp = response.status === 502 || response.status === 503 || response.status === 504;
      if (wakingUp && attempt < retryDelays.length) {
        await sleep(retryDelays[attempt]);
        continue;
      }

      return response;
    } catch (err: unknown) {
      lastError = err;
      if (attempt < retryDelays.length) {
        await sleep(retryDelays[attempt]);
        continue;
      }
      throw new Error(
        `Unable to connect to the backend at ${API_BASE_URL}. If this is the free Render service, wait for it to wake up and try again.`
      );
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Failed to fetch from backend API.");
}
