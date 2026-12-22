import ContentPage from "./ContentPage";
import type { NativeRouteProps } from "./registry";

// /cpa-calculator/ — the copy's own sections, in the copy's order
// (composition: cpa_calculator → tool_page → tool + sections by source).
// The tool block anchors the composition's `tool` node and renders once at #tool.
export default function CpaCalculatorPage({ config, lang, strings, route, content }: NativeRouteProps) {
  return (
    <ContentPage
      config={config}
      lang={lang}
      strings={strings}
      route={route}
      content={content}
      tool={<p className="ss-alert">The live calculator is on the home page. <a href="/">Run the free ROAS calculator →</a></p>}
      toolTitle="CPA calculator"
      closing="Find your actual CPA, the most you can afford and the target to aim for — then check it against the margin tools."
    />
  );
}
