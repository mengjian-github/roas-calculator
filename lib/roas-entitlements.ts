/**
 * Paid plan entitlements for the ROAS calculator (plan pricing.md):
 *   Free    — 5 saved scenarios, no bulk import, no sensitivity report, no multi-product report.
 *   Pro     — 500 saved scenarios, 200 imported CSV rows/month, 20 sensitivity reports/month.
 *   Pro Max — 2,000 saved scenarios, 2,000 imported CSV rows/month, 100 sensitivity reports/month,
 *             multi-product reports for up to 20 products.
 * Everything runs on the visitor's device (pricing.md: runtime kind on_device, unit cost 0);
 * the monthly counters and saved scenarios live in localStorage, keyed by UTC month.
 */

import {
  completeInput,
  computeBench,
  round2,
  validate,
  DEFAULT_INPUT,
  type BenchInput,
  type BenchResult,
  type RawBenchInput,
} from "./roas-profit-bench";

export type PlanTier = "free" | "pro" | "pro_max";

export type TierLimits = {
  savedScenarios: number;
  csvImportRowsPerMonth: number;
  sensitivityReportsPerMonth: number;
  multiProductProducts: number;
};

export const TIER_LIMITS: Record<PlanTier, TierLimits> = {
  free: { savedScenarios: 5, csvImportRowsPerMonth: 0, sensitivityReportsPerMonth: 0, multiProductProducts: 0 },
  pro: { savedScenarios: 500, csvImportRowsPerMonth: 200, sensitivityReportsPerMonth: 20, multiProductProducts: 0 },
  pro_max: { savedScenarios: 2000, csvImportRowsPerMonth: 2000, sensitivityReportsPerMonth: 100, multiProductProducts: 20 },
};

/** Maps the Worker's plan id ("pro", "pro_annual", "pro_max", "pro_max_annual", "free") to a tier. */
export function planTier(plan: string | null | undefined): PlanTier {
  const p = String(plan ?? "").trim().toLowerCase();
  if (p === "pro_max" || p.startsWith("pro_max_") || p === "pro-max" || p === "pro-max-annual") return "pro_max";
  if (p === "pro" || p === "pro_annual" || p === "pro-monthly" || p === "pro-annual") return "pro";
  return "free";
}

export function tierLabel(tier: PlanTier): string {
  return tier === "pro_max" ? "Pro Max" : tier === "pro" ? "Pro" : "Free";
}

/* ------------------------------------------------------------------ */
/* Monthly usage counters (localStorage, UTC calendar month)          */
/* ------------------------------------------------------------------ */

export type MonthlyUsage = { month: string; csvRows: number; sensitivityReports: number };

const USAGE_KEY = "roas-usage-v1";

export function monthKey(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readUsage(): MonthlyUsage {
  const fresh: MonthlyUsage = { month: monthKey(), csvRows: 0, sensitivityReports: 0 };
  const store = storage();
  if (!store) return fresh;
  try {
    const raw = store.getItem(USAGE_KEY);
    if (!raw) return fresh;
    const parsed = JSON.parse(raw) as Partial<MonthlyUsage>;
    if (parsed.month !== fresh.month) return fresh;
    return {
      month: fresh.month,
      csvRows: Math.max(0, Number(parsed.csvRows) || 0),
      sensitivityReports: Math.max(0, Number(parsed.sensitivityReports) || 0),
    };
  } catch {
    return fresh;
  }
}

export function addUsage(patch: Partial<Pick<MonthlyUsage, "csvRows" | "sensitivityReports">>): MonthlyUsage {
  const current = readUsage();
  const next: MonthlyUsage = {
    month: current.month,
    csvRows: current.csvRows + Math.max(0, Math.round(patch.csvRows ?? 0)),
    sensitivityReports: current.sensitivityReports + Math.max(0, Math.round(patch.sensitivityReports ?? 0)),
  };
  const store = storage();
  if (store) {
    try {
      store.setItem(USAGE_KEY, JSON.stringify(next));
    } catch {
      /* quota or private mode: counters stay in memory for the session */
    }
  }
  return next;
}

/* ------------------------------------------------------------------ */
/* Saved scenarios (localStorage)                                     */
/* ------------------------------------------------------------------ */

export type SavedScenario = {
  id: string;
  name: string;
  savedAt: string;
  currency: string;
  input: BenchInput;
};

const SAVED_KEY = "roas-saved-scenarios-v1";

function isBenchInput(value: unknown): value is BenchInput {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  const keys: Array<keyof BenchInput> = [
    "adSpend",
    "revenue",
    "orders",
    "price",
    "goods",
    "delivery",
    "discount",
    "paymentPct",
    "flatFee",
    "refundRate",
    "targetRoas",
  ];
  return keys.every((k) => typeof v[k] === "number" && Number.isFinite(v[k]));
}

export function readSavedScenarios(): SavedScenario[] {
  const store = storage();
  if (!store) return [];
  try {
    const raw = store.getItem(SAVED_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is SavedScenario => {
      if (!entry || typeof entry !== "object") return false;
      const e = entry as Record<string, unknown>;
      return typeof e.id === "string" && typeof e.name === "string" && isBenchInput(e.input);
    });
  } catch {
    return [];
  }
}

export function writeSavedScenarios(list: SavedScenario[]): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(SAVED_KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable: the list keeps working for this session */
  }
}

