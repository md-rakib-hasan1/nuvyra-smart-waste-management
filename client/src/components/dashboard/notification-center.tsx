"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthRole } from "@/components/layout/navbar";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

const PAGE_SIZE = 20;
const OBJECT_ID_PATTERN = /^[\da-fA-F]{24}$/;

interface Notification {
  _id: string;
  type: string;
  title: string;
  message: string;
  requestId: string | null;
  requestNumber: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

interface NotificationPage {
  notifications: Notification[];
  page: number;
  limit: number;
  total: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function parseNotification(value: unknown): Notification | null {
  if (!isRecord(value)) return null;
  const {
  _id,
  type,
  title,
  message,
  requestId,
  requestNumber,
  isRead,
  createdAt,
} = value;

const readAt = value.readAt ?? null;

  if (
    typeof _id !== "string" ||
    !_id.trim() ||
    typeof type !== "string" ||
    typeof title !== "string" ||
    !title.trim() ||
    typeof message !== "string" ||
    !message.trim() ||
    (requestId !== null && typeof requestId !== "string") ||
    !isNullableString(requestNumber) ||
    typeof isRead !== "boolean" ||
    !isNullableString(readAt) ||
    typeof createdAt !== "string" ||
    !createdAt.trim() ||
    !Number.isFinite(Date.parse(createdAt))
  ) {
    return null;
  }

  return {
    _id,
    type,
    title,
    message,
    requestId,
    requestNumber,
    isRead,
    readAt,
    createdAt,
  };
}

function parseReadNotificationResponse(value: unknown): Notification | null {
  if (!isRecord(value) || value.success !== true) return null;
  return parseNotification(value.data);
}

function isReadAllResponse(value: unknown): boolean {
  if (!isRecord(value) || value.success !== true || !isRecord(value.data)) {
    return false;
  }
  const { updatedCount } = value.data;
  return (
    typeof updatedCount === "number" &&
    Number.isInteger(updatedCount) &&
    updatedCount >= 0
  );
}

function parseNotificationPage(value: unknown): NotificationPage | null {
  if (
    !isRecord(value) ||
    value.success !== true ||
    typeof value.message !== "string" ||
    !isRecord(value.data)
  ) {
    return null;
  }

  const { notifications, page, limit, total } = value.data;
  if (
    !Array.isArray(notifications) ||
    !Number.isInteger(page) ||
    (page as number) < 1 ||
    !Number.isInteger(limit) ||
    (limit as number) < 1 ||
    !Number.isInteger(total) ||
    (total as number) < 0 ||
    notifications.length > (limit as number) ||
    notifications.length > (total as number)
  ) {
    return null;
  }

  const parsedNotifications: Notification[] = [];
  for (const notification of notifications) {
    const parsed = parseNotification(notification);
    if (!parsed) return null;
    parsedNotifications.push(parsed);
  }

  return {
    notifications: parsedNotifications,
    page: page as number,
    limit: limit as number,
    total: total as number,
  };
}

function parseUnreadCount(value: unknown): number | null {
  if (
    !isRecord(value) ||
    value.success !== true ||
    typeof value.message !== "string" ||
    !isRecord(value.data) ||
    !Number.isInteger(value.data.total) ||
    (value.data.total as number) < 0
  ) {
    return null;
  }
  return value.data.total as number;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

function formatNotificationDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function BellIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.8}
      stroke="currentColor"
      className="size-5"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 17.25h5.25l-1.6-1.6a2.25 2.25 0 0 1-.65-1.6V10.5a6 6 0 0 0-4.5-5.8V4.5a1.5 1.5 0 0 0-3 0v.2A6 6 0 0 0 6 10.5v3.55c0 .6-.24 1.17-.66 1.6l-1.59 1.6H9m6 0v.75a3 3 0 0 1-6 0v-.75m6 0H9"
      />
    </svg>
  );
}

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"
    />
  );
}

