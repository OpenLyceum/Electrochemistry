/**
 * NernstVerdict.ts
 *
 * Shared Nernst chart/description state and spontaneity verdict.
 */

import { isEquilibriumPotential } from "../../common/model/ElectrochemicalCell.js";
import type { NernstChartData } from "./NernstChartNode.js";

/** Everything the chart, equation and description show, for the reaction as written. */
export type NernstState = NernstChartData & {
  readonly electrons: number;
};

/** Direction of the reaction as written; equilibrium by the cell's own test. */
export function verdictOf(potential: number): "spontaneous" | "nonSpontaneous" | "equilibrium" {
  if (isEquilibriumPotential(potential)) {
    return "equilibrium";
  }
  return potential > 0 ? "spontaneous" : "nonSpontaneous";
}
