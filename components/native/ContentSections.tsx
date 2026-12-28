import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { PageSection } from "@/lib/content";
import { Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { PlanPeriodToggle } from "@/components/native/PlanPeriodToggle";

/* Inline markdown the approved copy uses inside body text: [text](/route/),
 * [text](https://…), and bare URLs. Nothing else is interpreted. */
export function RichText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)\)|https?:\/\/[^\s,)]+/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1] != null) {
      const href = m[2];
      const external = /^https?:\/\//.test(href);
      parts.push(
        external ? (
          <a key={k++} href={href} target="_blank" rel="noopener noreferrer">
            {m[1]}
          </a>
        ) : (
          <Link key={k++} href={href}>
            {m[1]}
          </Link>
        )
      );
    } else {
      const href = m[0];
      parts.push(
        <a key={k++} href={href} target="_blank" rel="noopener noreferrer">
          {href}
        </a>
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

type Row = { cells: string[] } | string[];

function cellsOf(row: Row): string[] {
  return Array.isArray(row) ? row : row.cells;
}

function cellStatus(row: Row): string | undefined {
  return Array.isArray(row) ? undefined : (row as RowObject).status;
}

function recordKeyOf(row: Row, i: number): string | undefined {
  if (Array.isArray(row)) return undefined;
  return (row as RowObject).recordKey ?? `row-${i}`;
}

/**
 * The one renderer for content.<page>.sections, in the array's order: the
 * owner reorders sections from the Studio without touching code, so nothing
 * here may place a section by id. Every page renders its own h1/hero above it.
 */
export function ContentSections({ sections }: { sections: PageSection[] }) {
  if (!sections?.length) return null;
  return (
    <>
      {sections.map((s) => (
        <Section key={s.id} className="rc-section ss-band" title={s.title} id={s.id}>
          <div className="rc-prose">
            <p>
              <RichText text={s.body} />
            </p>
          </div>
          {s.items ? (
            (() => {
              const hasToggle = s.items.some((it) => it.period === "annual");
              return (
                <div className="rc-plans" data-active-period={hasToggle ? "monthly" : undefined}>
                  {hasToggle ? <PlanPeriodToggle /> : null}
                  <ul className="rc-list">
                    {s.items.map((it) => (
                      <li key={it.title} data-period={it.period ?? "monthly"}>
                        <strong>{it.title}</strong>{" "}
                        <span>
                          <RichText text={it.body} />
                        </span>
                        {it.checkout ? (
                          <p className="rc-plan-cta">
                            <a
                              className="rc-button rc-button--primary"
                              href={it.checkout.href}
                              data-shipsite-checkout
                              data-product={it.checkout.product ?? ""}
                            >
                              {it.checkout.label}
                            </a>
                          </p>
                        ) : it.portal ? (
                          <p className="rc-plan-cta">
                            <a
                              className="rc-button rc-button--ghost"
                              href="/api/pay/portal"
                              data-shipsite-billing-portal
                            >
                              {it.portal.label}
                            </a>
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()
          ) : null}
          {s.steps ? (
            <ol className="rc-steps">
              {s.steps.map((st) => (
                <li key={st.title}>
                  <strong>{st.title}</strong>{" "}
                  <span>
                    <RichText text={st.body} />
                  </span>
                </li>
              ))}
            </ol>
          ) : null}
          {s.table ? (
            (() => {
              const table = s.table;
              if (!table) return null;
              if (!Array.isArray(table.columns) || !Array.isArray(table.rows)) return null;
              return (
            <div className="ss-scroll rc-table-wrap">
              <table className="rc-table">
                <caption>{table.caption}</caption>
                <thead>
                  <tr>
                    {table.columns.map((h) => (
                      <th key={h} scope="col">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row, i) => {
                    const cells = cellsOf(row);
                    return (
                      <Fragment key={recordKeyOf(row, i)}>
                        <tr data-row-status={cellStatus(row)}>
                          {cells.map((c, j) =>
                            j === 0 ? (
                              <th key={j} scope="row">
                                <RichText text={c} />
                              </th>
                            ) : (
                              <td key={j} data-label={table.columns[j]}>
                                <RichText text={c} />
                              </td>
                            )
                          )}
                        </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
              );
            })()
          ) : null}
        </Section>
      ))}
    </>
  );
}

/** The one FAQ style across the site: <details> rows under one heading. */
export function Faq({ items }: { items: { question: string; answer: string }[] }) {
  if (!items?.length) return null;
  return (
    <Section className="rc-section" title="Frequently asked questions" id="faq">
      <div className="rc-faq">
        {items.map((f) => (
          <details key={f.question} className="rc-faq__item">
            <summary>{f.question}</summary>
            <div className="rc-prose">
              <p>
                <RichText text={f.answer} />
              </p>
            </div>
          </details>
        ))}
      </div>
    </Section>
  );
}

/** Closing band: one action, the page's own verb, back to its tool. */
export function ClosingBand({ text, href, label }: { text: string; href: string; label: string }) {
  return (
    <Section className="rc-section rc-closing" id="closing" title="&nbsp;">
      <div className="rc-closing__box">
        <p className="rc-closing__text">{text}</p>
        <Link className="rc-button rc-button--primary" href={href}>
          {label}
        </Link>
      </div>
    </Section>
  );
}

/** Standard inner-page shell: chrome, main, footer. */
export function PageShell({
  children,
  config,
  language,
}: {
  children: ReactNode;
  config: import("@/lib/site-config").SiteConfig;
  language: string;
}) {
  return (
    <>
      <SiteHeaderBlock config={config} language={language} />
      <main id="main" className="rc-main">
        <div className="rc-container">{children}</div>
      </main>
      <SiteFooterBlock config={config} language={language} />
    </>
  );
}

import { SiteFooter as SiteFooterImpl, SiteHeader as SiteHeaderImpl } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";

type RowObject = { cells: string[]; status?: string; recordKey?: string };

function SiteHeaderBlock({ config, language }: { config: import("@/lib/site-config").SiteConfig; language: string }) {
  return <SiteHeaderImpl config={config} lang={language} strings={uiStringsFor(language)} />;
}
function SiteFooterBlock({ config, language }: { config: import("@/lib/site-config").SiteConfig; language: string }) {
  return <SiteFooterImpl config={config} lang={language} strings={uiStringsFor(language)} />;
}
