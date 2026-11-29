import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth";
import {
  canViewDocument,
  getDocument,
  readDocumentBytes,
} from "@/lib/documents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The only way a stored letter leaves the server.
 * Authorization is decided here, per request - never by hiding a link.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const user = await getSessionUser();
  if (!user) {
    return new NextResponse("Sign in required.", {
      status: 401,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const document = getDocument(id);
  if (!document) {
    return new NextResponse("Document not found.", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  if (!canViewDocument(user, document)) {
    return new NextResponse("You do not have access to this document.", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const bytes = readDocumentBytes(document);

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "content-type": document.mime,
      "content-length": String(bytes.byteLength),
      "content-disposition": `inline; filename="${document.filename}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
  });
}
