import { ELECTROLYSIS_READOUTS_SETTINGS } from "../../ElectrochemistryConstants.js";
/**
 * ElectrolysisReadouts.ts
 *
 * Shared electrode product readout formatting (screen view + summary), and the overall reaction.
 */

import { StringUtils } from "scenerystack/phetcommon";
import type {
  ElectrodeMaterial,
  ElectrodeProduct,
  ElectrolysisSystem,
} from "../../common/model/ElectrolysisSystems.js";
import { fixed, formatMass, signed } from "../../common/view/formatValues.js";
import { StringManager } from "../../i18n/StringManager.js";
import { reportedElectrodeMass } from "../model/ElectrolysisModel.js";

/** Overall reaction (RichText); the plating cells name their electrodes in the current language. */
export function overallElectrolysisReaction(system: ElectrolysisSystem): string {
  const strings = StringManager.getInstance().getElectrolysisStrings();
  return (
    system.overallReaction ??
    (system.id === "silverPlating"
      ? strings.silverPlatingReactionStringProperty
      : strings.copperPlatingReactionStringProperty
    ).value
  );
}

/** Plain-text measurement of one electrode's product, for readouts and descriptions. */
export function productReadout(
  product: ElectrodeProduct,
  isCathode: boolean,
  mass: number,
  gasVolume: number,
  plain: boolean,
  material: ElectrodeMaterial,
): string {
  const strings = StringManager.getInstance().getElectrolysisStrings();
  if (product.kind === "gas") {
    return StringUtils.fillIn(strings.gasVolumePatternStringProperty.value, {
      gas: plain ? product.formulaPlain : product.formula,
      value: fixed(gasVolume, 1),
    });
  }
  const reported = reportedElectrodeMass(product, material, mass);
  return StringUtils.fillIn(
    (isCathode ? strings.cathodeMassPatternStringProperty : strings.anodeMassPatternStringProperty).value,
    {
      value: formatMass(reported.value),
      change: signed(reported.change, ELECTROLYSIS_READOUTS_SETTINGS.CHANGE_SIGNED_DECIMALS),
    },
  );
}
