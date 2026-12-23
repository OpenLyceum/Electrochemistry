import { ELECTROLYSIS_CELL_NODE_SETTINGS } from "../../ElectrochemistryConstants.js";
/**
 * ElectrolysisCellNode.ts
 *
 * The electrolysis apparatus: a DC power supply wired to two electrodes in a beaker of
 * electrolyte. The cathode (wired to the − terminal) is on the left, the anode (+) on the right.
 *
 * What each electrode looks like depends on its product:
 *   - a plated metal grows a coat of that metal (the spoon turns silver);
 *   - a dissolving anode thins;
 *   - a gas bubbles up into an inverted, graduated collection tube (0–50 mL) over the electrode,
 *     whose wire comes in under the tube's mouth.
 * Copper(II) solutions are tinted by their concentration. Electrons move along both wires while
 * current flows: from the − terminal to the cathode, and from the anode to the + terminal.
 */

import { DerivedProperty, Multilink, type TReadOnlyProperty } from "scenerystack/axon";
import { Vector2 } from "scenerystack/dot";
import { Shape } from "scenerystack/kite";
import { StringUtils } from "scenerystack/phetcommon";
import { Circle, Color, Line, Node, Path, Rectangle, RichText, Text } from "scenerystack/scenery";
import { ArrowNode, PhetFont } from "scenerystack/scenery-phet";
import type { ElectrodeProduct, ElectrolysisSystem } from "../../common/model/ElectrolysisSystems.js";
import { disposeChildren } from "../../common/view/disposeChildren.js";
import { ElectronFlowNode, wirePath } from "../../common/view/ElectronFlowNode.js";
import { fixed, formatCurrent } from "../../common/view/formatValues.js";
import { materialColor } from "../../common/view/halfCellColors.js";
import { MeterNode } from "../../common/view/MeterNode.js";
import ElectrochemistryColors from "../../ElectrochemistryColors.js";
import {
  CURRENT_THRESHOLD,
  ELECTRODE_MASS,
  FONT_SIZE,
  FULL_BRIGHTNESS_CURRENT,
  GAS_TUBE_CAPACITY,
} from "../../ElectrochemistryConstants.js";
import { StringManager } from "../../i18n/StringManager.js";
import type { ElectrolysisModel } from "../model/ElectrolysisModel.js";

const BEAKER_LEFT: number = ELECTROLYSIS_CELL_NODE_SETTINGS.BEAKER_LEFT;
const BEAKER_RIGHT: number = ELECTROLYSIS_CELL_NODE_SETTINGS.BEAKER_RIGHT;
const BEAKER_TOP: number = ELECTROLYSIS_CELL_NODE_SETTINGS.BEAKER_TOP;
const BEAKER_BOTTOM: number = ELECTROLYSIS_CELL_NODE_SETTINGS.BEAKER_BOTTOM;
const LIQUID_TOP: number = ELECTROLYSIS_CELL_NODE_SETTINGS.LIQUID_TOP;
const CATHODE_X: number = ELECTROLYSIS_CELL_NODE_SETTINGS.CATHODE_X;
const ANODE_X: number = ELECTROLYSIS_CELL_NODE_SETTINGS.ANODE_X;
const BUS_Y: number = ELECTROLYSIS_CELL_NODE_SETTINGS.BUS_Y;
const ELECTRODE_TOP: number = ELECTROLYSIS_CELL_NODE_SETTINGS.ELECTRODE_TOP;
const ELECTRODE_BOTTOM: number = ELECTROLYSIS_CELL_NODE_SETTINGS.ELECTRODE_BOTTOM;
const PLATE_WIDTH: number = ELECTROLYSIS_CELL_NODE_SETTINGS.PLATE_WIDTH;
const TUBE_TOP: number = ELECTROLYSIS_CELL_NODE_SETTINGS.TUBE_TOP;
const TUBE_BOTTOM: number = ELECTROLYSIS_CELL_NODE_SETTINGS.TUBE_BOTTOM;
const TUBE_HALF_WIDTH: number = ELECTROLYSIS_CELL_NODE_SETTINGS.TUBE_HALF_WIDTH;
const TUBE_SCALE_LENGTH: number = ELECTROLYSIS_CELL_NODE_SETTINGS.TUBE_SCALE_LENGTH;
const GAS_PLATE_TOP: number = ELECTROLYSIS_CELL_NODE_SETTINGS.GAS_PLATE_TOP;
const GAS_PLATE_BOTTOM: number = ELECTROLYSIS_CELL_NODE_SETTINGS.GAS_PLATE_BOTTOM;
const GAS_WIRE_OFFSET: number = ELECTROLYSIS_CELL_NODE_SETTINGS.GAS_WIRE_OFFSET;
const UNDER_TUBE_Y: number = ELECTROLYSIS_CELL_NODE_SETTINGS.UNDER_TUBE_Y;
const ELECTRON_SPEED: number = ELECTROLYSIS_CELL_NODE_SETTINGS.ELECTRON_SPEED;
const BUBBLE_SPEED: number = ELECTROLYSIS_CELL_NODE_SETTINGS.BUBBLE_SPEED;
const BUBBLES_PER_TUBE: number = ELECTROLYSIS_CELL_NODE_SETTINGS.BUBBLES_PER_TUBE;

