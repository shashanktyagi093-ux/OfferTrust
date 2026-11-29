"use client";

import Link from "next/link";
import { useState } from "react";

export interface TestAccount {
  name: string;
  email: string;
  note: string;
}

const SIGNUP_ERRORS: Record<string, string> = {
  INVALID_ROLE: "Self-registration is available for Candidate and Hiring team accounts.",
  INVALID_NAME: "Enter your full name (2 to 80 characters).",
  INVALID_EMAIL: "Enter a valid email address.",
  WEAK_PASSWORD: "Password must be at least 6 characters.",
  INVALID_ORG: "Enter your company / organization name (2 to 120 characters).",
  EMAIL_EXISTS: "An account with that email already exists. Sign in instead.",
};

export function SignInForm({
  group,
  groupLabel,
  initialEmail,
  hasError,
  initialMode = "signin",
  signupError,
  accounts,
}: {
  group: string;
  groupLabel: string;
  initialEmail: string;
  hasError: boolean;
  initialMode?: "signin" | "signup";
  signupError?: string | null;
  accounts: TestAccount[];
}) {
  const allowSignUp = group === "candidate" || group === "hiring";
  const [mode, setMode] = useState<"signin" | "signup">(
    allowSignUp && initialMode === "signup" ? "signup" : "signin",
  );
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState(
    initialMode !== "signup" && initialEmail ? "demo1234" : "",
  );
  const [name, setName] = useState("");
  const [orgName, setOrgName] = useState("");

  const signupErrorMessage = signupError
    ? (SIGNUP_ERRORS[signupError] ?? "Could not create account.")
    : null;

  return (
    <div className="ot-card p-6 sm:p-7">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-serif text-[25px] leading-tight font-semibold tracking-tight">
          {groupLabel} {mode === "signup" ? "sign up" : "sign in"}
        </h2>
        <Link
          href="/sign-in"
          aria-label="Change sign-in role"
          className="text-[11.5px] text-muted hover:text-ink"
        >
          Change
        </Link>
      </div>
      <p className="mt-1.5 text-[13px] text-muted">
        {mode === "signup"
          ? group === "hiring"
            ? "Create a hiring-team account. New organizations start pending admin approval."
            : "Create your OfferTrust candidate account."
          : "Sign in to your OfferTrust account."}
      </p>

      {allowSignUp ? (
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="mt-4 grid grid-cols-2 rounded-xl border border-line bg-paper p-1 text-[12.5px] font-medium"
        >
          <button
            id="tab-signin"
            type="button"
            role="tab"
            aria-selected={mode === "signin"}
            aria-controls="auth-tabpanel"
            onClick={() => setMode("signin")}
            className={`rounded-lg py-1.5 transition-colors ${
              mode === "signin"
                ? "bg-surface text-ink shadow-xs"
                : "text-muted hover:text-ink"
            }`}
          >
            Sign in
          </button>
          <button
            id="tab-signup"
            type="button"
            role="tab"
            aria-selected={mode === "signup"}
            aria-controls="auth-tabpanel"
            onClick={() => {
              setMode("signup");
              setPassword("");
            }}
            className={`rounded-lg py-1.5 transition-colors ${
              mode === "signup"
                ? "bg-surface text-ink shadow-xs"
                : "text-muted hover:text-ink"
            }`}
          >
            Create account
          </button>
        </div>
      ) : null}

      <div
        id="auth-tabpanel"
        role={allowSignUp ? "tabpanel" : undefined}
        aria-labelledby={
          allowSignUp
            ? mode === "signin"
              ? "tab-signin"
              : "tab-signup"
            : undefined
        }
      >
      {mode === "signin" && hasError ? (
        <div
          id="signin-error"
          role="alert"
          aria-live="assertive"
          className="mt-5 rounded-lg border border-warn/30 bg-warn-soft px-3.5 py-2.5 text-[12.5px] text-warn"
        >
          That email and password combination did not match an account.
        </div>
      ) : null}

      {mode === "signup" && signupErrorMessage ? (
        <div
          id="signup-error"
          role="alert"
          aria-live="assertive"
          className="mt-5 rounded-lg border border-warn/30 bg-warn-soft px-3.5 py-2.5 text-[12.5px] text-warn"
        >
          {signupErrorMessage}
        </div>
      ) : null}

      {mode === "signin" ? (
        <>
          <form action="/api/auth/sign-in" method="post" className="mt-5 space-y-3.5">
            <input type="hidden" name="role" value={group} />

            <div>
              <label htmlFor="email" className="ot-label mb-1.5 block">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="ot-input"
                placeholder="you@company.com"
              />
            </div>

            <div>
              <label htmlFor="password" className="ot-label mb-1.5 block">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="ot-input"
                placeholder="Your password"
              />
            </div>

            <label className="flex items-center gap-2 text-[12.5px] text-muted">
              <input
                type="checkbox"
                name="remember"
                defaultChecked
                className="size-3.5 rounded border-line-strong accent-ink"
              />
              Keep me signed in on this device
            </label>

            <button type="submit" className="ot-btn-primary w-full">
              Sign in
            </button>
          </form>

          <details open className="mt-6 border-t border-line pt-4">
            <summary className="cursor-pointer text-[11.5px] font-medium text-muted marker:hidden hover:text-ink">
              Demo accounts (click one to fill email &amp; password)
            </summary>
            <p className="mt-2 text-[11px] text-muted">
              Shared password{" "}
              <code className="ot-mono rounded bg-neutral-soft px-1.5 py-0.5">
                demo1234
              </code>
            </p>
            <div className="mt-2 grid gap-1.5">
              {accounts.map((account) => {
                const active = account.email === email;
                return (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => {
                      setEmail(account.email);
                      setPassword("demo1234");
                    }}
                    aria-pressed={active}
                    className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? "border-ink bg-paper"
                        : "border-line bg-surface hover:border-line-strong hover:bg-paper"
                    }`}
                  >
                    <span>
                      <span className="block text-[12px] font-medium">
                        {account.name}
                      </span>
                      <span className="block text-[11px] text-muted">
                        {account.note}
                      </span>
                    </span>
                    <span className="ot-mono hidden text-[10.5px] text-muted sm:block">
                      {account.email}
                    </span>
                  </button>
                );
              })}
            </div>
          </details>
        </>
      ) : (
        <form action="/api/auth/sign-up" method="post" className="mt-5 space-y-3.5">
          <input type="hidden" name="role" value={group} />

          <div>
            <label htmlFor="signup-name" className="ot-label mb-1.5 block">
              Full name
            </label>
            <input
              id="signup-name"
              name="name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="ot-input"
              placeholder="e.g. Aarav Verma"
            />
          </div>

          {group === "hiring" ? (
            <div>
              <label htmlFor="signup-org" className="ot-label mb-1.5 block">
                Company / Organization name
              </label>
              <input
                id="signup-org"
                name="org_name"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={orgName}
                onChange={(event) => setOrgName(event.target.value)}
                className="ot-input"
                placeholder="e.g. Acme Technologies"
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="signup-email" className="ot-label mb-1.5 block">
              Email
            </label>
            <input
              id="signup-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="ot-input"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="signup-password" className="ot-label mb-1.5 block">
              Password (min 6 characters)
            </label>
            <input
              id="signup-password"
              name="password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="ot-input"
              placeholder="Create a password"
            />
          </div>

          <label className="flex items-center gap-2 text-[12.5px] text-muted">
            <input
              type="checkbox"
              name="remember"
              defaultChecked
              className="size-3.5 rounded border-line-strong accent-ink"
            />
            Keep me signed in on this device
          </label>

          <button type="submit" className="ot-btn-primary w-full">
            Create {groupLabel.toLowerCase()} account
          </button>
        </form>
      )}
      </div>
    </div>
  );
}
