"use client";

// Paid plan features for the ROAS calculator (pricing.md):
//   Free    — 5 saved scenarios.
//   Pro     — 500 saved scenarios, 200 imported CSV rows/month, 20 sensitivity reports/month.
//   Pro Max — 2,000 saved scenarios, 2,000 imported CSV rows/month, 100 sensitivity reports/month,
//             multi-product reports for up to 20 products.
// Everything is computed on the visitor's device; monthly counters live in
// localStorage (UTC month) and the plan tier comes from GET /api/pay/plan.

import { useEffect, useState } from "react";
import type { BenchInput } from "@/lib/roas-profit-bench";
import {
  TIER_LIMITS,
  planTier,
  readUsage,
  addUsage,
  readSavedScenarios,
  writeSavedScenarios,
  parseImportCsv,
  runImportRows,
  importResultCsv,
  IMPORT_TEMPLATE,
  buildProductReport,
  productReportCsv,
  buildSensitivityReport,
  sensitivityReportCsv,
  type PlanTier,
  type SavedScenario,
  type ImportResultRow,
  type SensitivityReport,
  type ProductReport,
} from "@/lib/roas-entitlements";
import css from "./PaidFeatures.module.css";

type Notice = { kind: "limit" | "info"; text: string; plan?: string } | null;

