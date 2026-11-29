import Link from "next/link";

import type { SessionUser } from "@/lib/types";
import { ROLE_LABELS, homeFor } from "@/lib/types";

function Mark() {
  return (
    <span
      aria-hidden
      className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-[#191336] to-[#0d3b36] text-white shadow-sm ring-1 ring-black/10"
    >
      <svg viewBox="0 0 24 24" className="size-4.5" fill="none">
        <path
          d="M12 3.2 19.2 6v5.7c0 4.1-2.8 7.5-7.2 9.1-4.4-1.6-7.2-5-7.2-9.1V6L12 3.2Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="m8.6 12.2 2.3 2.3 4.6-4.7"
          stroke="#5eead4"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="3.2" r="1.2" fill="#5eead4" />
      </svg>
    </span>
  );
}

const NAV_BY_ROLE: Record<SessionUser["platform_role"], Array<{ href: string; label: string }>> = {
  CANDIDATE: [
    { href: "/app", label: "My offers" },
    { href: "/transparency", label: "Benchmarks" },
  ],
  HR: [
    { href: "/hr", label: "Overview" },
    { href: "/hr#letters", label: "Letters" },
    { href: "/transparency", label: "Benchmarks" },
  ],
  ADMIN: [
    { href: "/admin", label: "Organizations" },
    { href: "/transparency", label: "Benchmarks" },
  ],
  COORDINATOR: [
    { href: "/coordinator", label: "Placements" },
    { href: "/transparency", label: "Benchmarks" },
  ],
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
          <Link
            href="/demo"
            className="rounded-full px-3 py-1.5 text-sm text-muted no-underline transition-colors hover:bg-neutral-soft hover:text-ink"
          >
            Demo
          </Link>
          <Link
            href="/verify"
            className="rounded-full px-3 py-1.5 text-sm text-muted no-underline transition-colors hover:bg-neutral-soft hover:text-ink"
          >
            Verify receipt
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-2.5">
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
              href="/sign-in#sign-in-section"
              className="rounded-full bg-ink px-3.5 py-1.5 text-[12px] font-medium text-white no-underline transition-colors hover:bg-ink-soft"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="flex items-center gap-1 overflow-x-auto border-t border-line/70 px-4 py-2 sm:hidden"
      >
        {links.map((link) => (
          <Link
            key={`mobile-${link.href}`}
            href={link.href}
            className="shrink-0 rounded-full px-3 py-1 text-xs text-muted no-underline hover:bg-neutral-soft hover:text-ink"
          >
            {link.label}
          </Link>
        ))}
        <Link
          href="/demo"
          className="shrink-0 rounded-full px-3 py-1 text-xs text-muted no-underline hover:bg-neutral-soft hover:text-ink"
        >
          Demo
        </Link>
        <Link
          href="/verify"
          className="shrink-0 rounded-full px-3 py-1 text-xs text-muted no-underline hover:bg-neutral-soft hover:text-ink"
        >
          Verify receipt
        </Link>
      </nav>
    </header>
  );
}
