import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import type { UiStrings } from "../../lib/ui-strings";

import HomePage from "./HomePage";
import AmazonFbaProfitCalculatorPage from "./AmazonFbaProfitCalculatorPage";
import BreakEvenRoasCalculatorPage from "./BreakEvenRoasCalculatorPage";
import CpaCalculatorPage from "./CpaCalculatorPage";
import ProfitMarginCalculatorPage from "./ProfitMarginCalculatorPage";
import MarkupCalculatorPage from "./MarkupCalculatorPage";
import SellingPriceCalculatorPage from "./SellingPriceCalculatorPage";
import PricingPage from "./PricingPage";
import ContactPage from "./ContactPage";
import PrivacyPage from "./PrivacyPage";
import TermsPage from "./TermsPage";
import CookiesPage from "./CookiesPage";
import RefundPage from "./RefundPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
  /** The page's language code (every native page derives its UI strings from it). */
  lang: string;
  /** The page's UI strings for that language. */
  strings: UiStrings;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/break-even-roas-calculator/": BreakEvenRoasCalculatorPage,
  "/cpa-calculator/": CpaCalculatorPage,
  "/profit-margin-calculator/": ProfitMarginCalculatorPage,
  "/amazon-fba-profit-calculator/": AmazonFbaProfitCalculatorPage,
  "/markup-calculator/": MarkupCalculatorPage,
  "/selling-price-calculator/": SellingPriceCalculatorPage,
  "/pricing/": PricingPage,
  "/contact/": ContactPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
  "/cookies/": CookiesPage,
  "/refund/": RefundPage,
};
