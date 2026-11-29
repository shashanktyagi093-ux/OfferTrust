import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import { nowIso } from "./time";

export interface NotificationInput {
  type: string;
  title: string;
  body: string;
  link?: string | null;
  createdAt?: string;
}

/**
 * Inserts a single in-app notification row for a user inside an existing DB context.
 */
export function createNotification(
  db: DatabaseSync,
  userId: string,
  input: NotificationInput,
): void {
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, body, link, read_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
  ).run(
    `notif-${randomUUID()}`,
    userId,
    input.type,
    input.title,
    input.body,
    input.link ?? null,
    input.createdAt ?? nowIso(),
  );
}

/**
 * Fan-out helper that inserts identical in-app notifications for multiple recipients.
 */
export function notifyUsers(
  db: DatabaseSync,
  userIds: string[],
  input: NotificationInput,
): void {
  const createdAt = input.createdAt ?? nowIso();
  const stmt = db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, body, link, read_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
  );

  for (const userId of userIds) {
    stmt.run(
      `notif-${randomUUID()}`,
      userId,
      input.type,
      input.title,
      input.body,
      input.link ?? null,
      createdAt,
    );
  }
}

/**
 * Notifies every user holding a specific platform role (e.g., ADMIN).
 */
export function notifyPlatformRole(
  db: DatabaseSync,
  role: string,
  input: NotificationInput,
): void {
  const users = db
    .prepare("SELECT id FROM users WHERE platform_role = ?")
    .all(role) as Array<{ id: string }>;
  if (users.length > 0) {
    notifyUsers(
      db,
      users.map((u) => u.id),
      input,
    );
  }
}

/**
 * Notifies members of an organization, optionally restricted to HR/ADMIN seats.
 */
export function notifyOrgMembers(
  db: DatabaseSync,
  orgId: string,
  input: NotificationInput,
  hrOnly = false,
): void {
  const sql = hrOnly
    ? "SELECT user_id FROM memberships WHERE org_id = ? AND org_role IN ('HR','ADMIN')"
    : "SELECT user_id FROM memberships WHERE org_id = ?";
  const members = db.prepare(sql).all(orgId) as Array<{ user_id: string }>;
  if (members.length > 0) {
    notifyUsers(
      db,
      members.map((m) => m.user_id),
      input,
    );
  }
}
