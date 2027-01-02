"use client";

import styles from "./PriceScenarios.module.css";
import { useId, useMemo, useState } from "react";
import { Field } from "@/components/Layout";
import {
  DEFAULT_INPUT,
  SAMPLE_INPUT,
  CURRENCIES,
  computeBench,
  validate,
  scenarioCsv,
  sensitivity,
  money,
  formatRatio,
  completeInput,
  type BenchInput,
  type BenchResult,
  type FieldId,
  type RawBenchInput,
} from "@/lib/roas-profit-bench";
import { track } from "@/lib/shipsite-events";
import PaidFeatures from "./PaidFeatures";

const PRIMARY: FieldId[] = ["ad-spend", "attributed-revenue", "orders", "price-per-order", "goods-cost"];
const SECONDARY: FieldId[] = ["delivery-cost", "discount", "payment-pct", "flat-fee", "refund-rate", "target-roas"];

const LABELS: Record<FieldId, string> = {
  "ad-spend": "Ad spend",
  "attributed-revenue": "Attributed revenue",
  orders: "Orders",
  "price-per-order": "Price per order",
  "goods-cost": "Goods cost per order",
  "delivery-cost": "Delivery cost per order",
  discount: "Discount",
  "payment-pct": "Payment provider %",
  "flat-fee": "Flat fee per order",
  "refund-rate": "Refund rate",
  "target-roas": "Target ROAS",
  currency: "Currency",
  preset: "Preset",
};

const HINTS: Partial<Record<FieldId, string>> = {
  "ad-spend": "Spend in the window, in {currency}.",
  "attributed-revenue": "Revenue that spend produced, in {currency}.",
  orders: "How many orders that revenue produced.",
  "price-per-order": "Average order price, in {currency}.",
  "goods-cost": "What the goods cost you, in {currency}.",
  "delivery-cost": "What you pay to ship, in {currency}.",
  discount: "Average discount off the price, in {currency}.",
  "payment-pct": "Provider cut of net sales, as a percent.",
  "flat-fee": "Provider flat fee per order, in {currency}.",
  "refund-rate": "Share of orders refunded, as a percent.",
  "target-roas": "The ROAS this campaign is meant to hit.",
};

const PERCENT_FIELDS: FieldId[] = ["payment-pct", "refund-rate"];

/** Engine key (camelCase) for each field id (kebab, the spec's input ids). */
const INPUT_KEY: Record<FieldId, keyof BenchInput> = {
  "ad-spend": "adSpend",
  "attributed-revenue": "revenue",
  orders: "orders",
  "price-per-order": "price",
  "goods-cost": "goods",
  "delivery-cost": "delivery",
  discount: "discount",
  "payment-pct": "paymentPct",
  "flat-fee": "flatFee",
  "refund-rate": "refundRate",
  "target-roas": "targetRoas",
  currency: "adSpend",
  preset: "adSpend",
};

const SAMPLE_VALUES: Record<FieldId, string> = (() => {
  const out = {} as Record<FieldId, string>;
  for (const [key, value] of Object.entries(SAMPLE_INPUT)) {
    const id = Object.entries(INPUT_KEY).find(([, k]) => k === key)?.[0] as FieldId | undefined;
    if (id != null) out[id] = String(value);
  }
  return out;
})();

/**
 * Blank is not zero. An untouched field carries no value, so a visitor who
 * leaves Orders empty is asked for orders rather than told their empty cost
 * fields are invalid; a field they type into is read exactly as typed.
 */
function buildInput(values: Record<string, string>): RawBenchInput {
  const input: RawBenchInput = {
    adSpend: undefined,
    revenue: undefined,
    orders: undefined,
    price: undefined,
    goods: undefined,
    delivery: undefined,
    discount: undefined,
    paymentPct: undefined,
    flatFee: undefined,
    refundRate: undefined,
    targetRoas: undefined,
  };
  for (const id of Object.keys(INPUT_KEY) as FieldId[]) {
    const raw = values[id];
    if (raw == null || raw.trim() === "") continue;
    const n = Number(raw);
    if (Number.isFinite(n)) input[INPUT_KEY[id]] = n;
  }
  return input;
}

