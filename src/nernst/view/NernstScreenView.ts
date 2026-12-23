import { NERNST_SCREEN_VIEW_SETTINGS } from "../../ElectrochemistryConstants.js";
/**
 * NernstScreenView.ts
 *
 * Nernst screen layout: a small cell with its concentration and temperature controls on the left,
 * the E-against-log Q chart with the Nernst equation worked out under it in the middle, and the
 * half-cell and circuit controls on the right.
 *
 * The reaction is always written with the left electrode as the anode and the right as the
 * cathode, so the student sees E turn negative (and Q pass K) when the concentrations make the
 * reverse reaction spontaneous.
 */

import { BooleanProperty, DerivedProperty, Multilink, type TReadOnlyProperty } from "scenerystack/axon";
import { Bounds2, Dimension2, roundSymmetric } from "scenerystack/dot";
import { optionize } from "scenerystack/phet-core";
import { StringUtils } from "scenerystack/phetcommon";
import { AlignBox, Node, RichText, VBox } from "scenerystack/scenery";
import { NumberControl, PhetFont, ResetAllButton } from "scenerystack/scenery-phet";
import { ScreenView, type ScreenViewOptions } from "scenerystack/sim";
import { FLAT_RESET_ALL_BUTTON_OPTIONS } from "../../common/ElectrochemistryButtonOptions.js";
import { ELECTROCHEMISTRY_NUMBER_CONTROL_OPTIONS } from "../../common/ElectrochemistryControlOptions.js";
import { ElectrochemistryPanel } from "../../common/ElectrochemistryPanel.js";
import type { HalfCellState } from "../../common/model/ElectrochemicalCell.js";
import {
  electronsTransferred,
  gibbsEnergy,
  logEquilibriumConstant,
  logReactionQuotient,
  nernstSlope,
  standardCellPotential,
} from "../../common/model/Nernst.js";
import {
  CONTROL_FONT,
  checkbox,
  comboBox,
  heading,
  labeled,
  numberControl,
  pushButton,
} from "../../common/view/ControlFactory.js";
import { announceCellRun, cellStatusStringProperty } from "../../common/view/cellStatus.js";
import { createTimeControl } from "../../common/view/createTimeControl.js";
import {
  fixed,
  formatConcentration,
  formatCurrent,
  formatHours,
  formatPotential,
  fromLog,
  overallReaction,
  quotientExpression,
  signed,
} from "../../common/view/formatValues.js";
import { GalvanicCellNode } from "../../common/view/GalvanicCellNode.js";
import { halfCellChoices } from "../../common/view/halfCellChoices.js";
import ElectrochemistryColors from "../../ElectrochemistryColors.js";
import {
  FONT_SIZE,
  PANEL_SPACING,
  SCREEN_VIEW_MARGIN,
  SIDE_COLUMN_WIDTH,
  STEP_BUTTON_DT,
} from "../../ElectrochemistryConstants.js";
import { StringManager } from "../../i18n/StringManager.js";
import { LOG_CONCENTRATION_RANGE, type NernstModel } from "../model/NernstModel.js";
import { NernstChartNode } from "./NernstChartNode.js";
import { NernstScreenSummaryContent } from "./NernstScreenSummaryContent.js";
import { type NernstState, verdictOf } from "./NernstVerdict.js";

type SelfOptions = {
  /** Draw conventional current as well as electrons (Preferences). */
  conventionalCurrentProperty: TReadOnlyProperty<boolean>;
};

export type NernstScreenViewOptions = SelfOptions & ScreenViewOptions;

