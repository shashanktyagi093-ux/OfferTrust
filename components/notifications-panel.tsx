import Link from "next/link";

import type { NotificationRow } from "@/lib/queries";
import { formatDateTime } from "@/lib/time";

export function NotificationsPanel({
  notifications,
  returnTo,
}: {
  notifications: NotificationRow[];
  returnTo: string;
}) {
  const unreadCount = notifications.filter((item) => !item.read_at).length;

  return (
    <div className="ot-card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="ot-label">Notifications</p>
          {unreadCount > 0 ? (
            <span className="ot-pill-ok">{unreadCount} new</span>
          ) : null}
        </div>

        {unreadCount > 0 ? (
          <form action="/api/notifications/read" method="post">
            <input type="hidden" name="id" value="all" />
            <input type="hidden" name="return_to" value={returnTo} />
            <button
              type="submit"
              className="text-[11px] font-medium text-muted underline decoration-line-strong underline-offset-4 hover:text-ink"
            >
              Mark all read
            </button>
          </form>
        ) : null}
      </div>

      {notifications.length === 0 ? (
        <p className="mt-3 text-[12.5px] text-muted">
          No notifications yet. Decisions and offer updates appear here.
        </p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {notifications.slice(0, 6).map((item) => (
            <li
              key={item.id}
              className={`rounded-xl border p-3 text-[12px] ${
                item.read_at
                  ? "border-line bg-paper/50 text-muted"
                  : "border-line-strong bg-surface text-ink"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium leading-snug text-ink">{item.title}</p>
                {!item.read_at ? (
                  <form action="/api/notifications/read" method="post">
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="return_to" value={returnTo} />
                    <button
                      type="submit"
                      className="shrink-0 text-[10.5px] text-muted underline hover:text-ink"
                    >
                      Mark read
                    </button>
                  </form>
                ) : null}
              </div>
              <p className="mt-1 leading-relaxed text-muted">{item.body}</p>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] text-muted">
                <span>{formatDateTime(item.created_at)}</span>
                {item.link ? (
                  <Link href={item.link} className="ot-link">
                    View
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