/**
 * One electrode's drawing. `gas` and `bubbles` are kept for the life of the node and moved in and
 * out of `layer`; `plate` and `coat` are made for each system and resized as the charge passes.
 */
type ElectrodeView = {
  readonly x: number;
  readonly layer: Node;
  readonly bubbles: Node;
  readonly gas: Rectangle;
  /** The metal electrode, thinning as it dissolves; null for a gas electrode or the spoon. */
  plate: Rectangle | null;
  /** Metal plated onto the electrode (or the spoon); null when nothing plates there. */
  coat: Rectangle | Path | null;
};

export class ElectrolysisCellNode extends Node {
  private readonly model: ElectrolysisModel;
  private readonly cathodeView: ElectrodeView;
  private readonly anodeView: ElectrodeView;
  private readonly wireLayer = new Node();
  private cathodeElectrons: ElectronFlowNode | null = null;
  private anodeElectrons: ElectronFlowNode | null = null;
  private readonly supply: MeterNode;
  private readonly solutionFillProperty: TReadOnlyProperty<Color>;

  public constructor(model: ElectrolysisModel, conventionalCurrentProperty: TReadOnlyProperty<boolean>) {
    super();
    this.model = model;
    const common = StringManager.getInstance().getCommonStrings();
    const strings = StringManager.getInstance().getElectrolysisStrings();

    // ── Power supply ────────────────────────────────────────────────────────────
    const voltageTextProperty = new DerivedProperty(
      [model.voltageProperty, model.powerOnProperty, common.voltsPatternStringProperty],
      (voltage, on, pattern) =>
        on
          ? StringUtils.fillIn(pattern, {
              value: fixed(voltage, ELECTROLYSIS_CELL_NODE_SETTINGS.VOLTAGE_TEXT_DECIMALS),
            })
          : "– – –",
    );
    const currentTextProperty = new DerivedProperty(
      [model.currentProperty, model.powerOnProperty, common.ampsPatternStringProperty],
      (current, on, pattern) => (on ? StringUtils.fillIn(pattern, { value: formatCurrent(current) }) : ""),
    );
    this.supply = new MeterNode({
      width: ELECTROLYSIS_CELL_NODE_SETTINGS.SUPPLY_WIDTH,
      lines: [voltageTextProperty, currentTextProperty],
      caption: strings.supplyCaptionStringProperty,
      blackLabel: "−",
      redLabel: "+",
    });
    this.supply.centerX = (CATHODE_X + ANODE_X) / 2;
    this.supply.top = 0;

    // ── Beaker and solution ─────────────────────────────────────────────────────
    const solution = new Rectangle(
      BEAKER_LEFT + 2,
      LIQUID_TOP,
      BEAKER_RIGHT - BEAKER_LEFT - 4,
      BEAKER_BOTTOM - LIQUID_TOP - 2,
    );
    const solutionFillProperty = new DerivedProperty(
      [
        model.systemProperty,
        model.cationConcentrationProperty,
        ElectrochemistryColors.waterColorProperty,
        ElectrochemistryColors.copperTintColorProperty,
      ],
      (system, concentration, water, copper) =>
        system.tint === "copper" ? Color.interpolateRGBA(water, copper, Math.min(1, concentration) ** 0.6) : water,
    );
    solution.fill = solutionFillProperty;
    this.solutionFillProperty = solutionFillProperty;
    const beaker = new Path(
      new Shape()
        .moveTo(BEAKER_LEFT, BEAKER_TOP)
        .lineTo(BEAKER_LEFT, BEAKER_BOTTOM)
        .lineTo(BEAKER_RIGHT, BEAKER_BOTTOM)
        .lineTo(BEAKER_RIGHT, BEAKER_TOP),
      {
        stroke: ElectrochemistryColors.glassColorProperty,
        lineWidth: ELECTROLYSIS_CELL_NODE_SETTINGS.BEAKER_LINE_WIDTH,
      },
    );

    const electrodeView = (x: number): ElectrodeView => ({
      x,
      layer: new Node(),
      bubbles: new Node({ pickable: false }),
      gas: new Rectangle(0, 0, 1, 1, {
        fill: ElectrochemistryColors.bubbleColorProperty,
        opacity: ELECTROLYSIS_CELL_NODE_SETTINGS.ELECTRODE_VIEW_OPACITY,
      }),
      plate: null,
      coat: null,
    });
    this.cathodeView = electrodeView(CATHODE_X);
    this.anodeView = electrodeView(ANODE_X);

    // ── Electrode labels ────────────────────────────────────────────────────────
    const roleLabel = (
      text: TReadOnlyProperty<string>,
      color: typeof ElectrochemistryColors.anodeColorProperty,
      x: number,
    ) => {
      const label = new Text(text, {
        font: new PhetFont({ size: FONT_SIZE.small, weight: "bold" }),
        fill: color,
        maxWidth: ELECTROLYSIS_CELL_NODE_SETTINGS.LABEL_MAX_WIDTH,
      });
      label.boundsProperty.link(() => {
        label.centerX = x;
        label.top = BEAKER_BOTTOM + ELECTROLYSIS_CELL_NODE_SETTINGS.ROLE_LABEL_TOP_OFFSET;
      });
      return label;
    };
    const cathodeRoleProperty = new DerivedProperty(
      [common.cathodeStringProperty, common.reductionStringProperty],
      (cathode, reduction) => `${cathode} (−) · ${reduction}`,
    );
    const anodeRoleProperty = new DerivedProperty(
      [common.anodeStringProperty, common.oxidationStringProperty],
      (anode, oxidation) => `${anode} (+) · ${oxidation}`,
    );

    // Conventional current leaves the + terminal for the anode: down the lead from the terminal.
    const red = this.supply.localToParentPoint(this.supply.redTerminal);
    const conventionalArrow = new ArrowNode(red.x + 14, red.y + 14, red.x + 14, BUS_Y - 8, {
      fill: ElectrochemistryColors.redLeadColorProperty,
      stroke: null,
      headHeight: ELECTROLYSIS_CELL_NODE_SETTINGS.CONVENTIONAL_ARROW_HEAD_HEIGHT,
      headWidth: ELECTROLYSIS_CELL_NODE_SETTINGS.CONVENTIONAL_ARROW_HEAD_WIDTH,
      tailWidth: ELECTROLYSIS_CELL_NODE_SETTINGS.CONVENTIONAL_ARROW_TAIL_WIDTH,
    });
    const conventional = new Node({
      children: [
        conventionalArrow,
        new RichText(common.conventionalCurrentStringProperty, {
          font: new PhetFont({ size: FONT_SIZE.label, weight: "bold" }),
          fill: ElectrochemistryColors.redLeadColorProperty,
          left: conventionalArrow.right + ELECTROLYSIS_CELL_NODE_SETTINGS.CONVENTIONAL_LEFT_OFFSET,
          centerY: conventionalArrow.centerY,
        }),
      ],
    });
    Multilink.multilink([conventionalCurrentProperty, model.currentProperty], (show, current) => {
      conventional.visible = show && current > 0;
    });

    this.children = [
      solution,
      this.cathodeView.layer,
      this.anodeView.layer,
      beaker,
      this.wireLayer,
      this.supply,
      conventional,
      roleLabel(cathodeRoleProperty, ElectrochemistryColors.cathodeColorProperty, CATHODE_X),
      roleLabel(anodeRoleProperty, ElectrochemistryColors.anodeColorProperty, ANODE_X),
    ];

    model.systemProperty.link((system) => this.rebuild(system));
    Multilink.multilink(
      [
        model.cathodeMassProperty,
        model.anodeMassProperty,
        model.cathodeGasVolumeProperty,
        model.anodeGasVolumeProperty,
      ],
      () => this.updateProducts(),
    );
  }