const CELL_SCALE: number = NERNST_SCREEN_VIEW_SETTINGS.CELL_SCALE;
const LEFT_COLUMN_WIDTH: number = NERNST_SCREEN_VIEW_SETTINGS.LEFT_COLUMN_WIDTH;
const LEFT_CONTENT_WIDTH = LEFT_COLUMN_WIDTH - 24;
const CHART_LEFT: number = NERNST_SCREEN_VIEW_SETTINGS.CHART_LEFT;
const CHART_TOP: number = NERNST_SCREEN_VIEW_SETTINGS.CHART_TOP;
const CHART_WIDTH: number = NERNST_SCREEN_VIEW_SETTINGS.CHART_WIDTH;
const CHART_HEIGHT: number = NERNST_SCREEN_VIEW_SETTINGS.CHART_HEIGHT;
const EQUATION_LEFT: number = NERNST_SCREEN_VIEW_SETTINGS.EQUATION_LEFT;
const EQUATION_WIDTH: number = NERNST_SCREEN_VIEW_SETTINGS.EQUATION_WIDTH;
const SIDE_CONTENT_WIDTH = SIDE_COLUMN_WIDTH - 24;

function nernstStateProperty(model: NernstModel): TReadOnlyProperty<NernstState> {
  const cell = model.cell;
  return new DerivedProperty(
    [
      cell.left.halfCellProperty,
      cell.right.halfCellProperty,
      cell.left.concentrationProperty,
      cell.right.concentrationProperty,
      cell.temperatureProperty,
      cell.potentialProperty,
    ],
    (anode, cathode, anodeConcentration, cathodeConcentration, temperature, potential) => {
      const n = electronsTransferred(cathode, anode);
      const standardPotential = standardCellPotential(cathode, anode);
      return {
        electrons: n,
        standardPotential,
        slope: nernstSlope(n, temperature),
        logQ: logReactionQuotient(cathode, cathodeConcentration, anode, anodeConcentration),
        potential,
        logK: logEquilibriumConstant(n, standardPotential, temperature),
      };
    },
  );
}

export class NernstScreenView extends ScreenView {
  private readonly model: NernstModel;
  private readonly cellNode: GalvanicCellNode;

