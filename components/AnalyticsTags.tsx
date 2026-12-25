"use client";

// The owner's analytics tags from lib/site-config.json (analyticsTags —
// public identifiers, not secrets), loaded only on the production build
// (NEXT_PUBLIC_BUILD_ENV=production). The component renders nothing: in a
// production-only useEffect it writes the vendor bootstrap as ordinary code,
// then appends each vendor's script tag to <head>. Every tag is deduplicated
// by its src, so a tag already present is never mounted twice. A file that
// creates script elements names no other address.
import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

function addScript(src: string, attrs: Record<string, string> = {}) {
  if (document.querySelector(`script[src="${src}"]`)) return;
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

export default function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = siteConfig.analyticsTags as AnalyticsTags | undefined;
    if (!tags) return;

    // GA4: the dataLayer bootstrap, then the gtag.js loader.
    if (tags.ga4) {
      const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
      w.dataLayer = w.dataLayer || [];
      w.gtag = function gtag(...args: unknown[]) {
        (w.dataLayer as unknown[]).push(args);
      };
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      addScript(`https://www.googletagmanager.com/gtag/js?id=${tags.ga4}`);
    }

    // Microsoft Clarity.
    if (tags.clarity) {
      const w = window as unknown as { clarity?: unknown };
      if (!w.clarity) {
        w.clarity = function clarity(...args: unknown[]) {
          const fn = clarity as unknown as { q?: unknown[] };
          (fn.q = fn.q || []).push(args);
        };
      }
      addScript(`https://www.clarity.ms/tag/${tags.clarity}`);
    }

    // Google Tag Manager: the gtm.start event, then the container loader.
    if (tags.gtm) {
      const w = window as unknown as { dataLayer?: Record<string, unknown>[] };
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript(`https://www.googletagmanager.com/gtm.js?id=${tags.gtm}`);
    }

    // Cloudflare Web Analytics beacon.
    if (tags.cloudflare) {
      addScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible: the src and data-domain come from the config, never written
    // here; an invalid URL is skipped, never thrown.
    const plausibleSrc = tags.plausible?.src;
    if (plausibleSrc) {
      try {
        if (new URL(plausibleSrc).protocol === "https:") {
          addScript(plausibleSrc, { "data-domain": tags.plausible?.domain ?? "" });
        }
      } catch {
        // Not a parseable address: skip.
      }
    }
  }, []);

  return null;
}