  /** Redraws electrodes, tubes and wires for a new system. */
  private rebuild(system: ElectrolysisSystem): void {
    for (const view of [this.cathodeView, this.anodeView]) {
      // The gas column and bubble group outlive the system: take them out before disposing the rest.
      for (const kept of [view.gas, view.bubbles]) {
        if (view.layer.hasChild(kept)) {
          view.layer.removeChild(kept);
        }
      }
      disposeChildren(view.layer);
      disposeChildren(view.bubbles);
      view.plate = null;
      view.coat = null;
    }
    disposeChildren(this.wireLayer);

    const black = this.supply.localToParentPoint(this.supply.blackTerminal);
    const red = this.supply.localToParentPoint(this.supply.redTerminal);
    const cathodeWire = this.wirePoints(black, CATHODE_X, system.cathodeProduct);
    const anodeWire = this.wirePoints(red, ANODE_X, system.anodeProduct).reverse();
    this.wireLayer.addChild(wirePath(cathodeWire, ELECTROLYSIS_CELL_NODE_SETTINGS.WIRE_PATH_LINE_WIDTH));
    this.wireLayer.addChild(wirePath(anodeWire, ELECTROLYSIS_CELL_NODE_SETTINGS.WIRE_PATH_LINE_WIDTH));
    this.cathodeElectrons = new ElectronFlowNode(cathodeWire);
    this.anodeElectrons = new ElectronFlowNode(anodeWire);
    this.wireLayer.addChild(this.cathodeElectrons);
    this.wireLayer.addChild(this.anodeElectrons);

    this.buildElectrode(this.cathodeView, system.cathodeProduct, system.cathodeMaterial === "steel", system);
    this.buildElectrode(this.anodeView, system.anodeProduct, false, system);
    this.updateProducts();
  }

