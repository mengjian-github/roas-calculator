import ContentPage from "./ContentPage";
import type { NativeRouteProps } from "./registry";

// /selling-price-calculator/ — the copy's own sections, in the copy's order
// (composition: selling_price_calculator → tool_page → tool + sections by
// source). The tool block anchors the composition's `tool` node and renders
// once at #tool.
export default function SellingPriceCalculatorPage({ config, lang, strings, route, content }: NativeRouteProps) {
  return (
    <ContentPage
      config={config}
      lang={lang}
      strings={strings}
      route={route}
      content={content}
      tool={<p className="ss-alert">The live calculator is on the home page. <a href="/">Run the free ROAS calculator →</a></p>}
      toolTitle="Selling price calculator"
      closing="Price to a target margin — then check what that price does to your break-even ROAS."
    />
  );
}
