import ContentPage from "./ContentPage";
import type { NativeRouteProps } from "./registry";

// /cookies/ — the copy's own sections, in the copy's order
// (composition: cookies → legal_page → document_body). Rendered as a
// copy-only page: chrome, h1 + hero, the document's sections, closing band.
export default function CookiesPage({ config, lang, strings, route, content }: NativeRouteProps) {
  return (
    <ContentPage config={config} lang={lang} strings={strings} route={route} content={content} />
  );
}
