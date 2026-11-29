import { readFileSync } from "node:fs";
import path from "node:path";

import { getDb } from "./db";
import { STORAGE_DIR } from "./paths";
import type { DocumentRow, SessionUser } from "./types";

export function getDocument(id: string): DocumentRow | undefined {
  return getDb()
    .prepare("SELECT * FROM documents WHERE id = ?")
    .get(id) as DocumentRow | undefined;
}

/**
 * The Phase 1 access boundary. A document is readable by:
 *   1. its owner (the candidate it belongs to), or
 *   2. a member of the issuing organization with an HR/admin seat.
 * Platform admins are deliberately NOT granted document access; reading a
 * candidate's letter always requires an explicit, auditable reason later.
 */
export function canViewDocument(
  user: SessionUser,
  document: DocumentRow,
): boolean {
  if (document.owner_user_id === user.id) return true;
  if (!document.org_id) return false;

  return user.memberships.some(
    (membership) =>
      membership.org_id === document.org_id &&
      (membership.org_role === "HR" || membership.org_role === "ADMIN"),
  );
}

export function readDocumentBytes(document: DocumentRow): Buffer {
  const safeName = path.basename(document.storage_key);
  return readFileSync(path.join(STORAGE_DIR, safeName));
}
