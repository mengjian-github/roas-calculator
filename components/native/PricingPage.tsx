import ContentPage from "./ContentPage";
import type { NativeRouteProps } from "./registry";

// /pricing/ — the copy's own sections, in the copy's order
// (composition: pricing → pricing_page → pricing_table → tier cards, plus
// pricing_faq, why_pro_free and how_billing_works). The site launches free
// first: every CTA in the copy is a plain link (no checkout control), and
// this page renders the approved copy unchanged.
export default function PricingPage({ config, lang, strings, route, content }: NativeRouteProps) {
  return (
    <ContentPage config={config} lang={lang} strings={strings} route={route} content={content} />
  );
}
