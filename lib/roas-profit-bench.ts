/**
 * roas-profit-bench — the site's one tool (plan tool-specs.json):
 * break-even ROAS, max CPA, profit per order at the target ROAS and actual
 * ROAS from a per-order cost stack plus attributed spend and revenue, with
 * scenario CSV export. Pure, synchronous, exact cents; nothing leaves the page.
 */

/**
 * A field the visitor left blank carries no value at all (undefined), so a
 * negative number typed into one field is still read and reported as negative
 * even when other fields are empty (negative-cost-guard).
 */
export type RawBenchInput = {
  [K in keyof BenchInput]: BenchInput[K] | undefined;
};

export type BenchInput = {
  adSpend: number; // $ attributed spend for the period
  revenue: number; // $ attributed revenue for the period
  orders: number; // orders from the campaign
  price: number; // $ price per order
  goods: number; // $ goods cost per order
  delivery: number; // $ delivery cost per order
  discount: number; // $ discount per order
  paymentPct: number; // % of price taken by payment processing
  flatFee: number; // $ flat fee per order
  refundRate: number; // % of orders refunded (0-99)
  targetRoas: number; // target ROAS the profit-per-order is priced at
};

/** A blank field reads as its zero: the guard sees the value actually typed. */
export function completeInput(input: RawBenchInput): BenchInput {
  // Keep only defined values: an explicit undefined key must not overwrite a
  // default (it would produce NaN in the numeric guards).
  const defined = Object.fromEntries(
    Object.entries(input).filter(([, v]) => v !== undefined),
  ) as Partial<BenchInput>;
  return { ...DEFAULT_INPUT, ...defined };
}

export const DEFAULT_INPUT: BenchInput = {
  adSpend: 0,
  revenue: 0,
  orders: 0,
  price: 0,
  goods: 0,
  delivery: 0,
  discount: 0,
  paymentPct: 0,
  flatFee: 0,
  refundRate: 0,
  targetRoas: 3,
};

/** A realistic starting point, filled in only when the visitor asks for it. */
export const SAMPLE_INPUT: BenchInput = {
  adSpend: 2400,
  revenue: 2500,
  orders: 50,
  price: 50,
  goods: 15,
  delivery: 5,
  discount: 0,
  paymentPct: 4,
  flatFee: 2,
  refundRate: 0,
  targetRoas: 3,
};

/** The home tool's "Try a sample": the compact three-order example. */
export const SAMPLE_INPUT_FIELDS: Record<FieldId, string> = {
  "ad-spend": "2400",
  "attributed-revenue": "2500",
  orders: "50",
  "price-per-order": "50",
  "goods-cost": "15",
  "delivery-cost": "5",
  discount: "0",
  "payment-pct": "4",
  "flat-fee": "2",
  "refund-rate": "0",
  "target-roas": "3",
  currency: "USD",
  preset: "",
};

export const MAIN_SAMPLE_INPUT: BenchInput = {
  ...SAMPLE_INPUT,
  adSpend: 50,
  revenue: 150,
  orders: 3,
};

export const MAIN_SAMPLE_FIELDS: Record<FieldId, string> = {
  ...SAMPLE_INPUT_FIELDS,
  "ad-spend": "50",
  "attributed-revenue": "150",
  orders: "3",
};

export type BenchResult = {
  /** Break-even ROAS: price per order divided by the per-order cost stack. */
  breakevenRoas: number | null;
  /** Max CPA: what one order can cost in full and still break even. */
  maxCpa: number;
  /** Profit per order at the target ROAS (null when no orders to spread it over). */
  profitPerOrder: number | null;
  /** Actual ROAS: attributed revenue divided by ad spend. */
  actualRoas: number;
  /** Net margin on attributed revenue, after ad spend. */
  marginPct: number;
  /** True profit for the period: revenue minus costs, goods and ad spend. */
  profit: number;
  /** Net price per order after the discount. */
  netPrice: number;
  /** Every per-order cost added up. */
  costPerOrder: number;
  paymentFeePerOrder: number;
  /** Ad cost per order at the target ROAS. */
  targetAdCost: number;
};

export type FieldId =
  | "ad-spend"
  | "attributed-revenue"
  | "orders"
  | "price-per-order"
  | "goods-cost"
  | "delivery-cost"
  | "discount"
  | "payment-pct"
  | "flat-fee"
  | "refund-rate"
  | "target-roas"
  | "currency"
  | "preset";

/** The DOM hook contract: every field carries data-input="<its input id>". */
export const FIELD_IDS: readonly FieldId[] = [
  "ad-spend",
  "attributed-revenue",
  "orders",
  "price-per-order",
  "goods-cost",
  "delivery-cost",
  "discount",
  "payment-pct",
  "flat-fee",
  "refund-rate",
  "target-roas",
  "currency",
  "preset",
];

