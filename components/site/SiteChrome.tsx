// The site's own header and footer: every native route renders these, and the
// platform's SiteHeader contract is what FrozenCopy and NativeToolHome compile
// against — `config.nav` is the flat `[{ label, href }]` list from
// lib/site-config.json and `currentPath` is an optional prop.
//
// Free-first launch: the site shows no sign-in and no checkout control at all.
// Free tools need no account and keep their settings on the visitor's device;
// the Pro plan reads "Coming soon" with nothing to buy today (see the
// pricing page). The header's action slot stays an empty string so the
// launch never carries a disabled "Sign-in coming soon" button either.
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SiteEvents } from "@/components/SiteEvents";
import type { SiteConfig } from "@/lib/site-config";

type SiteChromeProps = {
  config: SiteConfig;
  children?: React.ReactNode;
  /** The route being rendered, so the header can mark the current page. */
  currentPath?: string;
  /** Accepted and ignored: native pages thread these from the registry. */
  lang?: string;
  strings?: unknown;
};

export function SiteHeader({ config }: SiteChromeProps) {
  // Free-first: the launch ships with no sign-in and no checkout. The action
  // slot is deliberately empty — a later change turns both on.
  const action: string = "";
  const currentPath = usePathname();
  return (
    <header className="ss-header">
      <div className="ss-shell ss-header-row">
        <Link href="/" className="ss-wordmark" aria-label={`${config.brandName} — home`}>
          {config.brandLogo ? (
            <img src={config.brandLogo} alt="" className="brand-logo" />
          ) : null}
          <span>{config.brandName}</span>
        </Link>
        <nav className="ss-nav" aria-label="Primary">
          {config.nav.map((item: { label: string; href: string }) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={currentPath === item.href ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        {action ? <div className="ss-header-action">{action}</div> : null}
      </div>
      <SiteEvents />
    </header>
  );
}

export function SiteFooter({ config }: SiteChromeProps) {
  const year = new Date().getFullYear();
  return (
    <footer className="ss-footer">
      <div className="ss-shell ss-footer-row">
        <div>
          <p className="ss-footer-title">{config.brandName}</p>
          <p className="ss-footer-note">{config.description}</p>
        </div>
        {(config.footerGroups ?? []).map((group) => (
          <nav key={group.title || group.links[0]?.href || "footer"} aria-label={group.title || "Footer"} className="ss-footer-group">
            {group.title ? <p className="ss-footer-group-title">{group.title}</p> : null}
            <ul className="ss-footer-nav">
              {group.links.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="ss-shell ss-footer-legal">
        <p>© {year} {config.brandName}</p>
      </div>
    </footer>
  );
}


