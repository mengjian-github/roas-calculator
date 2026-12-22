import ContentPage from "./ContentPage";
import type { NativeRouteProps } from "./registry";

// /markup-calculator/ — the copy's own sections, in the copy's order
// (composition: markup_calculator → tool_page → tool + sections by source).
// The tool block anchors the composition's `tool` node and renders once at #tool.
export default function MarkupCalculatorPage({ config, lang, strings, route, content }: NativeRouteProps) {
  return (
    <ContentPage
      config={config}
      lang={lang}
      strings={strings}
      route={route}
      content={content}
      tool={<p className="ss-alert">The live calculator is on the home page. <a href="/">Run the free ROAS calculator →</a></p>}
      toolTitle="Markup calculator"
      closing="Turn your cost into a selling price with the right markup — then check the margin it leaves behind."
    />
  );
}