  /** Wire from a terminal to an electrode; for a gas electrode it goes in under the tube. */
  private wirePoints(terminal: Vector2, x: number, product: ElectrodeProduct): Vector2[] {
    const side = x < (CATHODE_X + ANODE_X) / 2 ? -1 : 1;
    if (product.kind === "gas") {
      const outside = x + side * GAS_WIRE_OFFSET;
      return [
        terminal,
        new Vector2(terminal.x, BUS_Y),
        new Vector2(outside, BUS_Y),
        new Vector2(outside, UNDER_TUBE_Y),
        new Vector2(x, UNDER_TUBE_Y),
        new Vector2(x, GAS_PLATE_BOTTOM),
      ];
    }
    return [terminal, new Vector2(terminal.x, BUS_Y), new Vector2(x, BUS_Y), new Vector2(x, ELECTRODE_TOP)];
  }

  private buildElectrode(
    view: ElectrodeView,
    product: ElectrodeProduct,
    spoon: boolean,
    system: ElectrolysisSystem,
  ): void {
    const isCathode = view === this.cathodeView;
    const material = isCathode ? system.cathodeMaterial : system.anodeMaterial;
    const x = view.x;
    if (product.kind === "gas") {
      const tubeShape = new Shape()
        .moveTo(x - TUBE_HALF_WIDTH, TUBE_BOTTOM)
        .lineTo(x - TUBE_HALF_WIDTH, TUBE_TOP + TUBE_HALF_WIDTH)
        .arc(x, TUBE_TOP + TUBE_HALF_WIDTH, TUBE_HALF_WIDTH, Math.PI, 0)
        .lineTo(x + TUBE_HALF_WIDTH, TUBE_BOTTOM);
      // The tube starts full of solution; gas collects from the top down.
      const filled = new Path(tubeShape, { fill: this.solutionFillProperty });
      view.gas.fill = product.formula.startsWith("Cl")
        ? ElectrochemistryColors.chlorineColorProperty
        : ElectrochemistryColors.bubbleColorProperty;
      const ticks = new Node();
      for (let volume = 0; volume <= GAS_TUBE_CAPACITY; volume += 5) {
        const y = TUBE_TOP + (volume / GAS_TUBE_CAPACITY) * TUBE_SCALE_LENGTH;
        const major = volume % 10 === 0;
        ticks.addChild(
          new Line(x - TUBE_HALF_WIDTH, y, x - TUBE_HALF_WIDTH + (major ? 9 : 5), y, {
            stroke: ElectrochemistryColors.glassColorProperty,
            lineWidth: 1,
          }),
        );
        if (major) {
          ticks.addChild(
            new Text(String(volume), {
              font: new PhetFont(ELECTROLYSIS_CELL_NODE_SETTINGS.BUILD_ELECTRODE_FONT_SIZE),
              fill: ElectrochemistryColors.textColorProperty,
              right: x - TUBE_HALF_WIDTH - ELECTROLYSIS_CELL_NODE_SETTINGS.BUILD_ELECTRODE_RIGHT_OFFSET,
              centerY: y,
            }),
          );
        }
      }
      const formula = new RichText(`${product.formula} (mL)`, {
        font: new PhetFont(FONT_SIZE.tiny),
        fill: ElectrochemistryColors.textColorProperty,
        centerX: x,
        bottom: TUBE_TOP - ELECTROLYSIS_CELL_NODE_SETTINGS.FORMULA_BOTTOM_OFFSET,
      });
      view.layer.children = [
        filled,
        view.gas,
        new Rectangle(
          x - 9,
          GAS_PLATE_TOP,
          ELECTROLYSIS_CELL_NODE_SETTINGS.CHILDREN_WIDTH,
          GAS_PLATE_BOTTOM - GAS_PLATE_TOP,
          {
            fill: materialColor(material),
            stroke: ElectrochemistryColors.panelBorderColorProperty,
          },
        ),
        new Path(tubeShape, {
          stroke: ElectrochemistryColors.glassColorProperty,
          lineWidth: ELECTROLYSIS_CELL_NODE_SETTINGS.CHILDREN_LINE_WIDTH,
        }),
        ticks,
        formula,
      ];
      for (let i = 0; i < BUBBLES_PER_TUBE; i++) {
        view.bubbles.addChild(
          new Circle(1.5 + (i % 3), {
            stroke: ElectrochemistryColors.bubbleColorProperty,
            x:
              x +
              ((i % ELECTROLYSIS_CELL_NODE_SETTINGS.BUILD_ELECTRODE_X_FACTOR) -
                ELECTROLYSIS_CELL_NODE_SETTINGS.BUILD_ELECTRODE_X_OFFSET) *
                6,
            y: GAS_PLATE_TOP - (i * (GAS_PLATE_TOP - TUBE_TOP)) / BUBBLES_PER_TUBE,
            visible: false,
          }),
        );
      }
      // Bubbles live in the tube, above the electrolyte layer.
      view.layer.addChild(view.bubbles);
    } else if (spoon) {
      // Silver coats the spoon below the liquid line; its opacity follows the silver deposited.
      view.coat = new Path(
        new Shape()
          .rect(x - 4, LIQUID_TOP, ELECTROLYSIS_CELL_NODE_SETTINGS.COAT_WIDTH, ELECTRODE_TOP + 170 - LIQUID_TOP)
          .ellipse(
            x,
            ELECTRODE_TOP + 196,
            ELECTROLYSIS_CELL_NODE_SETTINGS.COAT_RADIUS_X,
            ELECTROLYSIS_CELL_NODE_SETTINGS.COAT_RADIUS_Y,
            0,
          ),
        { fill: ElectrochemistryColors.silverColorProperty, opacity: 0 },
      );
      view.layer.children = [
        new Rectangle(
          x - 4,
          ELECTRODE_TOP,
          ELECTROLYSIS_CELL_NODE_SETTINGS.RECTANGLE_WIDTH,
          ELECTROLYSIS_CELL_NODE_SETTINGS.CHILDREN_HEIGHT,
          ELECTROLYSIS_CELL_NODE_SETTINGS.CHILDREN_CORNER_X,
          ELECTROLYSIS_CELL_NODE_SETTINGS.CHILDREN_CORNER_Y,
          { fill: materialColor(material) },
        ),
        new Path(
          Shape.ellipse(
            x,
            ELECTRODE_TOP + 196,
            ELECTROLYSIS_CELL_NODE_SETTINGS.CHILDREN_RADIUS_X,
            ELECTROLYSIS_CELL_NODE_SETTINGS.CHILDREN_RADIUS_Y,
            0,
          ),
          { fill: materialColor(material) },
        ),
        view.coat,
      ];
    } else {
      view.plate = new Rectangle(
        x - PLATE_WIDTH / 2,
        ELECTRODE_TOP,
        PLATE_WIDTH,
        ELECTRODE_BOTTOM - ELECTRODE_TOP,
        ELECTROLYSIS_CELL_NODE_SETTINGS.PLATE_CORNER_X,
        ELECTROLYSIS_CELL_NODE_SETTINGS.PLATE_CORNER_Y,
        {
          fill: materialColor(material),
          stroke: ElectrochemistryColors.panelBorderColorProperty,
        },
      );
      view.layer.children = [view.plate];
      if (product.kind === "metal" && !product.dissolves) {
        // Plated metal: a coat on the immersed part, thicker as more is deposited.
        view.coat = new Rectangle(
          0,
          0,
          ELECTROLYSIS_CELL_NODE_SETTINGS.VIEW_WIDTH,
          ELECTROLYSIS_CELL_NODE_SETTINGS.COAT_HEIGHT,
          ELECTROLYSIS_CELL_NODE_SETTINGS.COAT_CORNER_X,
          ELECTROLYSIS_CELL_NODE_SETTINGS.COAT_CORNER_Y,
          {
            fill:
              product.formula === "Ag"
                ? ElectrochemistryColors.silverColorProperty
                : ElectrochemistryColors.copperColorProperty,
            opacity: ELECTROLYSIS_CELL_NODE_SETTINGS.COAT_OPACITY,
            visible: false,
          },
        );
        view.layer.addChild(view.coat);
      }
    }
  }

