import ContentPage from "./ContentPage";
import { ContentSections, Faq } from "./ContentSections";
import { contentFromRoute } from "@/lib/content";
import { RestorePurchase } from "@/components/RestorePurchase";
import type { NativeRouteProps } from "./registry";

// /pricing/ — the copy's own sections, in the copy's order
// (composition: pricing → pricing_page → pricing_table → tier cards, plus
// pricing_faq, why_pro_free and how_billing_works). Guest buyers recover a
// purchase with the restore action beside the billing-portal section; the
// entitlement is matched to the verified Google email server-side.
export default function PricingPage({ config, lang, strings, route, content }: NativeRouteProps) {
  const page = content ?? contentFromRoute(route);
  return (
    <ContentPage config={config} lang={lang} strings={strings} route={route} content={content}>
      <>
        <ContentSections sections={page.sections} />
        <RestorePurchase className="rc-section" />
        <Faq items={page.faq ?? []} />
      </>
    </ContentPage>
  );
}
