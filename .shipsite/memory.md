# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-12-22 · Maker chose build: The whole tree compiles: `tsc --noEmit` and `next build` pass with ZERO TypeScript errors, and every page under components/native/ renders against the shared co — why: The layer is the build, not the plan or the design: these are pure frontend type-contract errors inside components/native/*.tsx — pages and shared components (NativeRouteProps, SiteChrome, HeroTool, SectionProps, PageTable) drifted apart, p [seen 2×] (from run_e9401919-a1b)

## Open issues
- 2026-12-23 · QA keeps finding: build-gate:/:text-invisible:desktop-1440 .ss-wordmark > span 1.03:1<1.5:1 (ink #141a26 on #0e1b3f) "Roas Calculator" — why: it blocked 3 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 3×] (from run_6ea35d37-c19-infra-qa)

## Lessons
_(none yet)_
