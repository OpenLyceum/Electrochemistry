/**
 * screenViews.test.ts
 *
 * What the three screens draw while paused, announce, and write.
 */

import { BooleanProperty } from "scenerystack/axon";
import { Circle, type Node, RichText } from "scenerystack/scenery";
import { TimeControlNode } from "scenerystack/scenery-phet";
import type { ScreenView } from "scenerystack/sim";
import { describe, expect, it, vi } from "vitest";
import { ELECTROLYSIS_SYSTEMS } from "../src/common/model/ElectrolysisSystems.js";
import { formatCurrent } from "../src/common/view/formatValues.js";
import { ElectrolysisModel } from "../src/electrolysis/model/ElectrolysisModel.js";
import { ElectrolysisScreenView } from "../src/electrolysis/view/ElectrolysisScreenView.js";
import { GalvanicCellModel } from "../src/galvanic-cell/model/GalvanicCellModel.js";
import { GalvanicCellScreenView } from "../src/galvanic-cell/view/GalvanicCellScreenView.js";
import { NernstModel } from "../src/nernst/model/NernstModel.js";
import { NernstScreenView } from "../src/nernst/view/NernstScreenView.js";

const options = () => ({ conventionalCurrentProperty: new BooleanProperty(false) });

function descendants(node: Node): Node[] {
  return [node, ...node.children.flatMap(descendants)];
}

/** Positions of every dot drawn: electrons, ions and bubbles. */
function dots(view: ScreenView): string {
  return descendants(view)
    .filter((node) => node instanceof Circle)
    .map((node) => `${node.x},${node.y}`)
    .join(" ");
}

function lines(view: ScreenView): string[] {
  return descendants(view)
    .filter((node) => node instanceof RichText)
    .map((node) => (node as RichText).string);
}

function pressStep(view: ScreenView): void {
  const control = descendants(view).find((node) => node instanceof TimeControlNode) as TimeControlNode;
  const button = descendants(control).find((node) => node.constructor.name === "StepForwardButton");
  (button as unknown as { pdomClick: () => void }).pdomClick();
}

function responses(view: ScreenView): string[] {
  const heard: string[] = [];
  vi.spyOn(view, "addAccessibleResponse").mockImplementation((response) => {
    heard.push(String(response));
  });
  return heard;
}

function runningScreens(): Record<
  string,
  { model: GalvanicCellModel | NernstModel | ElectrolysisModel; view: ScreenView }
> {
  const galvanic = new GalvanicCellModel();
  const nernst = new NernstModel();
  const electrolysis = new ElectrolysisModel();
  galvanic.cell.circuitClosedProperty.value = true;
  nernst.cell.circuitClosedProperty.value = true;
  electrolysis.systemProperty.value = ELECTROLYSIS_SYSTEMS.water;
  electrolysis.powerOnProperty.value = true;
  return {
    galvanic: { model: galvanic, view: new GalvanicCellScreenView(galvanic, options()) },
    nernst: { model: nernst, view: new NernstScreenView(nernst, options()) },
    electrolysis: { model: electrolysis, view: new ElectrolysisScreenView(electrolysis, options()) },
  };
}

describe("animation", () => {
  it.each(["galvanic", "nernst", "electrolysis"])("stops with the clock on the %s screen, and steps", (name) => {
    const { model, view } = runningScreens()[name] as { model: GalvanicCellModel; view: ScreenView };
    const start = dots(view);
    model.step(1 / 60);
    view.step(1 / 60);
    const playing = dots(view);
    expect(playing).not.toBe(start);

    model.timer.isPlayingProperty.value = false;
    for (let i = 0; i < 10; i++) {
      model.step(1 / 60);
      view.step(1 / 60);
    }
    expect(dots(view)).toBe(playing);

    pressStep(view);
    expect(dots(view)).not.toBe(playing);
  });

  it("still follows a concentration edited while paused", () => {
    const model = new NernstModel();
    const view = new NernstScreenView(model, options());
    model.timer.isPlayingProperty.value = false;
    view.step(1 / 60);
    const count = () => descendants(view).filter((node) => node instanceof Circle).length;
    const before = count();
    model.cell.left.concentrationProperty.value = 1e-4;
    view.step(1 / 60);
    expect(count()).toBeLessThan(before);
  });
});

describe("announcements", () => {
  it("tells the electron direction, a dissolved anode and new electrodes on the Nernst screen", () => {
    const model = new NernstModel();
    const view = new NernstScreenView(model, options());
    const heard = responses(view);
    model.cell.right.concentrationProperty.value = 2;
    model.cell.circuitClosedProperty.value = true;
    for (let i = 0; i < 120; i++) {
      model.step(1 / 60);
    }
    expect(heard).toEqual([
      "Bulb connected. Electrons flow from the Zinc anode to the Copper cathode, and the bulb lights.",
      "The anode has dissolved away.",
    ]);
    expect(lines(view)).toContain("The anode has dissolved away.");
    model.cell.circuitClosedProperty.value = false;
    expect(heard.at(-1)).toBe("Bulb disconnected. No current flows.");
  });

  it("announces equilibrium once, when the verdict changes", () => {
    const model = new NernstModel();
    const view = new NernstScreenView(model, options());
    model.concentrationCell();
    model.cell.circuitClosedProperty.value = true;
    const heard = responses(view);
    const verdict = "E = 0 and Q = K: at equilibrium.";
    for (let i = 0; i < 60 * 200 && heard.length === 0; i++) {
      expect(lines(view)).not.toContain(verdict);
      model.step(1 / 6);
    }
    expect(lines(view)).toContain(verdict);
    model.step(1);
    expect(heard).toEqual(["The cell has reached equilibrium: E is zero and Q equals K."]);
  });

  it("announces crossing the minimum voltage, not every voltage step", () => {
    const model = new ElectrolysisModel();
    model.systemProperty.value = ELECTROLYSIS_SYSTEMS.water;
    model.voltageProperty.value = 1;
    const view = new ElectrolysisScreenView(model, options());
    const heard = responses(view);
    model.voltageProperty.value = 3;
    model.voltageProperty.value = 1;
    expect(heard).toEqual([]);
    model.powerOnProperty.value = true;
    heard.length = 0;
    for (const voltage of [1.1, 1.2, 1.3, 2, 3, 2, 1.2, 1]) {
      model.voltageProperty.value = voltage;
    }
    expect(heard).toEqual([
      "The voltage is above the minimum: current flows.",
      "The voltage is no longer above the minimum: the current has stopped.",
    ]);
    heard.length = 0;
    model.reset();
    expect(heard).toEqual(["Power off."]);
  });
});

describe("readouts", () => {
  it("does not show a small current as zero just above the minimum voltage", () => {
    const model = new ElectrolysisModel();
    model.systemProperty.value = ELECTROLYSIS_SYSTEMS.water;
    model.voltageProperty.value = 1.23;
    model.powerOnProperty.value = true;
    const text = lines(new ElectrolysisScreenView(model, options()));
    expect(text).toContain("Minimum voltage: 1.229 V");
    expect(text).toContain("Current: < 0.001 A");
    expect(formatCurrent(0)).toBe("0.000");
    expect(formatCurrent(-0.25)).toBe("0.250");
  });
});