/* ------------------------------------------------------------------ */
/* Bulk CSV scenario import                                           */
/* ------------------------------------------------------------------ */

export const IMPORT_COLUMNS = [
  "name",
  "ad_spend",
  "attributed_revenue",
  "orders",
  "price_per_order",
  "goods_cost",
  "delivery_cost",
  "discount",
  "payment_pct",
  "flat_fee",
  "refund_rate",
  "target_roas",
] as const;

export type ImportColumn = (typeof IMPORT_COLUMNS)[number];

export const IMPORT_TEMPLATE = `${IMPORT_COLUMNS.join(",")}\nExample product,2400,2500,50,50,15,5,0,4,2,0,3`;

const HEADER_ALIASES: Record<ImportColumn, string[]> = {
  name: ["name", "product", "scenario", "label", "title"],
  ad_spend: ["adspend", "spend", "adcost", "advertising"],
  attributed_revenue: ["attributedrevenue", "revenue", "sales"],
  orders: ["orders", "ordercount"],
  price_per_order: ["priceperorder", "price", "aov", "orderprice"],
  goods_cost: ["goodscost", "goods", "cogs", "productcost"],
  delivery_cost: ["deliverycost", "delivery", "shipping"],
  discount: ["discount"],
  payment_pct: ["paymentpct", "paymentproviderpct", "payment", "paymentfeepercent", "paymentpercent"],
  flat_fee: ["flatfee", "fixedfee"],
  refund_rate: ["refundrate", "refund", "refunds"],
  target_roas: ["targetroas", "roastarget"],
};

function normalizeHeader(cell: string): string {
  return cell.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Splits one CSV line, honouring double-quoted fields. */
function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      cells.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells.map((c) => c.trim());
}

