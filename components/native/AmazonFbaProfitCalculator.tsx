"use client";

import { useMemo, useState } from "react";

import { Field } from "@/components/Layout";
import { CURRENCIES } from "@/lib/roas-profit-bench";
import { track } from "@/lib/shipsite-events";

// /amazon-fba-profit-calculator/ — the site's own per-order engine given the
// page's FBA inputs: Amazon fees take the place of payment fees and delivery,
// so the same net profit, margin, ROI and ROAS come out per unit sold.

type FbaFieldId =
  | "selling-price"
  | "product-cost"
  | "shipping-inbound"
  | "referral-fee-pct"
  | "fulfillment-fee"
  | "storage-fee"
  | "ad-spend-per-unit";

const LABELS: Record<FbaFieldId, string> = {
  "selling-price": "Selling price",
  "product-cost": "Product cost",
  "shipping-inbound": "Shipping to Amazon",
  "referral-fee-pct": "Referral fee %",
  "fulfillment-fee": "FBA fulfillment fee",
  "storage-fee": "Storage & other fees",
  "ad-spend-per-unit": "Ad spend per unit",
};

const HINTS: Record<FbaFieldId, string> = {
  "selling-price": "What the buyer pays, before tax.",
  "product-cost": "What one unit costs you to buy or make.",
  "shipping-inbound": "Freight and inbound cost per unit.",
  "referral-fee-pct": "Amazon's cut of the sale, as a percent.",
  "fulfillment-fee": "Amazon's pick, pack and ship fee per unit.",
  "storage-fee": "Monthly storage and other per-unit fees.",
  "ad-spend-per-unit": "Optional: ads divided by units sold.",
};

const FIELDS: FbaFieldId[] = [
  "selling-price",
  "product-cost",
  "shipping-inbound",
  "referral-fee-pct",
  "fulfillment-fee",
  "storage-fee",
  "ad-spend-per-unit",
];

const PERCENT_FIELDS: FbaFieldId[] = ["referral-fee-pct"];

/** The copy's worked example: profit 12.00, margin 30%, ROI 42.86%, ROAS 10x. */
const SAMPLE: Record<FbaFieldId, string> = {
  "selling-price": "40",
  "product-cost": "10",
  "shipping-inbound": "2",
  "referral-fee-pct": "15",
  "fulfillment-fee": "5.50",
  "storage-fee": "0.50",
  "ad-spend-per-unit": "4",
};

const LABEL_KEY: Record<FbaFieldId, string> = {
  "selling-price": "Selling price",
  "product-cost": "Product cost",
  "shipping-inbound": "Shipping to Amazon",
  "referral-fee-pct": "Referral fee %",
  "fulfillment-fee": "FBA fulfillment fee",
  "storage-fee": "Storage & other fees",
  "ad-spend-per-unit": "Ad spend per unit",
};

type Values = Record<FbaFieldId, string>;

function blankValues(): Values {
  return {
    "selling-price": "",
    "product-cost": "",
    "shipping-inbound": "",
    "referral-fee-pct": "",
    "fulfillment-fee": "",
    "storage-fee": "",
    "ad-spend-per-unit": "",
  };
}

