import "server-only";
import { Container, HeroTool, Section } from "@/components/Layout";
import { contentFromRoute, type PageContent } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import RoasProfitBench from "@/components/native/RoasProfitBench";
import { ContentSections, Faq } from "@/components/native/ContentSections";

export const metadata = {
  title: "ROAS Calculator — Free Break-Even & Profit Calculator",
  description: "ROAS, break-even ROAS, max CPA and profit per order from your real ad numbers.",
} as const;

const language = "en";

export default function HomePage({ content, config }: NativeRouteProps) {
  const page: PageContent = content ?? contentFromRoute("/");
  const strings = uiStringsFor(language);
  return (
    <>
      <SiteHeader config={config} lang={language} strings={strings} />
      <main id="main" className="rc-main">
        <Container>
          <HeroTool title={page.h1} lede={page.heroText} strings={strings}>
            <RoasProfitBench strings={strings} />
          </HeroTool>
        </Container>
        <ContentSections sections={page.sections} />
        <Faq items={page.faq ?? []} />
        <ClosingBand
          text="Run your own ad numbers through the calculator."
          href="#tool"
          label="Calculate my ROAS"
        />
      </main>
      <SiteFooter config={config} lang={language} strings={strings} />
    </>
  );
}