function downloadText(filename: string, text: string, mime = "text/csv;charset=utf-8"): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function PaidFeatures({
  input,
  currency,
  onLoad,
}: {
  input: BenchInput | null;
  currency: string;
  onLoad: (input: BenchInput) => void;
}) {
  const [tier, setTier] = useState<PlanTier>("free");
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<SavedScenario[]>([]);
  const [scenarioName, setScenarioName] = useState("");
  const [savedNotice, setSavedNotice] = useState<Notice>(null);

  const [importText, setImportText] = useState("");
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importRows, setImportRows] = useState<ImportResultRow[]>([]);
  const [importNotice, setImportNotice] = useState<Notice>(null);

  const [usage, setUsage] = useState({ month: "", csvRows: 0, sensitivityReports: 0 });
  const [sensitivity, setSensitivity] = useState<SensitivityReport | null>(null);
  const [sensitivityNotice, setSensitivityNotice] = useState<Notice>(null);

  const [productReport, setProductReport] = useState<ProductReport | null>(null);
  const [productNotice, setProductNotice] = useState<Notice>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/pay/plan", { credentials: "same-origin", headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { tier?: string } | null) => {
        if (alive && data) setTier(planTier(data.tier));
      })
      .catch(() => {
        /* stays on the free tier when the API is unreachable */
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    setSaved(readSavedScenarios());
    setUsage(readUsage());
    return () => {
      alive = false;
    };
  }, []);

  const limits = TIER_LIMITS[tier];
  const hasImport = limits.csvImportRowsPerMonth > 0;
  const hasSensitivity = limits.sensitivityReportsPerMonth > 0;
  const hasProducts = limits.multiProductProducts > 0;

  /* -------- saved scenarios -------- */

  function saveScenario() {
    if (!input) return;
    if (saved.length >= limits.savedScenarios) {
      setSavedNotice({
        kind: "limit",
        plan: tier === "free" ? "pro" : tier === "pro" ? "pro_max" : undefined,
        text: `The ${tier === "free" ? "Free" : tier === "pro" ? "Pro" : "Pro Max"} plan stores up to ${limits.savedScenarios} saved scenarios.`,
      });
      return;
    }
    const name = scenarioName.trim() || `Scenario ${saved.length + 1}`;
    const next: SavedScenario[] = [
      ...saved,
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name, savedAt: new Date().toISOString(), currency, input },
    ];
    setSaved(next);
    writeSavedScenarios(next);
    setScenarioName("");
    setSavedNotice({ kind: "info", text: `Saved “${name}”.` });
  }

  function loadScenario(scenario: SavedScenario) {
    onLoad(scenario.input);
    setSavedNotice({ kind: "info", text: `Loaded “${scenario.name}” into the calculator.` });
    if (typeof document !== "undefined") {
      document.querySelector("[data-bench-root]")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function deleteScenario(id: string) {
    const next = saved.filter((s) => s.id !== id);
    setSaved(next);
    writeSavedScenarios(next);
  }

  /* -------- bulk CSV import -------- */

  function runImport() {
    if (!hasImport) {
      setImportNotice({
        kind: "limit",
        plan: "pro",
        text: "Bulk CSV scenario import is part of Pro (200 rows a month) and Pro Max (2,000 rows a month).",
      });
      return;
    }
    const remaining = Math.max(0, limits.csvImportRowsPerMonth - usage.csvRows);
    if (remaining <= 0) {
      setImportNotice({
        kind: "limit",
        plan: tier === "pro" ? "pro_max" : undefined,
        text: `You have used all ${limits.csvImportRowsPerMonth} imported rows for this month. The counter resets on the 1st (UTC).`,
      });
      return;
    }
    const parsed = parseImportCsv(importText, remaining);
    setImportErrors(parsed.errors);
    if (parsed.rows.length === 0) {
      setImportNotice({ kind: "info", text: "No valid rows were found in the CSV." });
      return;
    }
    const results = runImportRows(parsed.rows);
    const nextUsage = addUsage({ csvRows: parsed.rows.length });
    setUsage(nextUsage);
    setImportRows(results);
    setProductReport(null);
    setImportNotice({
      kind: "info",
      text: `Imported ${results.length} row${results.length === 1 ? "" : "s"}. ${Math.max(0, limits.csvImportRowsPerMonth - nextUsage.csvRows)} rows left this month.`,
    });
  }

  async function onImportFile(file: File | null) {
    if (!file) return;
    try {
      const text = await file.text();
      setImportText(text);
    } catch {
      setImportErrors(["The file could not be read."]);
    }
  }

  /* -------- sensitivity report -------- */

  function generateSensitivity() {
    if (!hasSensitivity) {
      setSensitivityNotice({
        kind: "limit",
        plan: "pro",
        text: "Sensitivity reports are part of Pro (20 reports a month) and Pro Max (100 reports a month).",
      });
      return;
    }
    if (!input) {
      setSensitivityNotice({ kind: "info", text: "Enter valid numbers first — the report uses the calculator's current inputs." });
      return;
    }
    if (usage.sensitivityReports >= limits.sensitivityReportsPerMonth) {
      setSensitivityNotice({
        kind: "limit",
        plan: tier === "pro" ? "pro_max" : undefined,
        text: `You have used all ${limits.sensitivityReportsPerMonth} sensitivity reports for this month. The counter resets on the 1st (UTC).`,
      });
      return;
    }
    setSensitivity(buildSensitivityReport(input));
    const nextUsage = addUsage({ sensitivityReports: 1 });
    setUsage(nextUsage);
    setSensitivityNotice({
      kind: "info",
      text: `${Math.max(0, limits.sensitivityReportsPerMonth - nextUsage.sensitivityReports)} reports left this month.`,
    });
  }

  /* -------- multi-product report (Pro Max) -------- */

  function generateProducts() {
    if (!hasProducts) {
      setProductNotice({
        kind: "limit",
        plan: "pro_max",
        text: "Multi-product reports are part of Pro Max (up to 20 products per report).",
      });
      return;
    }
    if (importRows.length === 0) {
      setProductNotice({ kind: "info", text: "Import CSV scenarios above first — the multi-product report totals those products." });
      return;
    }
    const rows = importRows.slice(0, limits.multiProductProducts);
    setProductReport(buildProductReport(rows));
    setProductNotice({
      kind: "info",
      text: `Report built from ${rows.length} product${rows.length === 1 ? "" : "s"}.`,
    });
  }

  function upgradeLink(plan: string | undefined, label: string) {
    return (
      <a className={css.link} href="/pricing/#plans" data-paywall-plan={plan ?? "pro"}>
        {label}
      </a>
    );
  }

  return (
    <section className={css.panel} data-paid-features="" data-tier={tier} aria-label="Saved scenarios and Pro reports">
      <div className={css.head}>
        <h2 className={css.title}>Saved scenarios &amp; reports</h2>
        <p className={css.sub}>
          {ready ? (
            <>
              Current plan: <strong>{tier === "pro_max" ? "Pro Max" : tier === "pro" ? "Pro" : "Free"}</strong> —{" "}
              {saved.length}/{limits.savedScenarios} saved scenarios. Everything runs in your browser.
            </>
          ) : (
            "Checking your plan…"
          )}
        </p>
      </div>

      {/* Saved scenarios */}
      <div className={css.block} data-feature="saved-scenarios">
        <h3 className={css.blockTitle}>Saved scenarios</h3>
        <div className={css.row}>
          <label className={css.field}>
            <span>Scenario name</span>
            <input
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder={`Scenario ${saved.length + 1}`}
              maxLength={80}
            />
          </label>
          <button type="button" className={css.button} onClick={saveScenario} disabled={!input}>
            Save current scenario
          </button>
        </div>
        {savedNotice ? (
          <p className={savedNotice.kind === "limit" ? css.limit : css.note} role="status" data-limit={savedNotice.kind === "limit" ? "saved-scenarios" : undefined}>
            {savedNotice.text}{" "}
            {savedNotice.kind === "limit"
              ? upgradeLink(savedNotice.plan, savedNotice.plan === "pro_max" ? "See Pro Max" : "See Pro")
              : null}
          </p>
        ) : null}
        {saved.length > 0 ? (
          <ul className={css.list}>
            {saved.map((s) => (
              <li key={s.id} className={css.listItem}>
                <span className={css.itemName}>{s.name}</span>
                <span className={css.actions}>
                  <button type="button" className={css.smallButton} onClick={() => loadScenario(s)}>
                    Load
                  </button>
                  <button type="button" className={css.smallButton} onClick={() => deleteScenario(s.id)}>
                    Delete
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={css.hint}>Save the calculator&apos;s current inputs to reuse them later. Free stores up to 5 scenarios.</p>
        )}
      </div>

      {/* Bulk CSV import */}
      <div className={css.block} data-feature="csv-import">
        <h3 className={css.blockTitle}>Bulk CSV scenario import</h3>
        <p className={css.hint}>
          {hasImport
            ? `${limits.csvImportRowsPerMonth} rows a month on ${tier === "pro" ? "Pro" : "Pro Max"}; ${Math.max(0, limits.csvImportRowsPerMonth - usage.csvRows)} left this month.`
            : "Pro imports up to 200 CSV rows a month; Pro Max up to 2,000."}
        </p>
        <div className={css.row}>
          <label className={css.field}>
            <span>CSV file</span>
            <input type="file" accept=".csv,text/csv" onChange={(e) => void onImportFile(e.target.files?.[0] ?? null)} />
          </label>
          <button type="button" className={css.smallButton} onClick={() => setImportText(IMPORT_TEMPLATE)}>
            Use template header
          </button>
        </div>
        <label className={css.field}>
          <span>CSV rows</span>
          <textarea
            rows={4}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={IMPORT_TEMPLATE}
          />
        </label>
        <div className={css.row}>
          <button type="button" className={css.button} onClick={runImport}>
            Import scenarios
          </button>
          {importRows.length > 0 ? (
            <button
              type="button"
              className={css.smallButton}
              data-download="import-csv"
              onClick={() => downloadText("imported-scenarios.csv", importResultCsv(importRows, currency))}
            >
              Download results (CSV)
            </button>
          ) : null}
        </div>
        {importNotice ? (
          <p className={importNotice.kind === "limit" ? css.limit : css.note} role="status" data-limit={importNotice.kind === "limit" ? "csv-import" : undefined}>
            {importNotice.text}{" "}
            {importNotice.kind === "limit"
              ? upgradeLink(importNotice.plan, importNotice.plan === "pro_max" ? "See Pro Max" : "See Pro")
              : null}
          </p>
        ) : null}
        {importErrors.length > 0 ? (
          <ul className={css.errors} role="alert">
            {importErrors.slice(0, 5).map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        ) : null}
        {importRows.length > 0 ? (
          <div className={css.tableWrap}>
            <table className={css.table} data-import-results="">
              <thead>
                <tr>
                  <th>Scenario</th>
                  <th>Break-even ROAS</th>
                  <th>Max CPA</th>
                  <th>Profit per order</th>
                  <th>Actual ROAS</th>
                  <th>Window profit</th>
                </tr>
              </thead>
              <tbody>
                {importRows.slice(0, 50).map((row, i) => (
                  <tr key={`${row.name}-${i}`}>
                    <td>{row.name}</td>
                    <td>{row.result.breakevenRoas === null ? "—" : row.result.breakevenRoas.toFixed(2)}</td>
                    <td>{row.result.maxCpa.toFixed(2)}</td>
                    <td>{row.result.profitPerOrder === null ? "—" : row.result.profitPerOrder.toFixed(2)}</td>
                    <td>{row.result.actualRoas.toFixed(2)}</td>
                    <td>{row.result.profit.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {/* Sensitivity report */}
      <div className={css.block} data-feature="sensitivity-report">
        <h3 className={css.blockTitle}>Sensitivity report</h3>
        <p className={css.hint}>
          {hasSensitivity
            ? `${limits.sensitivityReportsPerMonth} reports a month; ${Math.max(0, limits.sensitivityReportsPerMonth - usage.sensitivityReports)} left this month.`
            : "Profit per order across price changes and target ROAS levels — Pro includes 20 reports a month, Pro Max 100."}
        </p>
        <div className={css.row}>
          <button type="button" className={css.button} onClick={generateSensitivity}>
            Build sensitivity report
          </button>
          {sensitivity ? (
            <button
              type="button"
              className={css.smallButton}
              data-download="sensitivity-csv"
              onClick={() => downloadText("sensitivity-report.csv", sensitivityReportCsv(sensitivity))}
            >
              Download report (CSV)
            </button>
          ) : null}
        </div>
        {sensitivityNotice ? (
          <p className={sensitivityNotice.kind === "limit" ? css.limit : css.note} role="status" data-limit={sensitivityNotice.kind === "limit" ? "sensitivity-report" : undefined}>
            {sensitivityNotice.text}{" "}
            {sensitivityNotice.kind === "limit"
              ? upgradeLink(sensitivityNotice.plan, sensitivityNotice.plan === "pro_max" ? "See Pro Max" : "See Pro")
              : null}
          </p>
        ) : null}
        {sensitivity ? (
          <div className={css.tableWrap}>
            <table className={css.table} data-sensitivity-results="">
              <thead>
                <tr>
                  <th>Price change</th>
                  <th>Price</th>
                  {sensitivity.roasLevels.map((r) => (
                    <th key={r}>Profit/order at {r}× ROAS</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sensitivity.rows.map((row) => (
                  <tr key={row.priceChangePct}>
                    <td>
                      {row.priceChangePct > 0 ? "+" : ""}
                      {row.priceChangePct}%
                    </td>
                    <td>{row.price.toFixed(2)}</td>
                    {row.cells.map((cell, i) => (
                      <td key={i}>{cell === null ? "—" : cell.toFixed(2)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {/* Multi-product report */}
      <div className={css.block} data-feature="multi-product">
        <h3 className={css.blockTitle}>Multi-product report</h3>
        <p className={css.hint}>Pro Max totals imported products (up to 20 per report) into one report and CSV.</p>
        <div className={css.row}>
          <button type="button" className={css.button} onClick={generateProducts}>
            Build multi-product report
          </button>
          {productReport ? (
            <button
              type="button"
              className={css.smallButton}
              data-download="products-csv"
              onClick={() => downloadText("multi-product-report.csv", productReportCsv(productReport))}
            >
              Download report (CSV)
            </button>
          ) : null}
        </div>
        {productNotice ? (
          <p className={productNotice.kind === "limit" ? css.limit : css.note} role="status" data-limit={productNotice.kind === "limit" ? "multi-product" : undefined}>
            {productNotice.text}{" "}
            {productNotice.kind === "limit"
              ? upgradeLink(productNotice.plan, productNotice.plan === "pro_max" ? "See Pro Max" : "See Pro")
              : null}
          </p>
        ) : null}
        {productReport ? (
          <div className={css.tableWrap}>
            <table className={css.table} data-product-results="">
              <thead>
                <tr>
                  <th>Products</th>
                  <th>Ad spend</th>
                  <th>Net revenue</th>
                  <th>Profit</th>
                  <th>ROAS</th>
                  <th>Break-even ROAS</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{productReport.totals.products}</td>
                  <td>{productReport.totals.adSpend.toFixed(2)}</td>
                  <td>{productReport.totals.netRevenue.toFixed(2)}</td>
                  <td>{productReport.totals.profit.toFixed(2)}</td>
                  <td>{productReport.totals.roas.toFixed(2)}</td>
                  <td>{productReport.totals.breakevenRoas === null ? "—" : productReport.totals.breakevenRoas.toFixed(2)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </section>
  );
}
