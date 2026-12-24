// The one composed page for every copy-only route: chrome, the page's own
// h1 and hero text, its sections in their approved order, its FAQ, and the
// closing action the copy carries. Sections with a tool (the five
// calculators) render their tool component first; every other page is this
// renderer alone. The composition for a route lives in
// lib/site-config.json routeCompositions; this component follows it
// (sections in array order, no invented blocks).
import Link from "next/link";
import type { ReactNode } from "react";

import { Container, HeroTool, Section } from "@/components/Layout";
import { ContentSections, Faq } from "@/components/native/ContentSections";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { contentFromRoute, type PageContent } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";
import { uiStringsFor } from "@/lib/ui-strings";

const language = "en";

export type ContentPageProps = NativeRouteProps & {
  /** The route's own tool (a calculator) or form, placed on the first screen. */
  tool?: ReactNode;
  /** The tool's anchor section heading; the composition's first block. */
  toolTitle?: string;
  /** The page's own closing line and action (the copy's last block): the
   *  line alone, or the line with the action it points at. */
  closing?: string | { text: string; href: string; label: string };
  /** True when the page's sections and FAQ already include every copy
   *  block (a legal page renders its own long read); false adds the FAQ. */
  sectionsOnly?: boolean;
  /** The page's own blocks (a contact form, its sections) rendered in place
   *  of the copy's sections and FAQ when it must interleave them. */
  children?: ReactNode;
};

export default function ContentPage({
  content,
  config,
  route,
  tool,
  toolTitle,
  closing,
  children,
  sectionsOnly = false,
  lang,
  strings: routeStrings,
}: ContentPageProps) {
  const page: PageContent = content ?? contentFromRoute(route);
  const strings = routeStrings ?? uiStringsFor(language);
  const showFaq = !sectionsOnly && Boolean(page.faq?.length);
  return (
    <>
      <SiteHeader config={config} currentPath={route?.path} lang={lang ?? language} strings={strings} />
      <main id="main" className="rc-main">
        <Container>
          <HeroTool title={page.h1} intro={page.heroText}>
            {/* The tool renders once: when toolTitle names its own #tool
                section below, the hero keeps only the title and intro. */}
            {toolTitle ? null : (tool ?? null)}
          </HeroTool>
        </Container>
        {toolTitle ? (
          <Section id="tool" title={toolTitle}>
            {tool ?? null}
          </Section>
        ) : null}
        {children ?? (
          <>
            <ContentSections sections={page.sections} />
            {showFaq ? <Faq items={page.faq ?? []} /> : null}
          </>
        )}
        {closing ? (
          <Section className="rc-section rc-closing" id="closing">
            <div className="rc-closing__box">
              <p className="rc-closing__text">{typeof closing === "string" ? closing : closing.text}</p>
              {typeof closing === "string" ? null : (
                <Link className="rc-button rc-button--primary" href={closing.href}>
                  {closing.label}
                </Link>
              )}
            </div>
          </Section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
