import { CURRENT_THRESHOLD, NERNST_SCREEN_SUMMARY_CONTENT_SETTINGS } from "../../ElectrochemistryConstants.js";
/**
 * NernstScreenSummaryContent.ts
 *
 * Screen summary for the Nernst screen. The current-details paragraph is live: Q and log Q, E°
 * and E, which way the reaction as written goes, and the current or why there is none.
 */

import { DerivedProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { localeProperty } from "scenerystack/joist";
import { StringUtils } from "scenerystack/phetcommon";
import { ScreenSummaryContent } from "scenerystack/sim";
import { cellStatusStringProperty } from "../../common/view/cellStatus.js";
import { describeCurrent, fixed, formatPotential, fromLog } from "../../common/view/formatValues.js";
import { StringManager } from "../../i18n/StringManager.js";
import type { NernstModel } from "../model/NernstModel.js";
import { type NernstState, verdictOf } from "./NernstVerdict.js";

export class NernstScreenSummaryContent extends ScreenSummaryContent {
  public constructor(model: NernstModel, stateProperty: TReadOnlyProperty<NernstState>) {
    const a11y = StringManager.getInstance().getNernstA11yStrings();
    const strings = StringManager.getInstance().getNernstStrings();

    const commonA11y = StringManager.getInstance().getCommonA11yStrings();
    const { currentProperty, statusProperty } = model.cell;
    const statusStringProperty = cellStatusStringProperty(model.cell);
    const describeRun = (): string => {
      if (Math.abs(currentProperty.value) >= CURRENT_THRESHOLD) {
        return StringUtils.fillIn(commonA11y.currentPatternStringProperty.value, {
          value: describeCurrent(currentProperty.value),
        });
      }
      const reason = statusStringProperty.value;
      // The other reasons already say that there is no current.
      return statusProperty.value === "none" || statusProperty.value === "anodeGone"
        ? `${commonA11y.noCurrentStringProperty.value} ${reason}`.trim()
        : reason;
    };

    // Lives as long as the screen, which is never disposed.
    const currentDetailsProperty = new DerivedProperty(
      [stateProperty, currentProperty, statusStringProperty, localeProperty],
      (state) => {
        const verdict = verdictOf(state.potential);
        return StringUtils.fillIn(a11y.currentDetailsPatternStringProperty.value, {
          q: fromLog(state.logQ, 3),
          logQ: fixed(state.logQ, NERNST_SCREEN_SUMMARY_CONTENT_SETTINGS.CURRENT_DETAILS_PROPERTY_DECIMALS),
          standard: formatPotential(state.standardPotential),
          value: formatPotential(state.potential),
          verdict:
            verdict === "spontaneous"
              ? strings.spontaneousStringProperty.value
              : verdict === "nonSpontaneous"
                ? strings.nonSpontaneousStringProperty.value
                : strings.atEquilibriumStringProperty.value,
          current: describeRun(),
        });
      },
    );

    super({
      playAreaContent: a11y.screenSummary.playAreaStringProperty,
      controlAreaContent: a11y.screenSummary.controlAreaStringProperty,
      currentDetailsContent: currentDetailsProperty,
      interactionHintContent: a11y.screenSummary.interactionHintStringProperty,
    });
  }
}
