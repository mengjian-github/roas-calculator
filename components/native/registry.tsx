import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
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
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/break-even-roas-calculator/": BreakEvenRoasCalculatorPage,
  "/cpa-calculator/": CpaCalculatorPage,
  "/profit-margin-calculator/": ProfitMarginCalculatorPage,
  "/markup-calculator/": MarkupCalculatorPage,
  "/selling-price-calculator/": SellingPriceCalculatorPage,
  "/pricing/": PricingPage,
  "/contact/": ContactPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
  "/cookies/": CookiesPage,
  "/refund/": RefundPage,
};
