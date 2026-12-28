"use client";

import { useState } from "react";

/** Monthly/annual toggle for the pricing page's plan sets. Both sets stay in
 *  the HTML; this only switches which set is visible (globals.css rules on
 *  .rc-plans[data-active-period]). */
export function PlanPeriodToggle() {
  const [period, setPeriod] = useState<"monthly" | "annual">("monthly");
  return (
    <div className="rc-period-toggle" role="group" aria-label="Billing period">
      <button
        type="button"
        aria-pressed={period === "monthly"}
        onClick={() => {
          setPeriod("monthly");
          const wrap = document.querySelector<HTMLElement>(".rc-plans[data-active-period]");
          if (wrap) wrap.dataset.activePeriod = "monthly";
        }}
      >
        Monthly
      </button>
      <button
        type="button"
        aria-pressed={period === "annual"}
        onClick={() => {
          setPeriod("annual");
          const wrap = document.querySelector<HTMLElement>(".rc-plans[data-active-period]");
          if (wrap) wrap.dataset.activePeriod = "annual";
        }}
      >
        Annual
      </button>
    </div>
  );
}
