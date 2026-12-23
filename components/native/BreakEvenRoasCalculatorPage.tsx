import ContentPage from "./ContentPage";
import type { NativeRouteProps } from "./registry";

// /break-even-roas-calculator/ — the copy's own sections, in the copy's order
// (composition: break_even_roas_calculator → tool_page → tool + sections by
// source). The tool is the home page's live calculator; the tool block here
// anchors the composition's `tool` node and renders once at #tool.
export default function BreakEvenRoasCalculatorPage({ config, lang, strings, route, content }: NativeRouteProps) {
  return (
    <ContentPage
      config={config}
      lang={lang}
      strings={strings}
      route={route}
      content={content}
      tool={<p className="ss-alert">The live calculator is on the home page. <a href="/">Run the free ROAS calculator →</a></p>}
      toolTitle="Break-even ROAS calculator"
      closing="Work out the minimum ROAS you need — then find the CPA and margin numbers that sit behind it."
    />
  );
}
