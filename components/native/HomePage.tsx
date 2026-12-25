import { Container, HeroTool, Section } from "@/components/Layout";
import { contentFromRoute, type PageContent } from "@/lib/content";
import { RichText, ContentSections, Faq, ClosingBand } from "@/components/native/ContentSections";
import { SAMPLE_INPUT_FIELDS } from "@/lib/roas-profit-bench";
import type { NativeRouteProps } from "@/components/native/registry";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import RoasProfitBench from "@/components/native/RoasProfitBench";
import type { PageSection } from "@/lib/content";

export const metadata = {
  title: "ROAS Calculator — Free Break-Even & Profit Calculator",
  description: "ROAS, break-even ROAS, max CPA and profit per order from your real ad numbers.",
} as const;

const language = "en";

/** Section 0 is the worked example: it carries a second, preloaded tool instance. */
function WorkedExample({ section, strings }: { section: PageSection; strings: Record<string, string> }) {
  return (
    <Section className="rc-section ss-band" title={section.title} id={section.id}>
      <div className="rc-prose">
        <p>
          <RichText text={section.body} />
        </p>
      </div>
      {section.steps ? (
        <ol className="rc-steps">
          {section.steps.map((st) => (
            <li key={st.title}>
              <strong>{st.title}</strong> <span><RichText text={st.body} /></span>
            </li>
          ))}
        </ol>
      ) : null}
      <div className="bench--worked">
        <RoasProfitBench strings={strings} initialValues={SAMPLE_INPUT_FIELDS} variant="worked-example" />
      </div>
      {section.table ? (
        <div className="ss-scroll rc-table-wrap">
          <table className="rc-table">
            <caption>{section.table.caption}</caption>
            <thead>
              <tr>
                {section.table.columns.map((h) => (
                  <th key={h} scope="col">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {section.table.rows.map((row, i) => {
                const cells = Array.isArray(row) ? row : row.cells;
                return (
                  <tr key={i}>
                    {cells.map((c, j) =>
                      j === 0 ? (
                        <th key={j} scope="row"><RichText text={c} /></th>
                      ) : (
                        <td key={j} data-label={section.table!.columns[j]}><RichText text={c} /></td>
                      )
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </Section>
  );
}

export default function HomePage({ content, config, route }: NativeRouteProps) {
  const page: PageContent = content ?? contentFromRoute(route);
  const strings = uiStringsFor(language);
  const [worked, ...rest] = page.sections;
  return (
    <>
      <SiteHeader config={config} currentPath={route?.path} />
      <main id="main" className="rc-main">
        <Container>
          <HeroTool title={page.h1} intro={page.heroText} id="tool">
            <RoasProfitBench strings={strings} />
          </HeroTool>
        </Container>
        {worked ? <WorkedExample section={worked} strings={strings} /> : null}
        <ContentSections sections={rest} />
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
