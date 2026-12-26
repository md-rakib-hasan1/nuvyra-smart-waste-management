export type ApiMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD";

export interface ApiRequestOptions {
  /** HTTP method. Defaults to `GET`. */
  method?: ApiMethod;
  /** JSON body. Serialized and sent with `Content-Type: application/json`. */
  body?: unknown;
  /** Sent as `Authorization: Bearer <token>` when provided. */
  token?: string;
  /** Fetch cache mode. Defaults to `no-store`, matching existing API reads. */
  cache?: RequestCache;
  /**
   * Fetch credentials mode (e.g. `"include"` to send and store cookies on
   * cross-origin requests). Omitted to keep fetch's default (`"same-origin"`).
   */
  credentials?: RequestCredentials;
}

/** A field-level validation error from Express `{ errors: [...] }`. */
export interface ApiFieldError {
  field: string;
  message: string;
}

/**
 * Normalized error for any non-2xx response. `message` is suitable for
 * display (e.g. a Sonner toast); `status`, `code` and `errors` preserve the
 * original Better Auth `{ code, message }` / Express
 * `{ success, message, errors }` details.
 */
export class ApiError extends Error {
  readonly status: number;
  /** Machine-readable code, e.g. Better Auth `INVALID_EMAIL_OR_PASSWORD`. */
  readonly code?: string;
  /** Field-level validation errors when the server provided them. */
  readonly errors?: ApiFieldError[];

  constructor(
    status: number,
    message: string,
    code?: string,
    errors?: ApiFieldError[],
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function extractFieldErrors(body: unknown): ApiFieldError[] | undefined {
  if (!isRecord(body) || !Array.isArray(body.errors)) {
    return undefined;
  }

  const fieldErrors: ApiFieldError[] = [];

  for (const entry of body.errors) {
    if (
      isRecord(entry) &&
      typeof entry.field === "string" &&
      typeof entry.message === "string"
    ) {
      fieldErrors.push({ field: entry.field, message: entry.message });
    }
  }

  return fieldErrors.length > 0 ? fieldErrors : undefined;
}

function createApiError(
  response: Response,
  body: unknown,
  rawText: string,
): ApiError {
  const status = response.status;
  const code =
    isRecord(body) && typeof body.code === "string" ? body.code : undefined;
  const errors = extractFieldErrors(body);

  let message: string;
  if (
    isRecord(body) &&
    typeof body.message === "string" &&
    body.message.trim().length > 0
  ) {
    message = body.message;
  } else if (code) {
    message = code;
  } else if (errors) {
    message = errors[0].message;
  } else {
    // Plain-text errors (e.g. Express "Cannot GET /path") are useful as-is;
    // HTML error pages are not.
    const text = rawText.trim();
    message =
      text.length > 0 && !text.startsWith("<")
        ? text
        : `Request failed with status ${status}${
            response.statusText ? ` ${response.statusText}` : ""
          }`;
  }

  return new ApiError(status, message, code, errors);
}

/**
 * Fetches `path` (joined onto `NEXT_PUBLIC_API_URL`, fallback
 * `http://localhost:5000`) and returns the parsed JSON body as `T`.
 *
 * - Adds `Content-Type: application/json` when a `body` is given.
 * - Adds `Authorization: Bearer <token>` when a `token` is given.
 * - Passes `credentials` through to `fetch` when given (e.g. `"include"` to
 *   send and store cookies on cross-origin requests).
 * - Empty response bodies resolve to `undefined`.
 * - Non-2xx responses reject with {@link ApiError}; invalid JSON in a 2xx
 *   response also rejects with {@link ApiError}. Network failures reject
 *   with the underlying `fetch` error.
 */
export async function apiFetch<T = unknown>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { method = "GET", body, token, cache = "no-store", credentials } =
    options;

  const apiBaseUrl =
    process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:5000";

  const isAuthRequest = path.startsWith("/api/auth/");
  const endpoint =
    isAuthRequest && typeof window !== "undefined"
      ? path
      : new URL(path, apiBaseUrl).toString();

  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const init: RequestInit = { method, headers, cache };
  if (credentials !== undefined) {
    init.credentials = credentials;
  }
  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }

  const response = await fetch(endpoint, init);
  const rawText = await response.text();
  const hasBody = rawText.trim().length > 0;

  let data: unknown;
  let parsedJson = false;
  if (hasBody) {
    try {
      data = JSON.parse(rawText);
      parsedJson = true;
    } catch {
      parsedJson = false;
    }
  }

  if (!response.ok) {
    throw createApiError(response, parsedJson ? data : undefined, rawText);
  }

  if (hasBody && !parsedJson) {
    throw new ApiError(
      response.status,
      "The server returned a response that is not valid JSON",
    );
  }

  return data as T;
}
