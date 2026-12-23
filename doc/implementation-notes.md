# Electrochemistry — Implementation Notes

See the [model](model.md) for the half-reactions, sign conventions and units.

## Architecture

`GalvanicCellModel` and `NernstModel` each construct an independent `ElectrochemicalCell`.
Their views share `GalvanicCellNode`. Each `HalfCellState` owns the selected couple, ion
concentration and electrode mass. Changing a couple refreshes that beaker and restarts
the cell's elapsed time and charge. Swap saves both concentrations and masses before
changing the couples, then restores them on opposite sides. The concentration-cell preset
deliberately refreshes both electrodes. New Electrodes restores the masses and keeps both solutions.

`ElectrolysisModel` has its own clock and supply. It derives products and completion from
charge and the selected entry in `ElectrolysisSystems.ts`. All three screens can show
conventional current alongside electron flow via `?conventionalCurrent=true` (off by default).

## Key design decisions

- **Keep left and right fixed.** `Nernst.ts` supports both the difference of electrode
  potentials and the balanced overall quotient. Nernst always writes oxidation on the left,
  even when the sign of the voltage makes that side the physical cathode.
- **Derive current immediately.** Paused edits to temperature, concentration, bridge or circuit
  can change current and polarity. Only a time step should change the accumulated charge.
- **Preserve the beaker value.** `NernstModel` pins just the slider thumb when concentration
  leaves the track. A keyboard step adds its log increment to the true log concentration.
  During thumb or track interaction, `NernstScreenView` sets `concentrationSliderHeld` so
  the chosen track value is absolute. Suppress feedback from programmatic pinning.
- **Keep K logarithmic.** `fromLog` formats the number without constructing the full power.
  `NernstChartNode` expands the axis for equilibrium only if |log₁₀ K| ≤ 60. The off-chart
  label depends on whether the resulting axis actually contains the point.

## Depletion and endpoints

`ElectrochemicalCell.step` limits the ion change to 2% per substep, using at least 10⁻⁶ mol
as the reference amount on the producing side. Cap the step at anode exhaustion and set
its remaining mass exactly to zero. Within 0.1 mV of E = 0 the current is zero, and `statusProperty`
reports equilibrium. Below 1 µA, elapsed time advances without charge.
Both integrators cap work at 400 substeps and discard any leftover duration at that cap.

`ElectrolysisModel.advance` limits CuCl₂ depletion similarly. It lands on `chargeToFinish`
exactly so `finishedProperty` never depends on a rounded residual mass. On a spoon or graphite
`reportedElectrodeMass` reports only the deposit. A copper electrode retains its own mass in
the readout. When `ElectrolysisCellNode` replaces electrodes, detach the reusable gas and
bubble nodes before disposing the old layer contents.

## Accessibility

Both the visible and spoken concentration follow the beaker even with a pinned thumb.
Keep the ion coefficient in concentration-cell text, especially the two protons in a
hydrogen transfer. `supplyAnnouncement` gives a completed run precedence over the
below-threshold message when power is switched back on.

## Testing

- `tests/common/Nernst.test.ts` checks mixed electron counts, hydrogen stoichiometry and
  the Daniell slope and energetics. `tests/common/ElectrochemicalCell.test.ts` checks
  charge balance, lead exhaustion and edits while paused.
- `tests/nernst/NernstModel.test.ts` distinguishes swap from refresh and relative from
  absolute slider edits. `tests/browser/review-regressions.spec.ts` exercises native
  edits, hydrogen text in each locale and power toggles after completion.
- `tests/common/Electrolysis.test.ts` checks deposit mass, gas volumes, cutoffs and CuCl₂
  depletion. `tests/electrolysis/ElectrolysisCellNode.test.ts` switches between gas and
  plating systems to catch double disposal.
- `tests/screenViews.test.ts` builds the three screen views to check paused animation,
  announcements and the small-current readout.
