// The ROAS profit bench's DOM contract (this site's own; QA drives the tool through these hooks).
import type { ToolMode, Scenario } from "./roas-profit-bench";

export const TOOL_ROOT_ATTRIBUTE = "data-capability";
export const TOOL_OPERATION_ATTRIBUTE = "data-operation";
export const TOOL_MODE_ATTRIBUTE = "data-mode";
export const TOOL_STATE_ATTRIBUTE = "data-state";
export const TOOL_ROOT_VALUE = "roas-profit-bench";
export const TOOL_OPERATION_VALUE = "formula";
export const TOOL_OUTPUT_ATTRIBUTE = "data-tool-output";
export const TOOL_RESULT_ATTRIBUTE = "data-tool-result";
export const TOOL_METRIC_VALUE_ATTRIBUTE = "data-value";

export function toolRoot(mode: ToolMode) {
  return `${TOOL_ROOT_ATTRIBUTE}="${TOOL_ROOT_VALUE}" ${TOOL_OPERATION_ATTRIBUTE}="${TOOL_OPERATION_VALUE}" ${TOOL_MODE_ATTRIBUTE}="${mode}"`;
}

export function scenarioSummary(scenario: Scenario) {
  return `ad ${scenario.adSpend} revenue ${scenario.revenue} orders ${scenario.orders} price ${scenario.price}`;
}

/** 200 when a pressed control answered, 422 when the tool reported why it cannot run. */
export function toolPressAnswer(status: number) {
  return status === 200 || status === 422;
}