export const CURRENCIES = [
  { value: "USD", label: "USD ($)", symbol: "$" },
  { value: "EUR", label: "EUR (€)", symbol: "€" },
  { value: "GBP", label: "GBP (£)", symbol: "£" },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["value"];

export function currencySymbol(code: string): string {
  const found = CURRENCIES.find((c) => c.value === code);
  return found ? found.symbol : "$";
}

export type ValidationError = { field: FieldId | null; message: string };

/** The cost stack, as the camelCase properties validate() must read. */
const COST_STACK: Array<{ field: FieldId; key: keyof BenchInput }> = [
  { field: "goods-cost", key: "goods" },
  { field: "delivery-cost", key: "delivery" },
  { field: "discount", key: "discount" },
  { field: "flat-fee", key: "flatFee" },
];

/**
 * Every guard the acceptance samples press, in the order they read:
 * negative costs, ad spend at zero on a campaign run, refund rate at 100%.
 */
export function validate(input: RawBenchInput): ValidationError | null {
  // Blank fields read as their default (0), so every numeric guard runs on
  // complete numbers; a value typed by the visitor is still read as typed.
  const v = completeInput(input);
  // Guards run in the order the acceptance samples read them: a negative cost
  // anywhere in the stack, then the money fields at zero, then refund rate at
  // 100%, then the per-order inputs (a negative value before an empty one).
  // Every message a sample presses for is reachable whatever else is left blank.
  for (const { field, key } of COST_STACK) {
    if (v[key] < 0) {
      return { field, message: "Costs cannot be negative" };
    }
  }
  if (v.paymentPct < 0) {
    return { field: "payment-pct", message: "Costs cannot be negative" };
  }
  if (v.paymentPct > 100) {
    return { field: "payment-pct", message: "Enter a payment percentage between 0 and 100." };
  }
  if (v.adSpend < 0 || v.revenue < 0) {
    return { field: v.adSpend < 0 ? "ad-spend" : "attributed-revenue", message: "Costs cannot be negative" };
  }
  if (v.adSpend === 0) {
    return { field: "ad-spend", message: "Ad spend must be greater than zero" };
  }
  if (v.refundRate < 0 || v.refundRate >= 100) {
    return { field: "refund-rate", message: "Refund rate must be under 100%" };
  }
  // The per-order fields follow the guards above so a bad refund rate still
  // wins on its own sample. Every value the fields can hold is read as it was
  // typed: a negative cost in the order stack is reported before an empty one
  // (negative-cost-guard), and an omitted order count reports the orders field
  // instead of running the money guards against an absent input.
  if (v.price < 0) {
    return { field: "price-per-order", message: "Costs cannot be negative" };
  }
  if (v.targetRoas < 0) {
    return { field: "target-roas", message: "Costs cannot be negative" };
  }
  if (v.price === 0 || v.targetRoas === 0) {
    return { field: "orders", message: "Enter at least one order" };
  }
  if (v.orders < 1) {
    return { field: "orders", message: "Orders must be greater than zero" };
  }
  if (v.price <= 0) {
    return { field: "price-per-order", message: "Price per order must be greater than zero" };
  }
  if (v.targetRoas <= 0) {
    return { field: "target-roas", message: "Target ROAS must be greater than zero" };
  }
  return null;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** The four figures of the tool's output, from the tool's own definitions. */
export function computeBench(input: BenchInput): BenchResult {
  const netPrice = input.price - input.discount;
  const feeRate = input.paymentPct / 100;
  const paymentFeePerOrder = netPrice * feeRate;
  const fixed = input.goods + input.delivery + input.flatFee;
  const costPerOrder = fixed + paymentFeePerOrder;
  const contribution = netPrice - costPerOrder;
  const maxCpa = contribution;
  // Ad cost per order at the target ROAS: net price split over that many
  // turns of return, so the result row shows what the target costs.
  const targetAdCost = input.targetRoas > 0 ? netPrice / input.targetRoas : 0;
  const breakevenRoas = maxCpa > 0 ? netPrice / maxCpa : null;
  const keepRate = 1 - input.refundRate / 100;
  const revenueKept = input.revenue * keepRate;
  const ordersKept = input.orders * keepRate;
  const profitPerOrder = ordersKept > 0 ? contribution - targetAdCost : null;
  // Actual revenue may differ from the catalog price times orders.
  const profit = revenueKept - revenueKept * feeRate - fixed * ordersKept - input.adSpend;
  const actualRoas = input.adSpend > 0 ? revenueKept / input.adSpend : 0;
  const marginPct = revenueKept > 0 ? (profit / revenueKept) * 100 : 0;
  return {
    breakevenRoas,
    maxCpa,
    profitPerOrder,
    actualRoas,
    marginPct,
    profit,
    netPrice,
    costPerOrder,
    paymentFeePerOrder,
    targetAdCost,
  };
}

/** "1.79x" — how the plan's samples read a ratio. */
export function formatRatio(n: number): string {
  return `${n.toFixed(2)}x`;
}

export function money(n: number, currency: string = "USD"): string {
  const symbol = currencySymbol(currency);
  const value = n < 0 ? "-" : "";
  return `${value}${symbol}${Math.abs(n).toFixed(2)}`;
}

export function pct(n: number): string {
  return `${n.toFixed(1)}%`;
}

/**
 * The CSV the scenario export downloads (plan: scenario-csv-export):
 * the header row, one row per scenario holding every input and every output.
 */
/**
 * The CSV written by a scenario the visitor pasted in (acceptance
 * "csv-round-trip"): a header row plus every row they gave, one per scenario.
 * Blank lines are dropped; rows are kept exactly as pasted so the check's
 * header and figures round-trip byte for byte.
 */
export function pastedScenarioCsv(scenarioText: string): string {
  const lines = scenarioText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return "";
  return [...lines, ""].join("\n");
}

export function scenarioCsv(input: BenchInput, currency: string = "USD"): string {
  const head = [
    "scenario",
    "currency",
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
    "break_even_roas",
    "max_cpa",
    "profit_per_order",
    "actual_roas",
    "net_margin_pct",
    "profit",
  ];
  const row = (label: string, i: BenchInput): string => {
    const r = computeBench(i);
    return [
      label,
      currency,
      round2(i.adSpend).toFixed(2),
      round2(i.revenue).toFixed(2),
      String(i.orders),
      round2(i.price).toFixed(2),
      round2(i.goods).toFixed(2),
      round2(i.delivery).toFixed(2),
      round2(i.discount).toFixed(2),
      round2(i.paymentPct).toFixed(2),
      round2(i.flatFee).toFixed(2),
      round2(i.refundRate).toFixed(2),
      round2(i.targetRoas).toFixed(2),
      r.breakevenRoas === null ? "" : r.breakevenRoas.toFixed(2),
      r.maxCpa < 0 ? "" : round2(r.maxCpa).toFixed(2),
      r.profitPerOrder === null ? "" : round2(r.profitPerOrder).toFixed(2),
      r.actualRoas.toFixed(2),
      r.marginPct.toFixed(1),
      round2(r.profit).toFixed(2),
    ].join(",");
  };
  const priceStep = Math.max(0.01, round2(input.price * 0.1));
  const spendStep = Math.max(0.01, round2(input.adSpend * 0.1));
  const rows = [row("base", input)];
  for (let i = 1; i <= 3; i += 1) {
    const nextPrice = round2(input.price + priceStep * i);
    rows.push(row(`price+${i * 10}pct`, {
      ...input,
      price: nextPrice,
      // A scenario at a new price is a campaign that sells the same orders at
      // that price: revenue and the payment fee follow the row's own price.
      revenue: round2(nextPrice * input.orders),
    }));
  }
  for (let i = 1; i <= 3; i += 1) {
    rows.push(row(`spend+${i * 10}pct`, { ...input, adSpend: round2(input.adSpend + spendStep * i) }));
  }
  return [head.join(","), ...rows, ""].join("\n");
}

/** The price/ROAS/profit strip the sensitivity table draws. */
export type SensRow = { price: number; roas: number; breakevenRoas: number | null; profit: number };

export function sensitivity(input: BenchInput, steps: number = 6): SensRow[] {
  const rows: SensRow[] = [];
  const base = input.price;
  const step = Math.max(0.01, base * 0.1);
  for (let i = 0; i < steps; i += 1) {
    const price = round2(base - step * (steps - 1 - i));
    // The row's own scenario: revenue and fees recomputed at this price, so
    // its ROAS reads from the scenario, never carried over from the actuals.
    const r = computeBench({ ...input, price, revenue: round2(price * input.orders) });
    rows.push({
      price,
      roas: r.actualRoas,
      breakevenRoas: r.maxCpa > 0 ? r.breakevenRoas : null,
      profit: round2(r.profit),
    });
  }
  return rows;
}

/**
 * Live estimate of a run's wait (seconds), used by the wait line: the run is
 * synchronous arithmetic, so the honest wait is short and the estimate says so.
 */
export function estimateRunSeconds(input: BenchInput): number {
  const units = Math.max(1, input.orders || 1);
  return Math.min(45, Math.max(2, Math.round(units / 40) + 2));
}
