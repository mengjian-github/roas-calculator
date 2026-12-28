# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-28 · 仅修这个联系表单：修留言提交失败的问题，继续沿本站已有收件箱字段存储，写失败或缺库时返回失败，不动限速、旧记录和其它接口；原稿的手续费修正、价格、匿名计算、登录、支付与订阅全部保留。 — owner's words: "接本稿联系表单唯一阻断。仅修正本版 worker 联系留言，沿已有本站收件箱字段存储，写失败或缺库返回失败，保留原限速、旧记录和其它接口。原稿手续费修正、价格、匿名计算、登录、支付与原订阅均保留。" — examples, not rules: 150 收入、50 投放、三单原样例收费4%利润28、零费34 — why: 这是针对本站当前版本的一处具体修复要求，其它功能明确不动。 (from owner)
- 2026-12-28 · 恢复按净价逐单计手续费、按扣退款后的实际收入计算期间手续费，并同步更新利润、保本回报率、获客成本、瀑布图和 CSV 输出。 — owner's words: "恢复按净价计算每单支付手续费，按扣退款后的实际收入计算期间手续费，避免漏扣或重复计费，同步利润、保本回报率、获客成本、瀑布图和 CSV。" — examples, not rules: 收入150、投放50、3单、每单15加5和固定2时费率4%利润28、零费率34; 保留现有免费路径和原检查 — why: 避免手续费漏扣或重复计费，保证各处指标一致。 (from owner)
- 2026-12-26 · ROAS Calculator keeps its prefilled example values and their styling, with the deep-blue-and-yellow brand retained, a logo reduced to 32–40px, and brand and navigation aligned. — owner's words: "仅按当前项目正式源代码做下述小范围修复。保留原品牌、语言、页面路径、内链、SEO、无障碍、登录、定价、支付、权益、数据、统计、API、安全头及既有功能。不要改部署及后台配置。按既有质量和自动发布流程。用现有组件及局部样式，避免全局覆盖、固定列宽、裁切或隐藏溢出掩盖问题，桌面1440、平板768和手机320均验键盘、菜单和工具交互。 首页 RoasProfitBench、lib/roas-profit-bench.ts 和实际注入的 recipe-styles。双表各有12个相同ID，点示例手续费标签竟聚焦主表。每个实例用稳定 useId 前缀隔离所有 input、label、hint/error、aria关系，双表状态及下载独立。保留预填示例及其样式，空主表不要启动就满屏红字，按交互显示一次有效提示，负值成本/费用及时拒算并清空该表旧结果和导出，修正恢复。computeBench把付款手续" — examples, not rules: 标题简洁; 桌面主计算区留合理宽度; 用均衡两列分组紧凑显示相关输入及单位; 展开按钮有内边距 — why: The operator wants the fix to preserve what already works visually while correcting the double-table, layout and fee bugs. (from owner)
- 2026-12-26 · This site's pages, paths, brand, language, SEO, login, pricing, payments, entitlements, data, stats, API and security headers stay as they are; only the described in-code fixes are made. — owner's words: "仅按当前项目正式源代码做下述小范围修复。保留原品牌、语言、页面路径、内链、SEO、无障碍、登录、定价、支付、权益、数据、统计、API、安全头及既有功能。不要改部署及后台配置。" — why: The operator scoped this run to a narrow repair of the formal source without touching deployment or backend configuration. (from owner)

## Never do
_(none yet)_

## Product decisions
- 2026-12-22 · Maker chose build: The whole tree compiles: `tsc --noEmit` and `next build` pass with ZERO TypeScript errors, and every page under components/native/ renders against the shared co — why: The layer is the build, not the plan or the design: these are pure frontend type-contract errors inside components/native/*.tsx — pages and shared components (NativeRouteProps, SiteChrome, HeroTool, SectionProps, PageTable) drifted apart, p [seen 2×] (from run_e9401919-a1b)

## Open issues
- 2026-12-23 · QA keeps finding: build-gate:/:tool-sample-failing:roas-profit-bench/negative-cost-guard: the built tool does not give what this acceptance sample expects (contains: expected output to include Costs cannot be negative; s — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_f49c639f-8e2-infra-qa)
- 2026-12-23 · QA keeps finding: build-gate:/:text-invisible:desktop-1440 .ss-wordmark > span 1.03:1<1.5:1 (ink #141a26 on #0e1b3f) "Roas Calculator" — why: it blocked 4 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 4×] (from run_eb9431b5-6ac-infra-qa)

## Lessons
_(none yet)_
