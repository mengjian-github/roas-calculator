// Guest purchase recovery on the pricing page: a guest who paid without an
// account signs in with the email on the receipt and the plan is matched to
// that verified email server-side (GET /api/auth/me), so the same entitlement
// returns on any device. Never grants from a return URL or a typed email.
export function RestorePurchase({ className }: { className?: string }) {
  return (
    <div className={className} style={{ display: "grid", gap: "8px", justifyItems: "start" }}>
      <a
        href="/api/auth/google/start?returnTo=%2Fpricing%2F"
        data-shipsite-restore-purchase="true"
        className="rc-button rc-button--secondary"
      >
        Already paid? Restore your purchase
      </a>
      <p style={{ margin: 0 }}>
        Sign in with the email you used on the receipt and your plan returns here and on any other device. If that
        email cannot sign in, send the order id from your receipt through the contact form.
      </p>
    </div>
  );
}
