/**
 * cellStatus.ts
 *
 * What the Galvanic Cell and Nernst screens say about a galvanic cell's run, on screen and to
 * screen readers: the bulb being connected, and why the current stopped.
 */

import { DerivedProperty, type TReadOnlyProperty } from "scenerystack/axon";
import { StringUtils } from "scenerystack/phetcommon";
import type { Node } from "scenerystack/scenery";
import { CURRENT_THRESHOLD } from "../../ElectrochemistryConstants.js";
import { StringManager } from "../../i18n/StringManager.js";
import type { ElectrochemicalCell } from "../model/ElectrochemicalCell.js";
import { halfCellNameProperty } from "./formatValues.js";

/** The visible reason no current flows; empty while the cell runs or waits for the bulb. */
export function cellStatusStringProperty(cell: ElectrochemicalCell): TReadOnlyProperty<string> {
  const common = StringManager.getInstance().getCommonStrings();
  // Lives as long as the screen, which is never disposed.
  return new DerivedProperty(
    [
      cell.statusProperty,
      common.openCircuitStringProperty,
      common.anodeGoneStringProperty,
      common.currentDiedStringProperty,
      common.equilibriumStringProperty,
    ],
    (status, openCircuit, anodeGone, currentDied, equilibrium) =>
      ({ openCircuit, anodeGone, currentDied, equilibrium, none: "" })[status],
  );
}

/** Announces through `view` the bulb being switched, a dissolved anode and a current that has died. */
export function announceCellRun(cell: ElectrochemicalCell, view: Node): void {
  const responses = StringManager.getInstance().getCommonA11yStrings().responses;
  cell.circuitClosedProperty.lazyLink((closed) => {
    if (!closed) {
      view.addAccessibleResponse(responses.bulbDisconnectedStringProperty.value);
      return;
    }
    const anodeSide = cell.anodeSideProperty.value;
    if (anodeSide === null || Math.abs(cell.currentProperty.value) < CURRENT_THRESHOLD) {
      view.addAccessibleResponse(responses.bulbConnectedNoCurrentStringProperty.value);
      return;
    }
    const cathodeSide = anodeSide === "left" ? "right" : "left";
    view.addAccessibleResponse(
      StringUtils.fillIn(responses.bulbConnectedPatternStringProperty.value, {
        anode: halfCellNameProperty(cell.stateOf(anodeSide).halfCellProperty.value.id).value,
        cathode: halfCellNameProperty(cell.stateOf(cathodeSide).halfCellProperty.value.id).value,
      }),
    );
  });
  cell.statusProperty.lazyLink((status) => {
    if (status === "anodeGone") {
      view.addAccessibleResponse(responses.anodeGoneStringProperty.value);
    } else if (status === "currentDied") {
      view.addAccessibleResponse(responses.currentDiedStringProperty.value);
    }
  });
}
