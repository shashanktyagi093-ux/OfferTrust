import Link from "next/link";

import type { SessionUser } from "@/lib/types";
import { ROLE_LABELS, homeFor } from "@/lib/types";

function Mark() {
  return (
    <span
      aria-hidden
      className="grid size-7 place-items-center rounded-md bg-ink text-white"
    >
      <svg viewBox="0 0 20 20" className="size-4" fill="none">
        <path
          d="M10 2.6 16 4.8v5.1c0 3.4-2.3 6.2-6 7.5-3.7-1.3-6-4.1-6-7.5V4.8L10 2.6Z"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="m7.3 9.9 1.9 1.9 3.6-3.7"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

const NAV_BY_ROLE: Record<SessionUser["platform_role"], Array<{ href: string; label: string }>> = {
  CANDIDATE: [{ href: "/app", label: "My offers" }],
  HR: [
    { href: "/hr", label: "Overview" },
    { href: "/hr#letters", label: "Letters" },
  ],
  ADMIN: [{ href: "/admin", label: "Organizations" }],
  COORDINATOR: [{ href: "/coordinator", label: "Placements" }],
};

export function SiteNav({ user }: { user: SessionUser | null }) {
  const links = user ? NAV_BY_ROLE[user.platform_role] : [];
  const initials = user?.name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("");

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link
          href={user ? homeFor(user.platform_role) : "/"}
          className="flex items-center gap-2.5 no-underline"
        >
          <Mark />
          <span className="font-serif text-[17px] font-semibold tracking-tight">
            OfferTrust
          </span>
        </Link>

        <nav className="ml-2 hidden items-center gap-1 sm:flex" aria-label="Primary">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-full px-3 py-1.5 text-sm text-muted no-underline transition-colors hover:bg-neutral-soft hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2.5">
          <span className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] text-muted sm:inline-flex">
            <span className="size-1.5 rounded-full bg-verify" />
            Local demo data
          </span>

          {user ? (
            <>
              <span className="hidden text-right sm:block">
                <span className="block text-[13px] leading-tight font-medium">
                  {user.name}
                </span>
                <span className="block text-[11px] leading-tight text-muted">
                  {ROLE_LABELS[user.platform_role]}
                </span>
              </span>
              <span
                aria-hidden
                className="grid size-8 place-items-center rounded-full border border-line-strong bg-surface text-[11px] font-semibold text-muted"
              >
                {initials}
              </span>
              <form action="/api/auth/sign-out" method="post">
                <button
                  type="submit"
                  className="rounded-full border border-line-strong bg-surface px-3 py-1.5 text-[12px] font-medium text-muted transition-colors hover:text-ink"
                >
                  Sign out
                </button>
              </form>
            </>
          ) : (
            <Link
              href="/sign-in"
              className="rounded-full bg-ink px-3.5 py-1.5 text-[12px] font-medium text-white no-underline transition-colors hover:bg-ink-soft"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
