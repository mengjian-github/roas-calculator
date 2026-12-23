import { Container, HeroTool, Section } from "@/components/Layout";
import { contentFromRoute, type PageContent } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import RoasProfitBench from "@/components/native/RoasProfitBench";
import { ClosingBand, ContentSections, Faq } from "@/components/native/ContentSections";

export const metadata = {
  title: "ROAS Calculator — Free Break-Even & Profit Calculator",
  description: "ROAS, break-even ROAS, max CPA and profit per order from your real ad numbers.",
} as const;

const language = "en";

export default function HomePage({ content, config, route }: NativeRouteProps) {
  const page: PageContent = content ?? contentFromRoute(route);
  const strings = uiStringsFor(language);
  return (
    <>
      <SiteHeader config={config} currentPath={route?.path} />
      <main id="main" className="rc-main">
        <Container>
          <HeroTool title={page.h1} intro={page.heroText} id="tool">
            <RoasProfitBench strings={strings} />
          </HeroTool>
        </Container>
        <div className="ss-full">
          <div className="ss-container">
            <figure className="rc-figure">
              <figcaption className="rc-figure__cap">
                <span>What the calculator works out from your ad numbers</span>
              </figcaption>
              <div className="rc-figure__flow">
                <div className="rc-figure__col">
                  <span className="rc-figure__label">You enter</span>
                  <span className="rc-figure__chip">Ad spend</span>
                  <span className="rc-figure__chip">Attributed revenue</span>
                  <span className="rc-figure__chip">Costs per order</span>
                </div>
                <span className="rc-figure__arrow" aria-hidden="true">
                  →
                </span>
                <div className="rc-figure__col">
                  <span className="rc-figure__label">It returns</span>
                  <span className="rc-figure__chip">ROAS</span>
                  <span className="rc-figure__chip">Break-even ROAS</span>
                  <span className="rc-figure__chip">Max CPA</span>
                  <span className="rc-figure__chip">Profit per order</span>
                </div>
              </div>
            </figure>
          </div>
        </div>
        <ContentSections sections={page.sections} />
        <Faq items={page.faq ?? []} />
        <ClosingBand
          text="Run your own ad numbers through the calculator."
          href="#tool"
          label="Calculate my ROAS"
        />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
