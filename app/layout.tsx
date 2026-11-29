import type { Metadata } from "next";

import { getSessionUser } from "@/lib/auth";
import { SiteNav } from "@/components/site-nav";

import "./globals.css";

export const metadata: Metadata = {
  title: "OfferTrust - every offer, on the record",
  description:
    "A verified recruitment offer portal: candidates upload offer letters, issuing companies check their terms, and sharing is consent-gated.",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await getSessionUser();

  return (
    <html lang="en">
      <body className="min-h-dvh">
        <SiteNav user={user} />
        <main className="mx-auto w-full max-w-6xl px-4 pb-20 pt-8 sm:px-6 sm:pt-12">
          {children}
        </main>
        <footer className="border-t border-line">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>
              OfferTrust - hackathon prototype. Fictional companies, candidates
              and offers.
            </p>
            <p className="font-mono text-[11px]">
              Local demo - SQLite - no hosted services
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