function parseField(values: Values, id: FbaFieldId): number | null {
  const raw = values[id];
  if (raw == null || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

type Result = {
  profit: number;
  marginPct: number;
  roiPct: number | null;
  roas: number | null;
  referralFee: number;
  totalCost: number;
};

function compute(values: Values, adSpendGiven: boolean): Result | null {
  const price = parseField(values, "selling-price");
  if (price == null || price <= 0) return null;
  const productCost = parseField(values, "product-cost") ?? 0;
  const shipping = parseField(values, "shipping-inbound") ?? 0;
  const referralPct = parseField(values, "referral-fee-pct") ?? 0;
  const fulfillment = parseField(values, "fulfillment-fee") ?? 0;
  const storage = parseField(values, "storage-fee") ?? 0;
  const adSpend = parseField(values, "ad-spend-per-unit") ?? 0;
  const referralFee = (price * referralPct) / 100;
  const totalCost =
    productCost + shipping + fulfillment + storage + referralFee + adSpend;
  const profit = price - totalCost;
  const roiPct = totalCost > 0 ? (profit / totalCost) * 100 : null;
  return {
    profit,
    marginPct: (profit / price) * 100,
    roiPct,
    roas: adSpendGiven && adSpend > 0 ? price / adSpend : null,
    referralFee,
    totalCost,
  };
}

function money(v: number, currency: string): string {
  const symbol = CURRENCIES.find((c) => c.value === currency)?.symbol ?? "$";
  return `${symbol}${v.toFixed(2)}`;
}

export default function AmazonFbaProfitCalculator() {
  const [values, setValues] = useState<Values>(blankValues);
  const [currency, setCurrency] = useState("USD");
  const symbol = useMemo(
    () => CURRENCIES.find((c) => c.value === currency)?.symbol ?? "$",
    [currency],
  );

  const negativeField = FIELDS.find((id) => {
    const v = parseField(values, id);
    return v != null && v < 0;
  });
  const priceGiven = parseField(values, "selling-price");
  const result = useMemo(
    () => compute(values, values["ad-spend-per-unit"].trim() !== ""),
    [values],
  );
  const state = negativeField || (priceGiven != null && priceGiven <= 0)
    ? "error"
    : result
      ? "success"
      : "idle";

  const setField = (id: FbaFieldId, raw: string) =>
    setValues((prev) => ({ ...prev, [id]: raw }));

  const errorFor = (id: FbaFieldId): string | null => {
    if (negativeField === id) return `${LABEL_KEY[id]} cannot be negative`;
    if (id === "selling-price" && priceGiven != null && priceGiven <= 0)
      return "Selling price must be above zero";
    return null;
  };

  const run = () => {
    track("task_start", { capability: "fba-profit-calculator", operation: "formula" });
    if (result) track("task_complete", { capability: "fba-profit-calculator", operation: "formula" });
  };

  const loadSample = () => {
    setValues({ ...SAMPLE });
    track("task_start", { capability: "fba-profit-calculator", operation: "sample" });
  };

  return (
    <section
      id="calculator"
      className="bench"
      data-capability="fba-profit-calculator"
      data-operation="formula"
      data-state={state}
      aria-busy="false"
    >
      <div className="bench__fields">
        <Field label="Currency" htmlFor="fba-currency">
          <span className="bench__unit-wrap">
            <select
              id="fba-currency"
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

        {FIELDS.map((id) => {
          const pctField = PERCENT_FIELDS.includes(id);
          const error = errorFor(id);
          return (
            <Field key={id} label={LABELS[id]} htmlFor={`fba-${id}`}>
              <span className="bench__hint">{HINTS[id]}</span>
              <span className="bench__unit-wrap">
                <input
                  id={`fba-${id}`}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  className="bench__input"
                  data-tool-input={id}
                  value={values[id]}
                  onChange={(e) => setField(id, e.target.value)}
                  aria-invalid={error ? "true" : undefined}
                />
                <span className="bench__unit" aria-hidden="true">
                  {pctField ? "%" : symbol}
                </span>
              </span>
              {error ? (
                <p className="bench__field-error" role="alert">{error}</p>
              ) : null}
            </Field>
          );
        })}
      </div>

      <div className="bench__actions capability-actions">
        <button
          type="button"
          className="bench__primary primary"
          data-primary-action
          data-jtbd-action="calculate"
          onClick={run}
        >
          Calculate profit
        </button>
        {!result && (
          <button type="button" className="bench__secondary" data-tool-sample onClick={loadSample}>
            Try a sample
          </button>
        )}
        {state === "error" ? (
          <p className="bench__error" role="alert" data-tool-error>
            {negativeField
              ? `${LABEL_KEY[negativeField]} cannot be negative`
              : "Selling price must be above zero"}
          </p>
        ) : (
          <p className="bench__empty-note">
            Enter the price and your per-unit costs to see profit, margin, ROI and ROAS.
          </p>
        )}
      </div>

      {result && (
        <div className="bench__result" data-tool-output data-tool-result aria-live="polite">
          <div className="bench__readout">
            {([
              ["Net profit per unit", money(result.profit, currency), "netProfit"],
              [
                "Net margin",
                `${result.marginPct.toFixed(1)}%`,
                "netMargin",
              ],
              [
                "ROI",
                result.roiPct === null ? "—" : `${result.roiPct.toFixed(2)}%`,
                "roi",
              ],
              ["ROAS", result.roas === null ? "—" : `${result.roas.toFixed(2)}x`, "roas"],
            ] as Array<[string, string, string]>).map(([label, value, metric]) => (
              <output key={metric} className="bench__cell" data-metric={metric} data-value={value}>
                <span className="bench__cell-label">{label}</span>
                <span className="bench__cell-value">{value}</span>
              </output>
            ))}
          </div>
          <p className="bench__note">
            Referral fee {money(result.referralFee, currency)} · Total per-unit cost{" "}
            {money(result.totalCost, currency)}
          </p>
        </div>
      )}
    </section>
  );
}
