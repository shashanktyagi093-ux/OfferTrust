"use client";

import { useState } from "react";

const ACCOUNTS = [
  { group: "Candidates", role: "Candidate A", email: "aisha@demo.offertrust" },
  { group: "Candidates", role: "Candidate B", email: "rohan@demo.offertrust" },
  { group: "Hiring teams", role: "Nexora Labs HR", email: "hr@nexoralabs.example" },
  { group: "Hiring teams", role: "Zephyr recruiter", email: "hr@zephyrsystems.example" },
  { group: "Platform", role: "Admin", email: "admin@offertrust.demo" },
  { group: "Platform", role: "Coordinator", email: "coordinator@offertrust.demo" },
];

export function SignInForm({
  initialEmail,
  hasError,
}: {
  initialEmail: string;
  hasError: boolean;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState(initialEmail ? "demo1234" : "");

  return (
    <div className="ot-card p-6 sm:p-7">
      <h1 className="font-serif text-[26px] leading-tight font-semibold tracking-tight">
        Sign in
      </h1>
      <p className="mt-1.5 text-[13px] text-muted">
        Demo accounts only. Nothing here is a real recruitment record.
      </p>

      {hasError ? (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-warn/30 bg-warn-soft px-3.5 py-2.5 text-[12.5px] text-warn"
        >
          That email and password combination did not match a demo account.
        </div>
      ) : null}

      <form action="/api/auth/sign-in" method="post" className="mt-5 space-y-3.5">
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
            placeholder="you@demo.offertrust"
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
            placeholder="demo1234"
          />
        </div>

        <button type="submit" className="ot-btn-primary w-full">
          Sign in
        </button>
      </form>

      <div className="mt-7 border-t border-line pt-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="ot-label">Fill a demo account</p>
          <p className="text-[11px] text-muted">
            password{" "}
            <code className="ot-mono rounded bg-neutral-soft px-1.5 py-0.5">
              demo1234
            </code>
          </p>
        </div>

        <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {ACCOUNTS.map((account) => {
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
                className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                  active
                    ? "border-ink bg-paper"
                    : "border-line bg-surface hover:border-line-strong hover:bg-paper"
                }`}
              >
                <span className="block text-[12px] font-medium">
                  {account.role}
                </span>
                <span className="block truncate text-[11px] text-muted">
                  {account.email}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
