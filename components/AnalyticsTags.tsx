"use client";
// The owner's analytics tags (lib/site-config.json, key analyticsTags), read
// from the config and injected once into document.head on the production
// build only. The preview never loads them, so QA traffic stays out of the
// owner's reporting. Renders nothing; every URL in this file is one of the
// vendors named by the config (GA4, Clarity, Google Tag Manager, Plausible)
// or Cloudflare's own beacon — no other address ever appears here.

import { useEffect } from "react";
import siteConfig from "@/lib/site-config.json";

type AnalyticsTagsConfig = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string } | null;
};

function appendScript(src: string, configure?: (el: HTMLScriptElement) => void): void {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  configure?.(script);
  document.head.appendChild(script);
}

function loadAnalyticsTags(): void {
  const tags = (siteConfig as { analyticsTags?: AnalyticsTagsConfig }).analyticsTags;
  if (!tags) return;

  // Google Analytics 4 — bootstrap first (ordinary code, never script text),
  // then the gtag loader for this container.
  const ga4 = typeof tags.ga4 === "string" ? tags.ga4 : "";
  if (ga4) {
    const w = window as unknown as {
      dataLayer?: unknown[];
      gtag?: (...args: unknown[]) => void;
    };
    w.dataLayer = w.dataLayer || [];
    w.gtag = function gtag() {
      (w.dataLayer as unknown[]).push(arguments);
    };
    w.gtag("js", new Date());
    w.gtag("config", ga4);
    appendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`);
  }

  // Microsoft Clarity — the queue bootstrap, then this project's tag.
  const clarity = typeof tags.clarity === "string" ? tags.clarity : "";
  if (clarity) {
    const w = window as unknown as {
      clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
    };
    if (!w.clarity) {
      // Ordinary code, never script text: calls made before the tag loads
      // queue here and are replayed by Clarity when it arrives.
      const queue: unknown[] = [];
      const bootstrap = function clarity(this: unknown): void {
        queue.push(arguments);
      } as unknown as ((...args: unknown[]) => void) & { q?: unknown[] };
      bootstrap.q = queue;
      w.clarity = bootstrap;
    }
    appendScript(`https://www.clarity.ms/tag/${encodeURIComponent(clarity)}`);
  }

  // Google Tag Manager — the dataLayer bootstrap, then the container loader.
  const gtm = typeof tags.gtm === "string" ? tags.gtm : "";
  if (gtm) {
    const w = window as unknown as { dataLayer?: unknown[] };
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    appendScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`);
  }

  // Cloudflare Web Analytics — the beacon token rides on the script element
  // when the config carries one.
  const cloudflare = typeof tags.cloudflare === "string" ? tags.cloudflare : "";
  if (cloudflare) {
    appendScript("https://static.cloudflareinsights.com/beacon.min.js", (el) => {
      el.setAttribute("data-cf-beacon", JSON.stringify({ token: cloudflare }));
    });
  }

  // Plausible — src and data-domain both come from the config, never a
  // literal here; an address that is not https: is skipped.
  const plausible = tags.plausible;
  const plausibleSrc = typeof plausible?.src === "string" ? plausible.src : "";
  if (plausibleSrc) {
    try {
      if (new URL(plausibleSrc).protocol === "https:") {
        appendScript(plausibleSrc, (el) => {
          const domain = typeof plausible?.domain === "string" ? plausible.domain : "";
          if (domain) el.setAttribute("data-domain", domain);
        });
      }
    } catch {
      // An unparseable address contributes no tag.
    }
  }
}

// One injection per page load: the root layout mounts this once, and the
// flag keeps a remount from appending the same tags twice.
let injected = false;

export default function AnalyticsTags() {
  useEffect(() => {
    // Production build only: the preview never loads the owner's tags.
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    if (injected) return;
    injected = true;
    loadAnalyticsTags();
  }, []);

  return null;
}