  /** Electrode thickness, plating and gas levels for the charge passed so far. */
  private updateProducts(): void {
    const system = this.model.systemProperty.value;
    for (const [view, product, material, mass, gasVolume] of [
      [
        this.cathodeView,
        system.cathodeProduct,
        system.cathodeMaterial,
        this.model.cathodeMassProperty.value,
        this.model.cathodeGasVolumeProperty.value,
      ],
      [
        this.anodeView,
        system.anodeProduct,
        system.anodeMaterial,
        this.model.anodeMassProperty.value,
        this.model.anodeGasVolumeProperty.value,
      ],
    ] as const) {
      const x = view.x;
      if (product.kind === "gas") {
        const height = (Math.min(gasVolume, GAS_TUBE_CAPACITY) / GAS_TUBE_CAPACITY) * TUBE_SCALE_LENGTH;
        view.gas.setRect(x - TUBE_HALF_WIDTH + 1, TUBE_TOP + 1, 2 * TUBE_HALF_WIDTH - 2, Math.max(0, height));
        view.gas.visible = height > 0.5;
        continue;
      }
      const gained = Math.max(0, mass - ELECTRODE_MASS);
      if (material === "steel") {
        if (view.coat) {
          view.coat.opacity = Math.min(1, gained / 0.3);
        }
        continue;
      }
      if (view.plate) {
        const width = product.dissolves ? PLATE_WIDTH * Math.sqrt(Math.max(0, mass) / ELECTRODE_MASS) : PLATE_WIDTH;
        view.plate.visible = width > 0.5;
        view.plate.setRect(x - width / 2, ELECTRODE_TOP, Math.max(width, 0.5), ELECTRODE_BOTTOM - ELECTRODE_TOP);
      }
      if (view.coat instanceof Rectangle) {
        const thickness = Math.min(8, 1 + 5 * Math.sqrt(gained));
        view.coat.visible = gained > 0;
        view.coat.setRect(
          x - PLATE_WIDTH / 2 - thickness,
          LIQUID_TOP,
          PLATE_WIDTH + 2 * thickness,
          ELECTRODE_BOTTOM - LIQUID_TOP + thickness,
        );
      }
    }
  }

