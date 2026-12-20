/**
 * Stores the Better Auth session token in browser `localStorage` so it
 * survives page reloads.
 *
 * Only the token string is stored — never user profile data or passwords.
 * localStorage is readable by any script running on the page (XSS), so this
 * is a convenience store, not a secure vault; token values are never logged
 * or placed in URLs by this module.
 */

/** Single storage key used for the authentication token. */
export const AUTH_TOKEN_STORAGE_KEY = "nuvyra.auth.token";

function getStorage(): Storage | null {
  if (typeof window === "undefined") {
    // Server-side rendering: no browser storage available.
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    // Accessing localStorage itself throws when the browser blocks storage
    // (e.g. disabled cookies/site data).
    return null;
  }
}

/**
 * Persists the token. Returns `false` when the token is blank or storage is
 * unavailable/fails (quota, private mode); never throws and never logs the
 * token.
 */
export function saveAuthToken(token: string): boolean {
  const storage = getStorage();
  if (!storage) {
    return false;
  }

  const value = token.trim();
  if (value.length === 0) {
    return false;
  }

  try {
    storage.setItem(AUTH_TOKEN_STORAGE_KEY, value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns the stored token, or `null` when none is available — including on
 * the server, when storage is blocked, or when the stored value is blank.
 */
export function getAuthToken(): string | null {
  const storage = getStorage();
  if (!storage) {
    return null;
  }

  try {
    const value = storage.getItem(AUTH_TOKEN_STORAGE_KEY);
    if (value === null) {
      return null;
    }

    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}

/** Removes the stored token. Returns `false` when storage is unavailable. */
export function clearAuthToken(): boolean {
  const storage = getStorage();
  if (!storage) {
    return false;
  }

  try {
    storage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
