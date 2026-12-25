import ContentPage from "./ContentPage";
import AmazonFbaProfitCalculator from "./AmazonFbaProfitCalculator";
import type { NativeRouteProps } from "./registry";

// /amazon-fba-profit-calculator/ — the copy's own sections, in the copy's
// order (composition: amazon_fba_profit_calculator → tool_page → tool +
// sections by source). The FBA preset of the site's per-order engine renders
// once at #calculator, the anchor the copy links to; no toolTitle, so it
// sits on the first screen under the hero.
export default function AmazonFbaProfitCalculatorPage({
  config,
  lang,
  strings,
  route,
  content,
}: NativeRouteProps) {
  return (
    <ContentPage
      config={config}
      lang={lang}
      strings={strings}
      route={route}
      content={content}
      tool={<AmazonFbaProfitCalculator />}
      closing="Price the next unit with the FBA numbers in hand — then check the margin across your whole catalogue."
    />
  );
}
