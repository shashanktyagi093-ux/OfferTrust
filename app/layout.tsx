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
      <body className="min-h-dvh overflow-x-clip">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
        >
          Skip to main content
        </a>
        <SiteNav user={user} />
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl px-4 pb-20 pt-8 outline-none sm:px-6 sm:pt-12"
        >
          {children}
        </main>
        <footer className="border-t border-line">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>
              OfferTrust - verified recruitment offer portal.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