  /** Moves the electrons and bubbles; with `dt` 0 (paused) only shows or hides them with the current. */
  public step(dt: number): void {
    const current = this.model.currentProperty.value;
    const flowing = current > CURRENT_THRESHOLD;
    const strength = flowing ? 0.15 + 0.85 * Math.min(1, current / FULL_BRIGHTNESS_CURRENT) : 0;
    this.cathodeElectrons?.step(dt, ELECTRON_SPEED * strength);
    this.anodeElectrons?.step(dt, ELECTRON_SPEED * strength);
    if (this.cathodeElectrons && this.anodeElectrons) {
      this.cathodeElectrons.visible = flowing;
      this.anodeElectrons.visible = flowing;
    }
    for (const [view, volume] of [
      [this.cathodeView, this.model.cathodeGasVolumeProperty.value],
      [this.anodeView, this.model.anodeGasVolumeProperty.value],
    ] as const) {
      const gasLevel = TUBE_TOP + (Math.min(volume, GAS_TUBE_CAPACITY) / GAS_TUBE_CAPACITY) * TUBE_SCALE_LENGTH;
      for (const bubble of view.bubbles.children) {
        bubble.visible = flowing && bubble.y > gasLevel;
        if (flowing) {
          bubble.y -= BUBBLE_SPEED * (ELECTROLYSIS_CELL_NODE_SETTINGS.STEP_Y_OFFSET + strength) * dt;
          if (bubble.y < gasLevel) {
            bubble.y = GAS_PLATE_TOP;
          }
        }
      }
    }
  }
}