function parseNumberCell(cell: string | undefined): number | undefined {
  if (cell == null) return undefined;
  const cleaned = cell.replace(/[^0-9eE+\-.]/g, "");
  if (cleaned.trim() === "") return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

export type ImportRow = { name: string; input: BenchInput };

/**
 * Parses pasted or uploaded CSV rows into validated bench inputs.
 * Accepts either the template header (import columns, any order) or bare
 * positional rows in IMPORT_COLUMNS order. Rows are capped at maxRows.
 */
export function parseImportCsv(text: string, maxRows: number = 2000): { rows: ImportRow[]; errors: string[] } {
  const errors: string[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (!lines.length) return { rows: [], errors: ["Paste CSV rows or choose a CSV file first."] };

  const firstCells = splitCsvLine(lines[0]);
  const normalized = firstCells.map(normalizeHeader);
  const aliasLookup = new Map<string, ImportColumn>();
  for (const col of IMPORT_COLUMNS) {
    for (const alias of HEADER_ALIASES[col]) aliasLookup.set(alias, col);
  }
  const headerMatches = normalized.filter((cell) => aliasLookup.has(cell)).length;
  const hasHeader = headerMatches >= 3;

  let columnAt: Partial<Record<ImportColumn, number>> = {};
  let startIndex = 0;
  if (hasHeader) {
    normalized.forEach((cell, index) => {
      const col = aliasLookup.get(cell);
      if (col && columnAt[col] === undefined) columnAt[col] = index;
    });
    startIndex = 1;
    if (columnAt.ad_spend === undefined || columnAt.orders === undefined || columnAt.price_per_order === undefined) {
      return {
        rows: [],
        errors: ["The header needs at least ad_spend, orders and price_per_order columns. The template header shows every column."],
      };
    }
  } else {
    columnAt = Object.fromEntries(IMPORT_COLUMNS.map((col, i) => [col, i])) as Partial<Record<ImportColumn, number>>;
  }

  const rows: ImportRow[] = [];
  const dataLines = lines.slice(startIndex);
  const cap = Math.min(dataLines.length, maxRows);
  for (let i = 0; i < cap; i++) {
    const lineNo = i + startIndex + 1;
    const cells = splitCsvLine(dataLines[i]);
    const cell = (col: ImportColumn): string | undefined => {
      const at = columnAt[col];
      return at === undefined ? undefined : cells[at];
    };
    const raw: RawBenchInput = {
      adSpend: parseNumberCell(cell("ad_spend")),
      revenue: parseNumberCell(cell("attributed_revenue")),
      orders: parseNumberCell(cell("orders")),
      price: parseNumberCell(cell("price_per_order")),
      goods: parseNumberCell(cell("goods_cost")),
      delivery: parseNumberCell(cell("delivery_cost")),
      discount: parseNumberCell(cell("discount")),
      paymentPct: parseNumberCell(cell("payment_pct")),
      flatFee: parseNumberCell(cell("flat_fee")),
      refundRate: parseNumberCell(cell("refund_rate")),
      targetRoas: parseNumberCell(cell("target_roas")) ?? DEFAULT_INPUT.targetRoas,
    };
    const problem = validate(raw);
    if (problem) {
      errors.push(`Row ${lineNo}: ${problem.message}`);
      continue;
    }
    const name = (cell("name") ?? "").trim() || `Scenario ${rows.length + 1}`;
    rows.push({ name, input: completeInput(raw) });
  }
  if (dataLines.length > maxRows) {
    errors.push(`Only the first ${maxRows} rows were read.`);
  }
  if (errors.length > 0 && rows.length === 0) return { rows: [], errors };
  return { rows, errors };
}

export type ImportResultRow = { name: string; input: BenchInput; result: BenchResult };

export function runImportRows(rows: ImportRow[]): ImportResultRow[] {
  return rows.map((row) => ({ name: row.name, input: row.input, result: computeBench(row.input) }));
}

function csvCell(value: string | number | null): string {
  if (value === null) return "";
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function importResultCsv(rows: ImportResultRow[], currency: string): string {
  void currency;
  const header = [
    "name",
    "ad_spend",
    "attributed_revenue",
    "orders",
    "price_per_order",
    "goods_cost",
    "delivery_cost",
    "discount",
    "payment_pct",
    "flat_fee",
    "refund_rate",
    "target_roas",
    "breakeven_roas",
    "max_cpa",
    "profit_per_order_at_target",
    "actual_roas",
    "window_profit",
  ];
  const lines = [header.join(",")];
  for (const row of rows) {
    const b = row.input;
    const r = row.result;
    lines.push(
      [
        csvCell(row.name),
        b.adSpend,
        b.revenue,
        b.orders,
        b.price,
        b.goods,
        b.delivery,
        b.discount,
        b.paymentPct,
        b.flatFee,
        b.refundRate,
        b.targetRoas,
        r.breakevenRoas === null ? "" : r.breakevenRoas.toFixed(2),
        r.maxCpa.toFixed(2),
        r.profitPerOrder === null ? "" : r.profitPerOrder.toFixed(2),
        r.actualRoas.toFixed(2),
        r.profit.toFixed(2),
      ].join(","),
    );
  }
  return lines.join("\n") + "\n";
}

/* ------------------------------------------------------------------ */
/* Multi-product report (Pro Max)                                     */
/* ------------------------------------------------------------------ */

export type ProductReport = {
  rows: ImportResultRow[];
  totals: { products: number; adSpend: number; netRevenue: number; profit: number; roas: number; breakevenRoas: number | null };
};

export function buildProductReport(rows: ImportResultRow[]): ProductReport {
  let adSpend = 0;
  let netRevenue = 0;
  let profit = 0;
  let contribution = 0;
  for (const row of rows) {
    const keepRate = 1 - row.input.refundRate / 100;
    const keptRevenue = row.input.revenue * keepRate;
    const ordersKept = row.input.orders * keepRate;
    adSpend += row.input.adSpend;
    netRevenue += keptRevenue;
    profit += row.result.profit;
    contribution += (row.result.netPrice - row.result.costPerOrder) * ordersKept;
  }
  return {
    rows,
    totals: {
      products: rows.length,
      adSpend: round2(adSpend),
      netRevenue: round2(netRevenue),
      profit: round2(profit),
      roas: adSpend > 0 ? netRevenue / adSpend : 0,
      breakevenRoas: contribution > 0 ? netRevenue / contribution : null,
    },
  };
}

export function productReportCsv(report: ProductReport): string {
  const header = ["product", "ad_spend", "net_revenue", "orders", "breakeven_roas", "actual_roas", "window_profit"];
  const lines = [header.join(",")];
  for (const row of report.rows) {
    const keepRate = 1 - row.input.refundRate / 100;
    lines.push(
      [
        csvCell(row.name),
        row.input.adSpend,
        round2(row.input.revenue * keepRate),
        round2(row.input.orders * keepRate),
        row.result.breakevenRoas === null ? "" : row.result.breakevenRoas.toFixed(2),
        row.result.actualRoas.toFixed(2),
        row.result.profit.toFixed(2),
      ].join(","),
    );
  }
  lines.push(
    [
      csvCell("Total"),
      report.totals.adSpend,
      report.totals.netRevenue,
      "",
      report.totals.breakevenRoas === null ? "" : report.totals.breakevenRoas.toFixed(2),
      report.totals.roas.toFixed(2),
      report.totals.profit.toFixed(2),
    ].join(","),
  );
  return lines.join("\n") + "\n";
}

/* ------------------------------------------------------------------ */
/* Sensitivity report (Pro / Pro Max, counted per month)              */
/* ------------------------------------------------------------------ */

export type SensitivityReport = {
  roasLevels: number[];
  rows: Array<{ priceChangePct: number; price: number; cells: Array<number | null> }>;
};

/** Profit per order across price changes (-20%…+20%) and three target ROAS levels. */
export function buildSensitivityReport(input: BenchInput): SensitivityReport {
  const priceFactors = [-0.2, -0.1, 0, 0.1, 0.2];
  const roasLevels = [round2(input.targetRoas * 0.75), round2(input.targetRoas), round2(input.targetRoas * 1.25)].map((v) =>
    v > 0 ? v : 1,
  );
  const rows = priceFactors
    .map((factor) => {
      const price = round2(input.price * (1 + factor));
      if (price <= 0) return null;
      const cells = roasLevels.map((targetRoas) => {
        const bench = computeBench(completeInput({ ...input, price, targetRoas }));
        return bench.profitPerOrder === null ? null : round2(bench.profitPerOrder);
      });
      return { priceChangePct: Math.round(factor * 100), price, cells };
    })
    .filter((row): row is { priceChangePct: number; price: number; cells: Array<number | null> } => row !== null);
  return { roasLevels, rows };
}

export function sensitivityReportCsv(report: SensitivityReport): string {
  const header = ["price_change_pct", "price", ...report.roasLevels.map((r) => `profit_per_order_at_roas_${r}`)];
  const lines = [header.join(",")];
  for (const row of report.rows) {
    lines.push(
      [row.priceChangePct, row.price, ...row.cells.map((c) => (c === null ? "" : c.toFixed(2)))].join(","),
    );
  }
  return lines.join("\n") + "\n";
}
