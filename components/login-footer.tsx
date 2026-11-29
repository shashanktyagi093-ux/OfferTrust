import Link from "next/link";

export function LoginFooter() {
  return (
    <section aria-label="About the OfferTrust demo" className="mt-12 border-t border-line pt-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="max-w-lg">
          <p className="font-serif text-xl font-semibold">OfferTrust</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Check an offer against its issuer, follow revisions, and choose which
            verified details to share. Demo people, companies and letters are fictional.
          </p>
        </div>
        <nav aria-label="Demo resources" className="flex flex-wrap gap-4 text-sm">
          <Link className="ot-link" href="/demo">Demo walkthrough</Link>
          <Link className="ot-link" href="/demo#sample-letters">Sample letters</Link>
          <Link className="ot-link" href="/verify">Verify receipt</Link>
          <Link className="ot-link" href="/sign-in?role=staff">Admin and placement access</Link>
        </nav>
      </div>
    </section>
  );
}