  public constructor(model: NernstModel, providedOptions: NernstScreenViewOptions) {
    const stateProperty = nernstStateProperty(model);
    const options = optionize<NernstScreenViewOptions, SelfOptions, ScreenViewOptions>()(
      { screenSummaryContent: new NernstScreenSummaryContent(model, stateProperty) },
      providedOptions,
    );
    super(options);
    this.model = model;

    const cell = model.cell;
    const common = StringManager.getInstance().getCommonStrings();
    const strings = StringManager.getInstance().getNernstStrings();
    const a11y = StringManager.getInstance().getNernstA11yStrings();
    const listParent = new Node();

    // ── Cell and conditions ─────────────────────────────────────────────────────
    this.cellNode = new GalvanicCellNode(cell, {
      showIonsProperty: new BooleanProperty(true),
      conventionalCurrentProperty: options.conventionalCurrentProperty,
      showLabels: false,
      interactiveSaltBridge: false,
    });
    this.cellNode.setScaleMagnitude(CELL_SCALE);
    this.cellNode.left = SCREEN_VIEW_MARGIN + NERNST_SCREEN_VIEW_SETTINGS.CONSTRUCTOR_LEFT_OFFSET;
    this.cellNode.top = SCREEN_VIEW_MARGIN;

    const concentrationControl = (
      state: HalfCellState,
      logProperty: typeof model.leftLogConcentrationProperty,
      side: TReadOnlyProperty<string>,
      accessibleHelpText: TReadOnlyProperty<string>,
    ) => {
      const titleProperty = new DerivedProperty(
        [state.halfCellProperty, side, strings.concentrationPatternStringProperty],
        (halfCell, sideName, pattern) => StringUtils.fillIn(pattern, { side: sideName, ion: halfCell.ionPlain }),
      );
      return new NumberControl(titleProperty, logProperty, LOG_CONCENTRATION_RANGE, {
        ...ELECTROCHEMISTRY_NUMBER_CONTROL_OPTIONS,
        delta: NERNST_SCREEN_VIEW_SETTINGS.CONCENTRATION_CONTROL_DELTA,
        titleNodeOptions: {
          font: CONTROL_FONT,
          fill: ElectrochemistryColors.textColorProperty,
          maxWidth: LEFT_CONTENT_WIDTH - NERNST_SCREEN_VIEW_SETTINGS.CONCENTRATION_CONTROL_MAX_WIDTH_OFFSET,
        },
        numberDisplayOptions: {
          // The log Property pins at the end of the track; the readout keeps the beaker's concentration.
          numberFormatter: () =>
            StringUtils.fillIn(common.molarPatternStringProperty.value, {
              value: formatConcentration(state.concentrationProperty.value),
            }),
          numberFormatterDependencies: [common.molarPatternStringProperty, state.concentrationProperty],
        },
        sliderOptions: {
          ...ELECTROCHEMISTRY_NUMBER_CONTROL_OPTIONS.sliderOptions,
          trackSize: new Dimension2(
            NERNST_SCREEN_VIEW_SETTINGS.CONCENTRATION_CONTROL_WIDTH,
            NERNST_SCREEN_VIEW_SETTINGS.CONCENTRATION_CONTROL_HEIGHT,
          ),
          keyboardStep: NERNST_SCREEN_VIEW_SETTINGS.CONCENTRATION_CONTROL_KEYBOARD_STEP,
          shiftKeyboardStep: NERNST_SCREEN_VIEW_SETTINGS.CONCENTRATION_CONTROL_SHIFT_KEYBOARD_STEP,
          pageKeyboardStep: 1,
          constrainValue: (value: number) => roundSymmetric(value / 0.01) * 0.01,
          pdomCreateAriaValueText: () =>
            StringUtils.fillIn(common.molarPatternStringProperty.value, {
              value: formatConcentration(state.concentrationProperty.value),
            }),
          pdomDependencies: [common.molarPatternStringProperty, state.concentrationProperty],
        },
        accessibleName: titleProperty,
        accessibleHelpText,
      });
    };
    const leftControl = concentrationControl(
      cell.left,
      model.leftLogConcentrationProperty,
      strings.leftStringProperty,
      a11y.helpText.leftConcentrationStringProperty,
    );
    const rightControl = concentrationControl(
      cell.right,
      model.rightLogConcentrationProperty,
      strings.rightStringProperty,
      a11y.helpText.rightConcentrationStringProperty,
    );
    const watchSlider = (control: NumberControl, side: "left" | "right") => {
      const sync = () => {
        model.concentrationSliderHeld[side] =
          control.slider.thumbDragListener.isUserControlledProperty.value ||
          control.slider.trackDragListener.isUserControlledProperty.value;
      };
      control.slider.thumbDragListener.isUserControlledProperty.link(sync);
      control.slider.trackDragListener.isUserControlledProperty.link(sync);
    };
    watchSlider(leftControl, "left");
    watchSlider(rightControl, "right");
    const temperatureControl = numberControl(
      strings.temperatureStringProperty,
      model.temperatureCelsiusProperty,
      model.temperatureCelsiusProperty.range,
      {
        delta: 1,
        decimalPlaces: 0,
        valuePattern: strings.celsiusPatternStringProperty,
        accessibleHelpText: a11y.helpText.temperatureStringProperty,
      },
      LEFT_CONTENT_WIDTH,
    );
    const conditionsPanel = new ElectrochemistryPanel(
      new VBox({
        align: "left",
        spacing: NERNST_SCREEN_VIEW_SETTINGS.CONDITIONS_PANEL_SPACING,
        children: [
          heading(strings.concentrationsHeadingStringProperty, LEFT_CONTENT_WIDTH),
          leftControl,
          rightControl,
          temperatureControl,
        ],
      }),
      { minWidth: LEFT_COLUMN_WIDTH, maxWidth: LEFT_COLUMN_WIDTH },
    );
    conditionsPanel.left = SCREEN_VIEW_MARGIN;
    conditionsPanel.top = this.cellNode.bottom + NERNST_SCREEN_VIEW_SETTINGS.CONSTRUCTOR_TOP_OFFSET;

    // ── Chart ───────────────────────────────────────────────────────────────────
    const chart = new NernstChartNode(stateProperty, CHART_WIDTH, CHART_HEIGHT);
    chart.x = CHART_LEFT;
    chart.y = CHART_TOP;

    // ── Equation ────────────────────────────────────────────────────────────────
    const line = (fill = ElectrochemistryColors.textColorProperty) =>
      new RichText("", {
        font: new PhetFont(FONT_SIZE.control),
        fill,
        maxWidth: EQUATION_WIDTH - NERNST_SCREEN_VIEW_SETTINGS.LINE_MAX_WIDTH_OFFSET,
      });
    const reactionLine = line();
    const electronsLine = line();
    const standardLine = line();
    const quotientLine = line();
    const generalLine = line(ElectrochemistryColors.mutedTextColorProperty);
    const nernstLine = line();
    const gibbsLine = line();
    const constantLine = line();
    const verdictLine = line();
    Multilink.multilinkAny(
      [
        stateProperty,
        strings.asWrittenPatternStringProperty,
        strings.concentrationCellReactionPatternStringProperty,
        strings.electronsPatternStringProperty,
        strings.quotientPatternStringProperty,
        strings.nernstGeneralStringProperty,
        strings.nernstPatternStringProperty,
        strings.gibbsPatternStringProperty,
        strings.equilibriumConstantPatternStringProperty,
        strings.spontaneousStringProperty,
        strings.nonSpontaneousStringProperty,
        strings.atEquilibriumStringProperty,
        strings.leftStringProperty,
        strings.rightStringProperty,
        common.standardPotentialPatternStringProperty,
      ],
      () => {
        const state = stateProperty.value;
        const anode = cell.left.halfCellProperty.value;
        const cathode = cell.right.halfCellProperty.value;
        const reaction =
          anode === cathode
            ? StringUtils.fillIn(strings.concentrationCellReactionPatternStringProperty.value, {
                ion: `${cathode.ionCoefficient === 1 ? "" : cathode.ionCoefficient}${cathode.ion}`,
              })
            : overallReaction(cathode, anode);
        reactionLine.string = StringUtils.fillIn(strings.asWrittenPatternStringProperty.value, { reaction });
        electronsLine.string = StringUtils.fillIn(strings.electronsPatternStringProperty.value, {
          value: state.electrons,
        });
        standardLine.string = StringUtils.fillIn(common.standardPotentialPatternStringProperty.value, {
          cathode: signed(cathode.standardPotential, NERNST_SCREEN_VIEW_SETTINGS.STANDARD_POTENTIAL_SIGNED_DECIMALS),
          anode: signed(anode.standardPotential, NERNST_SCREEN_VIEW_SETTINGS.STANDARD_POTENTIAL_SIGNED_DECIMALS),
          value: formatPotential(state.standardPotential),
        });
        quotientLine.string = StringUtils.fillIn(strings.quotientPatternStringProperty.value, {
          expression: quotientExpression(
            cathode,
            anode,
            strings.leftStringProperty.value.toLowerCase(),
            strings.rightStringProperty.value.toLowerCase(),
          ),
          value: fromLog(state.logQ, 3),
        });
        generalLine.string = strings.nernstGeneralStringProperty.value;
        nernstLine.string = StringUtils.fillIn(strings.nernstPatternStringProperty.value, {
          standard: formatPotential(state.standardPotential),
          slope: fixed(state.slope, NERNST_SCREEN_VIEW_SETTINGS.SLOPE_FIXED_DECIMALS),
          logQ: fixed(state.logQ, NERNST_SCREEN_VIEW_SETTINGS.NERNST_LINE_DECIMALS),
          value: formatPotential(state.potential),
        });
        gibbsLine.string = StringUtils.fillIn(strings.gibbsPatternStringProperty.value, {
          value: fixed(gibbsEnergy(state.electrons, state.potential), 1),
        });
        constantLine.string = StringUtils.fillIn(strings.equilibriumConstantPatternStringProperty.value, {
          value: fromLog(state.logK, 2),
          log: fixed(state.logK, 1),
        });
        const verdict = verdictOf(state.potential);
        verdictLine.string =
          verdict === "spontaneous"
            ? strings.spontaneousStringProperty.value
            : verdict === "nonSpontaneous"
              ? strings.nonSpontaneousStringProperty.value
              : strings.atEquilibriumStringProperty.value;
        verdictLine.fill =
          verdict === "nonSpontaneous"
            ? ElectrochemistryColors.poorColorProperty
            : ElectrochemistryColors.goodColorProperty;
      },
    );
    const equationPanel = new ElectrochemistryPanel(
      new VBox({
        align: "left",
        spacing: NERNST_SCREEN_VIEW_SETTINGS.EQUATION_PANEL_SPACING,
        children: [
          reactionLine,
          electronsLine,
          standardLine,
          quotientLine,
          generalLine,
          nernstLine,
          gibbsLine,
          constantLine,
          verdictLine,
        ],
      }),
      { minWidth: EQUATION_WIDTH, maxWidth: EQUATION_WIDTH, visibleProperty: model.showEquationProperty },
    );
    equationPanel.left = EQUATION_LEFT;
    equationPanel.top = CHART_TOP + CHART_HEIGHT + 56;

    // ── Controls ────────────────────────────────────────────────────────────────
    const leftMenu = comboBox(
      cell.left.halfCellProperty,
      halfCellChoices(),
      listParent,
      common.leftHalfCellStringProperty,
      SIDE_CONTENT_WIDTH,
    );
    const rightMenu = comboBox(
      cell.right.halfCellProperty,
      halfCellChoices(),
      listParent,
      common.rightHalfCellStringProperty,
      SIDE_CONTENT_WIDTH,
    );
    const swapButton = pushButton(
      strings.swapStringProperty,
      () => {
        model.swap();
        this.addAccessibleResponse(a11y.responses.swappedStringProperty.value);
      },
      strings.swapStringProperty,
      a11y.helpText.swapStringProperty,
    );
    const concentrationCellButton = pushButton(
      strings.concentrationCellStringProperty,
      () => {
        model.concentrationCell();
        this.addAccessibleResponse(a11y.responses.concentrationCellStringProperty.value);
      },
      strings.concentrationCellStringProperty,
      a11y.helpText.concentrationCellStringProperty,
    );
    const halfCellsPanel = new ElectrochemistryPanel(
      new VBox({
        align: "left",
        spacing: NERNST_SCREEN_VIEW_SETTINGS.HALF_CELLS_PANEL_SPACING,
        children: [
          labeled(common.leftHalfCellStringProperty, leftMenu, SIDE_CONTENT_WIDTH),
          labeled(common.rightHalfCellStringProperty, rightMenu, SIDE_CONTENT_WIDTH),
          swapButton,
          concentrationCellButton,
        ],
      }),
      { minWidth: SIDE_COLUMN_WIDTH, maxWidth: SIDE_COLUMN_WIDTH },
    );

    const bulbCheckbox = checkbox(
      cell.circuitClosedProperty,
      common.connectBulbStringProperty,
      SIDE_CONTENT_WIDTH,
      common.connectBulbStringProperty,
      a11y.helpText.connectBulbStringProperty,
    );
    const newElectrodesButton = pushButton(
      strings.newElectrodesStringProperty,
      () => {
        cell.renewElectrodes();
        this.addAccessibleResponse(a11y.responses.newElectrodesStringProperty.value);
      },
      strings.newElectrodesStringProperty,
      a11y.helpText.newElectrodesStringProperty,
    );
    const equationCheckbox = checkbox(
      model.showEquationProperty,
      strings.showEquationStringProperty,
      SIDE_CONTENT_WIDTH,
    );
    const readout = new RichText("", {
      font: new PhetFont(FONT_SIZE.small),
      fill: ElectrochemistryColors.textColorProperty,
      maxWidth: SIDE_CONTENT_WIDTH,
    });
    Multilink.multilinkAny(
      [
        cell.currentProperty,
        cell.elapsedTimeProperty,
        common.currentStringProperty,
        common.timeStringProperty,
        common.ampsPatternStringProperty,
      ],
      () => {
        readout.string = `${common.currentStringProperty.value}: ${StringUtils.fillIn(
          common.ampsPatternStringProperty.value,
          { value: formatCurrent(cell.currentProperty.value) },
        )}<br>${common.timeStringProperty.value}: ${formatHours(cell.elapsedTimeProperty.value)}`;
      },
    );
    const statusText = new RichText("", {
      font: new PhetFont(FONT_SIZE.small),
      fill: ElectrochemistryColors.poorColorProperty,
      lineWrap: SIDE_CONTENT_WIDTH,
    });
    cellStatusStringProperty(cell).link((status) => {
      statusText.string = status;
    });
    const statusBox = new AlignBox(statusText, {
      alignBounds: new Bounds2(0, 0, SIDE_CONTENT_WIDTH, NERNST_SCREEN_VIEW_SETTINGS.STATUS_HEIGHT),
      xAlign: "left",
      yAlign: "top",
    });
    const circuitPanel = new ElectrochemistryPanel(
      new VBox({
        align: "left",
        spacing: NERNST_SCREEN_VIEW_SETTINGS.CIRCUIT_PANEL_SPACING,
        children: [bulbCheckbox, newElectrodesButton, equationCheckbox, readout, statusBox],
      }),
      { minWidth: SIDE_COLUMN_WIDTH, maxWidth: SIDE_COLUMN_WIDTH },
    );
    const timeControl = createTimeControl(model.timer.isPlayingProperty, model.timeSpeedProperty, () => {
      model.advance(STEP_BUTTON_DT);
      this.cellNode.step(STEP_BUTTON_DT);
    });
    const sideColumn = new VBox({
      align: "center",
      spacing: PANEL_SPACING + NERNST_SCREEN_VIEW_SETTINGS.SIDE_COLUMN_SPACING_OFFSET,
      children: [halfCellsPanel, circuitPanel, timeControl],
      right: this.layoutBounds.maxX - SCREEN_VIEW_MARGIN,
      top: SCREEN_VIEW_MARGIN,
    });

    announceCellRun(cell, this);
    cell.statusProperty.lazyLink((status) => {
      if (status === "equilibrium") {
        this.addAccessibleResponse(a11y.responses.equilibriumStringProperty.value);
      }
    });

    const resetAllButton = new ResetAllButton({
      ...FLAT_RESET_ALL_BUTTON_OPTIONS,
      listener: () => {
        model.reset();
        this.reset();
      },
      right: this.layoutBounds.maxX - SCREEN_VIEW_MARGIN,
      bottom: this.layoutBounds.maxY - SCREEN_VIEW_MARGIN,
    });

    this.children = [this.cellNode, conditionsPanel, chart, equationPanel, sideColumn, resetAllButton, listParent];
    this.addChild(
      new Node({
        pdomOrder: [
          leftMenu,
          rightMenu,
          swapButton,
          concentrationCellButton,
          leftControl,
          rightControl,
          temperatureControl,
          bulbCheckbox,
          newElectrodesButton,
          equationCheckbox,
          timeControl,
          resetAllButton,
        ],
      }),
    );
  }

  public reset(): void {
    // No view-only state beyond what the model resets.
  }

  /** Animates only while playing. A zero step still brings the drawing up to date with paused edits. */
  public override step(dt: number): void {
    this.cellNode.step(this.model.timer.isPlayingProperty.value ? dt : 0);
  }
}
