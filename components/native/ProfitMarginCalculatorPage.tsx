import ContentPage from "./ContentPage";
import type { NativeRouteProps } from "./registry";

// /profit-margin-calculator/ — the copy's own sections, in the copy's order
// (composition: profit_margin_calculator → tool_page → tool + sections by
// source). The tool block anchors the composition's `tool` node and renders
// once at #tool.
export default function ProfitMarginCalculatorPage({ config, lang, strings, route, content }: NativeRouteProps) {
  return (
    <ContentPage
      config={config}
      lang={lang}
      strings={strings}
      route={route}
      content={content}
      tool={
        <>
          <p className="ss-alert">The live calculator is on the home page. <a href="/">Run the free ROAS calculator →</a></p>
          <p className="ss-alert">Selling on Amazon? Get the per-unit view with fees included: <a href="/amazon-fba-profit-calculator/">Amazon FBA profit calculator</a>.</p>
        </>
      }
      toolTitle="Profit margin calculator"
      closing="Work out your net margin per order — then price the next one with the selling price calculator."
    />
  );
}
