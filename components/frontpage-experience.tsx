"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export interface FrontpageCard {
  key: "candidate" | "hiring";
  label: string;
  blurb: string;
  href: string;
}

export interface LastUsedAccount {
  name: string;
  email: string;
  roleLabel: string;
  href: string;
}

export function FrontpageExperience({
  last,
  cards,
}: {
  last: LastUsedAccount | null;
  cards: FrontpageCard[];
}) {
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    let rafId = 0;

    const update = () => {
      const heroHeight = Math.max(window.innerHeight * 0.72, 460);
      const next = window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : Math.min(1, Math.max(0, window.scrollY / heroHeight));
      setScrollProgress(next);
    };

    const onScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const heroScale = 1 - scrollProgress * 0.05;
  const heroOpacity = 1 - scrollProgress * 0.45;
  const heroTranslateY = -(scrollProgress * 28);

  return (
    <>
      {/* Full-bleed AI-inspired sticky hero */}
      <section className="relative left-1/2 -mt-8 w-screen -translate-x-1/2 overflow-hidden bg-[#120e24] text-white sm:-mt-12">
        <div
          style={{
            transform: `translate3d(0, ${heroTranslateY}px, 0) scale(${heroScale})`,
            opacity: heroOpacity,
          }}
          className="relative origin-top transition-[transform,opacity] duration-75 ease-out motion-reduce:transition-none"
        >
          {/* AI Aurora & Neural Grid Backdrop */}
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="ot-ai-grid absolute inset-0 opacity-70" />
            <div className="ot-float-slow absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full bg-[#2fbfa0]/25 blur-[110px]" />
            <div
              className="ot-float-slow absolute -right-24 top-12 h-[460px] w-[460px] rounded-full bg-[#6d4aff]/30 blur-[120px]"
              style={{ animationDelay: "-4s" }}
            />
            <div className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#120e24] to-transparent" />
          </div>

          <div className="relative mx-auto flex max-w-4xl flex-col items-center justify-center px-6 pb-24 pt-14 text-center sm:px-10 sm:pt-16">
            <h1 className="font-serif text-[42px] leading-[1.06] font-semibold tracking-tight text-white sm:text-[60px]">
              Every offer,
              <br />
              <span className="bg-gradient-to-r from-white via-[#d9f7ef] to-[#5eead4] bg-clip-text text-transparent">
                verified before you sign.
              </span>
            </h1>

            <p className="mt-6 max-w-2xl text-[16px] leading-relaxed text-white/75 sm:text-[17px]">
              OfferTrust pairs issuer-checked offer records with candidate
              consent controls—so hiring teams verify authentic terms and
              candidates decide what gets shared.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link href="/demo" className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#281f4a] transition hover:bg-[#eae4ff]">
                Try the demo
              </Link>
              <a href="#sign-in-section" className="rounded-xl border border-white/40 px-5 py-3 text-sm font-medium text-white transition hover:bg-white/10">
                Choose your role
              </a>
            </div>
            <p className="mt-4 text-sm text-white/70">Fictional letters. Real verification and sharing workflows.</p>
          </div>
        </div>
      </section>

      {/* Scroll-Merged Sign-In Sheet */}
      <section
        id="sign-in-section"
        className="relative left-1/2 z-10 -mt-12 w-screen -translate-x-1/2 rounded-t-[2rem] border-t border-line/80 bg-paper px-4 pb-6 pt-10 shadow-[0_-24px_60px_rgba(18,14,36,0.3)] sm:px-6 sm:pt-14"
      >
        <div
          aria-hidden
          className="mx-auto mb-8 h-1.5 w-12 rounded-full bg-line-strong"
        />

        <div className="mx-auto max-w-3xl">
          <div className="text-center">
            <p className="ot-label">Account access</p>
            <h2 className="mt-3 font-serif text-[34px] leading-[1.05] font-semibold tracking-tight sm:text-[42px]">
              Sign in to OfferTrust
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-[14.5px] leading-relaxed text-muted">
              One record, three perspectives. Choose the side of the hiring
              process you are signing in from.
            </p>
          </div>

          {last ? (
            <div className="ot-card mt-8 flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="ot-label">Last used on this device</p>
                <p className="mt-1 text-[13.5px] font-medium">{last.name}</p>
                <p className="text-[11.5px] text-muted">
                  {last.roleLabel} · {last.email}
                </p>
              </div>
              <Link href={last.href} className="ot-btn-primary">
                Continue
              </Link>
            </div>
          ) : null}

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {cards.map((card) => (
              <Link
                key={card.key}
                href={card.href}
                className="ot-card group flex flex-col justify-between gap-6 p-5 no-underline transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-sm"
              >
                <div>
                  <span className="ot-pill-neutral">{card.label}</span>
                  <p className="mt-3 text-[15px] leading-snug font-medium">
                    {card.blurb}
                  </p>
                </div>
                <span className="flex items-center justify-between text-[12px] text-muted">
                  Continue as {card.label.toLowerCase()}
                  <span
                    aria-hidden
                    className="transition-transform group-hover:translate-x-0.5"
                  >
                    →
                  </span>
                </span>
              </Link>
            ))}
          </div>

          <div className="ot-card mt-6 space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="ot-label">Quick Demo Access (Judges)</p>
                <p className="mt-1 text-[12.5px] text-muted">
                  1-click instant role login (password:{" "}
                  <span className="ot-mono text-ink">demo1234</span>) or{" "}
                  <Link href="/demo" className="ot-link text-ink">
                    load full scenario &amp; sample PDFs →
                  </Link>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                {
                  label: "Aisha · Candidate",
                  email: "aisha@demo.offertrust",
                  role: "CANDIDATE",
                },
                {
                  label: "Priya · Company A HR",
                  email: "hr@nexoralabs.example",
                  role: "HR",
                },
                {
                  label: "Daniel · Company B HR",
                  email: "hr@zephyrsystems.example",
                  role: "HR",
                },
                {
                  label: "Dev · Coordinator",
                  email: "coordinator@offertrust.demo",
                  role: "COORDINATOR",
                },
                {
                  label: "Mira · Admin",
                  email: "admin@offertrust.demo",
                  role: "ADMIN",
                },
              ].map((demo) => (
                <form
                  key={demo.email}
                  action="/api/auth/sign-in"
                  method="post"
                >
                  <input type="hidden" name="email" value={demo.email} />
                  <input type="hidden" name="password" value="demo1234" />
                  <input type="hidden" name="role" value={demo.role} />
                  <button
                    type="submit"
                    className="ot-btn-secondary py-1.5 text-[12px]"
                  >
                    {demo.label} →
                  </button>
                </form>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