export function NotificationCenter({ role }: { role: AuthRole }) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const mountedRef = useRef(false);
  const expiredRef = useRef(false);
  const countRequestRef = useRef(0);
  const countInFlightRef = useRef<Promise<void> | null>(null);
  const listRequestRef = useRef(0);
  const listLoadingRef = useRef(false);
  const paginationRef = useRef<Pick<NotificationPage, "page" | "limit" | "total"> | null>(null);
  const pendingIdsRef = useRef(new Set<string>());
  const markAllPendingRef = useRef(false);

  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [countError, setCountError] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [listStatus, setListStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [listError, setListError] = useState<string | null>(null);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<NotificationPage | null>(null);
  const [listBusy, setListBusy] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [markAllPending, setMarkAllPending] = useState(false);

  const expireSession = useCallback(() => {
    if (expiredRef.current) return;
    expiredRef.current = true;
    clearAuthToken();
    router.replace("/login");
  }, [router]);

  const refreshUnreadCount = useCallback(
    (force = false): Promise<void> => {
      if (!force && countInFlightRef.current) return countInFlightRef.current;

      const requestId = ++countRequestRef.current;
      const request = Promise.resolve()
        .then(async () => {
          const token = getAuthToken();
          if (!token) {
            expireSession();
            return;
          }

          const response = await apiFetch<unknown>(
            "/api/notifications?unreadOnly=true&page=1&limit=1",
            { token },
          );
          const count = parseUnreadCount(response);
          if (count === null) {
            throw new Error("The unread notification response was not in the expected format.");
          }
          if (mountedRef.current && requestId === countRequestRef.current) {
            setUnreadCount(count);
            setCountError(null);
          }
        })
        .catch((error: unknown) => {
          if (error instanceof ApiError && error.status === 401) {
            expireSession();
            return;
          }
          if (mountedRef.current && requestId === countRequestRef.current) {
            setCountError(getErrorMessage(error, "Could not load the unread notification count."));
          }
        })
        .finally(() => {
          if (countInFlightRef.current === request) {
            countInFlightRef.current = null;
          }
        });

      countInFlightRef.current = request;
      return request;
    },
    [expireSession],
  );

  const loadNotifications = useCallback(
    async (mode: "first" | "more" | "refresh") => {
      if (listLoadingRef.current) return;
      const currentPagination = paginationRef.current;
      if (mode === "more" && !currentPagination) return;

      listLoadingRef.current = true;
      setListBusy(true);
      const requestId = ++listRequestRef.current;
      const requestedPage = mode === "more" ? currentPagination!.page + 1 : 1;
      const requestedLimit =
        mode === "more" ? currentPagination!.limit : PAGE_SIZE;

      if (mode === "more") {
        setMoreError(null);
        setLoadingMore(true);
      } else {
        setListStatus("loading");
        setListError(null);
      }

      try {
        const token = getAuthToken();
        if (!token) {
          expireSession();
          return;
        }

        const response = await apiFetch<unknown>(
          `/api/notifications?page=${requestedPage}&limit=${requestedLimit}`,
          { token },
        );
        const parsed = parseNotificationPage(response);
        if (
          !parsed ||
          parsed.page !== requestedPage ||
          parsed.limit !== requestedLimit
        ) {
          throw new Error("The notification response was not in the expected format.");
        }
        if (!mountedRef.current || requestId !== listRequestRef.current) return;

        const updated =
          mode === "more"
            ? [
              ...notifications,
              ...parsed.notifications.filter(
                (item) => !notifications.some((existing) => existing._id === item._id),
              ),
            ]
            : parsed.notifications;
        paginationRef.current = parsed;
        setPagination(parsed);
        setNotifications(updated);
        setListStatus("ready");
        setListError(null);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          expireSession();
          return;
        }
        if (mountedRef.current && requestId === listRequestRef.current) {
          const message = getErrorMessage(
            error,
            "Could not load notifications. Please try again.",
          );
          if (mode === "more") {
            setMoreError(message);
          } else {
            setListStatus("error");
            setListError(message);
          }
        }
      } finally {
        if (requestId === listRequestRef.current) {
          listLoadingRef.current = false;
          if (mountedRef.current) {
            setListBusy(false);
            setLoadingMore(false);
          }
        }
      }
    },
    [expireSession, notifications],
  );

  useEffect(() => {
    mountedRef.current = true;
    void refreshUnreadCount();
    return () => {
      mountedRef.current = false;
    };
  }, [refreshUnreadCount]);

  useEffect(() => {
    if (!open) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [open]);

  async function markAsRead(notification: Notification) {
    if (
      notification.isRead ||
      pendingIdsRef.current.has(notification._id) ||
      markAllPendingRef.current ||
      listLoadingRef.current
    ) {
      return;
    }

    const nextPending = new Set(pendingIdsRef.current);
    nextPending.add(notification._id);
    pendingIdsRef.current = nextPending;
    setPendingIds(nextPending);

    try {
      const token = getAuthToken();
      if (!token) {
        expireSession();
        return;
      }
      const response = await apiFetch<unknown>(
        `/api/notifications/${encodeURIComponent(notification._id)}/read`,
        { method: "PATCH", token },
      );
      const updatedNotification = parseReadNotificationResponse(response);
      if (
        !updatedNotification ||
        updatedNotification._id !== notification._id ||
        !updatedNotification.isRead
      ) {
        throw new Error("The read response was not in the expected format.");
      }
      if (mountedRef.current) {
        setMutationError(null);
        await Promise.all([refreshUnreadCount(true), loadNotifications("refresh")]);
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        expireSession();
      } else if (mountedRef.current) {
        setMutationError(
          getErrorMessage(error, "Could not mark this notification as read. Please try again."),
        );
      }
    } finally {
      const remaining = new Set(pendingIdsRef.current);
      remaining.delete(notification._id);
      pendingIdsRef.current = remaining;
      if (mountedRef.current) setPendingIds(remaining);
    }
  }

  async function markAllAsRead() {
    if (
      markAllPendingRef.current ||
      pendingIdsRef.current.size > 0 ||
      listLoadingRef.current
    ) {
      return;
    }

    markAllPendingRef.current = true;
    setMarkAllPending(true);
    try {
      const token = getAuthToken();
      if (!token) {
        expireSession();
        return;
      }
      const response = await apiFetch<unknown>("/api/notifications/read-all", {
        method: "PATCH",
        token,
      });
      if (!isReadAllResponse(response)) {
        throw new Error("The bulk read response was not in the expected format.");
      }
      if (mountedRef.current) {
        setMutationError(null);
        await Promise.all([refreshUnreadCount(true), loadNotifications("refresh")]);
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        expireSession();
      } else if (mountedRef.current) {
        setMutationError(
          getErrorMessage(error, "Could not mark notifications as read. Please try again."),
        );
      }
    } finally {
      markAllPendingRef.current = false;
      if (mountedRef.current) setMarkAllPending(false);
    }
  }

  function getRequestHref(requestId: string): string | null {
    if (!OBJECT_ID_PATTERN.test(requestId)) return null;
    const base =
      role === "customer"
        ? "/dashboard/requests"
        : role === "operator"
          ? "/operator/requests"
          : "/admin/requests";
    return `${base}/${encodeURIComponent(requestId)}`;
  }

  const hasUnreadItems = notifications.some((notification) => !notification.isRead);
  const canMarkAll = (unreadCount ?? 0) > 0 || hasUnreadItems;
  const hasMore =
    pagination !== null && pagination.page * pagination.limit < pagination.total;

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          triggerRef.current?.focus();
        }
      }}
    >
      <Button
        ref={triggerRef}
        type="button"
        variant="outline"
        size="icon"
        className="relative"
        aria-label={
          unreadCount !== null && unreadCount > 0
            ? `Notifications, ${unreadCount} unread`
            : "Notifications"
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? "dashboard-notifications-panel" : undefined}
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);

          if (nextOpen) {
            void loadNotifications(
              listStatus === "ready" ? "refresh" : "first"
            );
          }
        }}
      >
        <BellIcon />
        {unreadCount !== null && unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] leading-none font-bold text-accent-foreground">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <section
          id="dashboard-notifications-panel"
          role="dialog"
          aria-labelledby="dashboard-notifications-title"
          className="absolute top-full right-0 z-50 mt-2 flex max-h-[min(34rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xl sm:w-96"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <div>
              <h2
                id="dashboard-notifications-title"
                className="font-semibold text-foreground"
              >
                Notifications
              </h2>
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {unreadCount === null
                  ? "Unread count unavailable"
                  : `${unreadCount} unread`}
              </p>
            </div>
            {canMarkAll && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={markAllPending || pendingIds.size > 0 || listBusy}
                onClick={() => void markAllAsRead()}
              >
                {markAllPending ? <Spinner /> : null}
                Mark all as read
              </Button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {mutationError && (
              <p role="alert" className="border-b border-border px-4 py-2 text-sm text-destructive">
                {mutationError}
              </p>
            )}
            {countError && (
              <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2 text-xs text-destructive">
                <span>{countError}</span>
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  className="text-destructive"
                  onClick={() => void refreshUnreadCount(true)}
                >
                  Retry
                </Button>
              </div>
            )}

            {listStatus === "loading" && (
              <p role="status" className="px-4 py-8 text-center text-sm text-muted-foreground">
                Loading notifications…
              </p>
            )}

            {listStatus === "error" && (
              <div role="alert" className="grid gap-3 px-4 py-8 text-center">
                <p className="text-sm text-destructive">{listError}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-self-center"
                  onClick={() =>
                    void loadNotifications(notifications.length > 0 ? "refresh" : "first")
                  }
                >
                  Retry
                </Button>
              </div>
            )}

            {listStatus === "ready" && notifications.length === 0 && (
              <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                You&apos;re all caught up. No notifications yet.
              </p>
            )}

            {listStatus === "ready" && notifications.length > 0 && (
              <ul aria-label="Notifications" className="divide-y divide-border">
                {notifications.map((notification) => {
                  const requestHref = notification.requestId
                    ? getRequestHref(notification.requestId)
                    : null;
                  const isPending = pendingIds.has(notification._id);

                  return (
                    <li
                      key={notification._id}
                      className={`relative px-4 py-3 ${notification.isRead ? "bg-card" : "bg-primary/[0.04]"
                        }`}
                    >
                      {!notification.isRead && (
                        <span
                          aria-label="Unread"
                          className="absolute top-4 left-2 size-2 rounded-full bg-primary"
                        />
                      )}
                      <div className="flex items-start justify-between gap-3 pl-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-foreground">
                            {notification.title}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-muted-foreground">
                            {notification.message}
                          </p>
                          {notification.requestNumber && (
                            requestHref ? (
                              <Link
                                href={requestHref}
                                onClick={() => setOpen(false)}
                                className="mt-2 inline-flex text-xs font-semibold text-primary underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
                              >
                                Request {notification.requestNumber}
                              </Link>
                            ) : (
                              <p className="mt-2 text-xs font-medium text-muted-foreground">
                                Request {notification.requestNumber}
                              </p>
                            )
                          )}
                          {!notification.requestNumber && requestHref && (
                            <Link
                              href={requestHref}
                              onClick={() => setOpen(false)}
                              className="mt-2 inline-flex text-xs font-semibold text-primary underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
                            >
                              View request
                            </Link>
                          )}
                          <time
                            dateTime={notification.createdAt}
                            className="mt-2 block text-xs text-muted-foreground"
                          >
                            {formatNotificationDate(notification.createdAt)}
                          </time>
                        </div>
                        {!notification.isRead && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            disabled={isPending || markAllPending || listBusy}
                            onClick={() => void markAsRead(notification)}
                          >
                            {isPending ? <Spinner /> : "Mark read"}
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {listStatus === "ready" && hasMore && (
              <div className="border-t border-border p-3 text-center">
                {moreError && (
                  <p role="alert" className="mb-2 text-sm text-destructive">
                    {moreError}
                  </p>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loadingMore || pendingIds.size > 0 || markAllPending}
                  onClick={() => void loadNotifications("more")}
                >
                  {loadingMore ? (
                    <>
                      <Spinner />
                      Loading more…
                    </>
                  ) : (
                    "Load more"
                  )}
                </Button>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