type FieldProps = {
  id: FieldId;
  /** Stable per-instance prefix (React useId) so two tools on one page never share a DOM id. */
  uid: string;
  value: string;
  currency: string;
  error: string | null;
  hint: string;
  onChange: (v: string) => void;
};

function NumberField({ id, uid, value, currency, error, hint, onChange }: FieldProps) {
  const label = LABELS[id];
  const pctField = PERCENT_FIELDS.includes(id);
  const unit = pctField ? "%" : currency;
  const help = (HINTS[id] ?? "").replace("{currency}", currency);
  const inputId = `${uid}-${id}`;
  const hintId = `${uid}-hint-${id}`;
  const errorId = `${uid}-error-${id}`;
  return (
    <Field label={label} htmlFor={inputId}>
      {help ? <span className="bench__hint" id={hintId}>{help}</span> : null}
      <span className="bench__unit-wrap">
        <input
          id={inputId}
          type="number"
          inputMode="decimal"
          step="any"
          className="bench__input"
          data-tool-input={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={help ? hintId : undefined}
          aria-errormessage={error ? errorId : undefined}
        />
        <span className="bench__unit" aria-hidden="true">{unit}</span>
      </span>
      {error ? <p className="bench__field-error" role="alert" id={errorId}>{error}</p> : null}
    </Field>
  );
}

function blankValues(): Record<FieldId, string> {
  const out = {} as Record<FieldId, string>;
  for (const id of Object.keys(LABELS) as FieldId[]) out[id] = "";
  return out;
}

export default function RoasProfitBench({
  strings,
  initialValues,
  variant,
}: {
  strings?: Record<string, string>;
  /** Preloaded values for a labelled worked example below the main tool. */
  initialValues?: Record<FieldId, string>;
  variant?: string;
}) {
  void strings;
  const [values, setValues] = useState<Record<FieldId, string>>(() => ({
    ...blankValues(),
    ...(initialValues ?? {}),
  }));
  const [showMore, setShowMore] = useState(true);
  const [currency, setCurrency] = useState("USD");
  // React useId: every DOM id, label link and hint/error relation is prefixed
  // per instance, so the main tool and the worked example never share an id.
  const uid = useId();
  // Errors stay quiet until the visitor interacts: an empty main tool opens
  // with the empty note, not a screen of red; one interaction shows the hint.
  const [touched, setTouched] = useState(false);

  const symbol = useMemo(() => CURRENCIES.find((c) => c.value === currency)?.symbol ?? "$", [currency]);

  const input = useMemo(() => buildInput(values), [values]);
  const err = validate(input);
  const errShown = touched ? err : null;
  const ready = err === null;
  // A validated input has every field present, so the bench sees real numbers.
  const benchInput = useMemo<BenchInput | null>(
    () => (ready ? completeInput(input) : null),
    [input, ready],
  );
  const bench = useMemo<BenchResult | null>(() => (benchInput ? computeBench(benchInput) : null), [benchInput]);
  const state = errShown ? "error" : bench ? "success" : "idle";
  const currencyId = `${uid}-currency`;

  const setField = (id: FieldId, raw: string) => {
    setTouched(true);
    setValues((prev) => ({ ...prev, [id]: raw }));
  };

  const run = () => {
    if (!ready) return;
    track("task_start", { capability: "roas-profit-bench", operation: "formula" });
    track("task_complete", { capability: "roas-profit-bench", operation: "formula" });
  };

  const loadSample = () => {
    setTouched(true);
    setValues({ ...blankValues(), ...SAMPLE_VALUES });
    track("task_start", { capability: "roas-profit-bench", operation: "sample" });
  };

  const isMain = variant !== "worked-example";

  const applySaved = (saved: BenchInput) => {
    const next = blankValues();
    for (const id of Object.keys(INPUT_KEY) as FieldId[]) {
      const v = saved[INPUT_KEY[id]];
      next[id] = typeof v === "number" && Number.isFinite(v) ? String(v) : "";
    }
    setTouched(true);
    setValues(next);
    if (typeof document !== "undefined") {
      document.querySelector("[data-bench-root]")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const downloadCsv = () => {
    if (!bench) return;
    const csv = benchInput ? scenarioCsv(benchInput, currency) : "";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "roas-scenario.csv";
    a.click();
    URL.revokeObjectURL(url);
    track("task_complete", { capability: "roas-profit-bench", operation: "formula", format: "csv" });
  };

  return (
    <section
      className="bench"
      data-variant={variant}
      data-bench-root={isMain ? "" : undefined}
      data-capability="roas-profit-bench"
      data-operation="formula"
      data-mode="break-even-roas"
      data-state={state}
      aria-busy="false"
    >
      <div className="bench__fields">
        <Field label="Currency" htmlFor={currencyId}>
          <span className="bench__unit-wrap">
            <select
              id={currencyId}
              className="bench__select"
              data-tool-input="currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {CURRENCIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </span>
        </Field>

        {PRIMARY.map((id) => (
          <NumberField
            key={id}
            id={id}
            uid={uid}
            value={values[id] ?? ""}
            currency={symbol}
            error={errShown && errShown.field === id ? errShown.message : null}
            hint={HINTS[id] ?? ""}
            onChange={(v) => setField(id, v)}
          />
        ))}

        <div className="bench__more">
          <button
            type="button"
            className="bench__more-toggle"
            aria-expanded={showMore}
            onClick={() => setShowMore((s) => !s)}
          >
            {showMore ? "Fewer options" : "More options"}
          </button>
          {showMore &&
            SECONDARY.map((id) => (
              <NumberField
                key={id}
                id={id}
                uid={uid}
                value={values[id] ?? ""}
                currency={symbol}
                error={errShown && errShown.field === id ? errShown.message : null}
                hint={HINTS[id] ?? ""}
                onChange={(v) => setField(id, v)}
              />
            ))}
        </div>
      </div>

      <div className="bench__actions capability-actions">
        <button
          type="button"
          className="bench__primary primary"
          data-primary-action
          data-jtbd-action="calculate"
          onClick={run}
        >
          {bench ? "Calculate again" : "Calculate"}
        </button>
        {!bench && (
          <button type="button" className="bench__secondary" data-tool-sample onClick={loadSample}>
            Try a sample
          </button>
        )}
        {errShown ? (
          <p className="bench__error" role="alert" data-tool-error>{errShown.message}</p>
        ) : (
          <p className="bench__empty-note">
            {values["ad-spend"].trim() && values["attributed-revenue"].trim()
              ? "Enter your orders and cost per order, then calculate."
              : "Enter your ad spend and attributed revenue to calculate."}
          </p>
        )}
      </div>

      {bench && benchInput && (
        <div className="bench__result" data-tool-output data-tool-result aria-live="polite">
          <div className={`bench__readout ${styles.metrics}`}>
            {([
              ["Break-even ROAS", bench.breakevenRoas === null ? "N/A" : formatRatio(bench.breakevenRoas), "breakevenRoas"],
              ["Max CPA", bench.maxCpa < 0 ? "N/A" : money(bench.maxCpa, currency), "maxCpa"],
              [
                "Profit per order at target",
                bench.profitPerOrder === null ? "—" : money(bench.profitPerOrder, currency),
                "profitPerOrder",
              ],
              ["Actual ROAS", formatRatio(bench.actualRoas), "actualRoas"],
            ] as Array<[string, string, string]>).map(([label, value, metric]) => (
              <output key={metric} className="bench__cell" data-metric={metric} data-value={value}>
                <span className="bench__cell-label">{label}</span>
                <span className="bench__cell-value">{value}</span>
              </output>
            ))}
          </div>
          <p className="bench__note">
            Net margin {(bench.marginPct).toFixed(1)}% · Profit for the window {money(bench.profit, currency)} ·
            Net price per order {money(bench.netPrice, currency)} · Cost per order {money(bench.costPerOrder, currency)}
          </p>
          <BreakEvenFloor bench={bench} />
          <Waterfall bench={bench} input={benchInput} currency={currency} />
          <SensitivityTable input={benchInput} bench={bench} currency={currency} />
          <button type="button" className="bench__secondary" data-download="csv" onClick={downloadCsv}>
            Download scenario (CSV)
          </button>
        </div>
      )}
      {isMain && (
        <PaidFeatures input={benchInput} currency={currency} onLoad={applySaved} />
      )}
    </section>
  );
}

function BreakEvenFloor({ bench }: { bench: BenchResult }) {
  if (bench.breakevenRoas === null) {
    return (
      <p role="status" className="bench__note">
        {bench.maxCpa < 0
          ? "Costs exceed the net price even before advertising. There is no affordable acquisition cost."
          : "Costs equal the net price. Any positive acquisition cost creates a loss."}
        {" "}No positive ad spend can break even at this price. Unavailable values are blank in the CSV.
      </p>
    );
  }
  const cap = Math.max(bench.breakevenRoas, bench.actualRoas, 1) * 1.6;
  const x = (v: number) => 40 + (Math.max(0, v) / cap) * 520;
  const hit = bench.actualRoas >= bench.breakevenRoas;
  const be = x(bench.breakevenRoas);
  const ac = x(bench.actualRoas);
  return (
    <figure className="bench__figure">
      <svg
        viewBox="0 0 600 120"
        role="img"
        aria-label={`Break-even floor ${formatRatio(bench.breakevenRoas)}, actual ROAS ${formatRatio(bench.actualRoas)}`}
      >
        <line x1="40" y1="80" x2="560" y2="80" stroke="#c9cede" strokeWidth="1" />
        <line x1="40" y1="28" x2="40" y2="90" stroke="#c9cede" strokeWidth="1" />
        <line x1={be} y1="28" x2={be} y2="90" stroke="#b45309" strokeWidth="3" />
        <circle cx={ac} cy="80" r="6" fill={hit ? "#0b7a55" : "#b45309"} />
        <text x="40" y="106" fontSize="12" fill="#4b5563">1x</text>
        <text x={be} y="22" fontSize="12" fill="#78350f" textAnchor="middle">break-even</text>
        <text x={ac} y="70" fontSize="12" fill="#111827" textAnchor="middle">actual</text>
      </svg>
      <figcaption>
        The amber floor is the ROAS where an order stops losing money. The dot is this scenario: above the floor, green.
      </figcaption>
    </figure>
  );
}

function Waterfall({input,currency,bench}: {input: BenchInput; currency:string; bench:BenchResult}) {
  const {netPrice,targetAdCost,paymentFeePerOrder,profitPerOrder}=bench;
  if (profitPerOrder === null) return null;
  const rows: Array<[string, number]> = [
    ["Net price", netPrice],
    ["Goods", -input.goods],
    ["Delivery", -input.delivery],
    ["Flat fee", -input.flatFee],
    ["Payment fee", -paymentFeePerOrder],
    ["Target ad cost", -targetAdCost],
    ["Profit per order at target", profitPerOrder],
  ];
  const peak = Math.max(netPrice, bench.costPerOrder + targetAdCost, 1);
  return (
    <figure className="bench__figure">
      <ul className={`bench__waterfall ${styles.costs}`}>
        {rows.map(([label, value]) => (
          <li key={label} className="bench__waterfall-row">
            <span className="bench__waterfall-label">{label}</span>
            <span className="bench__waterfall-track">
              <span
                className={`bench__waterfall-bar ${value < 0 ? "is-cost" : "is-gain"}`}
                style={{ width: `${Math.max(2, (Math.abs(value) / peak) * 100)}%` }}
              />
            </span>
            <span className="bench__waterfall-value">{value < 0 ? "−" : ""}{Math.abs(value).toFixed(2)}</span>
          </li>
        ))}
      </ul>
      <figcaption>How the price covers order costs and ad spend at the target ROAS.</figcaption>
    </figure>
  );
}

function SensitivityTable({ input, bench, currency }: { input: BenchInput; bench: BenchResult; currency: string }) {
  void bench;
  const rows = sensitivity(input);
  if (!rows.length) return null;
  return (
    <figure className={`bench__figure ${styles.prices}`}>
      <table className="bench__table">
        <caption>Price scenarios with the same order count and ad spend</caption>
        <thead>
          <tr>
            <th scope="col">Price</th>
            <th scope="col">Break-even<br />ROAS</th>
            <th scope="col">Scenario<br />ROAS</th>
            <th scope="col">Window<br />profit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.price}>
              <td>{money(r.price, currency)}</td>
              <td>{r.breakevenRoas === null ? "—" : formatRatio(r.breakevenRoas)}</td>
              <td>{formatRatio(r.roas)}</td>
              <td>{money(r.profit, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <figcaption>Each row uses price times orders as revenue before refunds. A dash means the order covers no advertising cost at that price.</figcaption>
    </figure>
  );
}
