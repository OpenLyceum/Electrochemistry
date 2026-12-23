# Electrochemistry — Model

See the [implementation notes](implementation-notes.md) for stepping, controls and tests.

## Overview

**Galvanic Cell** relates the meter sign to electrode choice, electron flow and changes in
mass as a bulb drains the cell. **Nernst** plots voltage against log₁₀ Q and compares the
chosen reaction with equilibrium. **Electrolysis** uses an external supply to plate metal
or collect gases and relates the products to the charge passed.

| Screen | Initial conditions | Controls and time scale |
|---|---|---|
| Galvanic Cell | Zn left, Cu right, both 1 M, 25 °C, bridge in, circuit open | Choose half-cells, bridge and switch. Slow by default. |
| Nernst | Same initial cell | 10⁻⁴–2 M logarithmic sliders, 0–100 °C, swap or build Cu at 0.010 M and 1 M. Fast by default. |
| Electrolysis | Copper plating, 3 V, power off | Supply 0–6 V, normal speed by default |

## Half-cells and standard potentials

Each half-cell is one reduction half-reaction ν Ox(aq) + n e⁻ → Red with its standard reduction
potential at 25 °C, from the CRC Handbook's *Electrochemical Series* (also in OpenStax
*Chemistry 2e*, Appendix L):

| Half-cell | Half-reaction | E° (V) | n | ν |
|---|---|---|---|---|
| Magnesium | Mg²⁺ + 2e⁻ → Mg | −2.372 | 2 | 1 |
| Aluminum | Al³⁺ + 3e⁻ → Al | −1.662 | 3 | 1 |
| Zinc | Zn²⁺ + 2e⁻ → Zn | −0.7618 | 2 | 1 |
| Iron | Fe²⁺ + 2e⁻ → Fe | −0.447 | 2 | 1 |
| Nickel | Ni²⁺ + 2e⁻ → Ni | −0.257 | 2 | 1 |
| Lead | Pb²⁺ + 2e⁻ → Pb | −0.1262 | 2 | 1 |
| Hydrogen (SHE) | 2H⁺ + 2e⁻ → H₂ | 0 | 2 | 2 |
| Copper | Cu²⁺ + 2e⁻ → Cu | +0.3419 | 2 | 1 |
| Silver | Ag⁺ + e⁻ → Ag | +0.7996 | 1 | 1 |

## Cell potential and the Nernst equation

Each electrode's potential is

  E = E° + (ν RT / nF) ln[Ox]

and the cell potential is E_cell = E_cathode − E_anode. For the overall reaction with
n = lcm(n_cathode, n_anode) electrons,

  E = E° − (RT / nF) ln Q,  Q = [Ox_anode]^(ν_a n / n_a) / [Ox_cathode]^(ν_c n / n_c)

which is the same thing (tested). At 25 °C the slope of E against log₁₀ Q is −0.05916 V / n per decade of Q. Then

  ΔG = −nFE / 1000 (kJ per mole of reaction as written),  log₁₀ K = nFE° / (ln(10) RT).

Constants: F = 96 485.332 12 C/mol and R = 8.314 462 618 J/(mol·K) (CODATA 2018).

Worked values the tests check: Daniell E° = 0.3419 − (−0.7618) ≈ 1.104 V, ΔG° ≈ −213 kJ/mol,
log₁₀ K ≈ 37.3. [Cu²⁺] = 0.010 M with [Zn²⁺] = 1 M gives E = 1.1037 − 0.02958 × 2 ≈ 1.045 V; a copper
concentration cell 0.010 M | 1.0 M gives about 0.0592 V.

The hydrogen concentration-cell reaction is written as 2H⁺(aq, right) → 2H⁺(aq, left),
consistent with n = 2 and Q = [H⁺]left²/[H⁺]right². At 0.010 M | 1.0 M and 25 °C,
E = 0.1183 V and ΔG = −22.8 kJ per mole of that two-proton transfer.

### Sign conventions on screen

- The voltmeter's black (COM) lead is on the left electrode and its red lead on the right, so it
  reads E_right − E_left. It reads 0 with the salt bridge out (open circuit).
- On the Galvanic Cell screen the anode and cathode follow the sign of that potential, so the
  reactions always describe what actually happens.
- On the Nernst screen the reaction is written with the left electrode as the anode. E, Q and ΔG
  are for the reaction as written, so E < 0 (Q > K) means the reverse reaction is spontaneous.

## Running the cell down

With the bulb connected and the salt bridge in, current flows:

  I = |E| / (R + R_MT / [Ox]_cathode),  R = 1 Ω,  R_MT = 0.2 Ω·M

Here I is the magnitude. The model uses the sign of E_right − E_left to choose the direction.
The second resistance grows as the cathode ion is depleted. Each beaker holds 100 mL and
each metal strip starts at 10 g. Passing charge I Δt transfers I Δt / F mol electrons.
Per mole of electrons each side consumes or supplies νᵢ/nᵢ mol ions and, for a metal,
1/nᵢ mol metal. Platinum in the hydrogen half-cell is inert.

The Daniell cell can still show a substantial voltage when current becomes negligible.
Its very large K would require a much smaller Cu²⁺ concentration than the numerical floor
of 10⁻¹⁵ M. In a concentration cell the two concentrations can approach equality and the
voltage approaches zero; within 0.1 mV of zero the model calls it equilibrium and passes no
current. It also stops transferring charge below 1 µA or at anode exhaustion. A running cell can move beyond the concentration slider range.

Slow, normal and fast represent 10 min, 1 h and 10 h of cell time per second.

## Electrolysis

A DC supply at voltage V drives a current only above the decomposition voltage E_min:

  I = (V − E_min) / (R + R_MT / [Cu²⁺])  for V > E_min, else 0

| Cell | Cathode | Anode | Standard E_min (V) | R (Ω) |
|---|---|---|---|---|
| Copper plating, CuSO₄ 0.50 M, Cu electrodes | Cu²⁺ + 2e⁻ → Cu | Cu → Cu²⁺ + 2e⁻ | 0 | 2 |
| Silver plating, AgNO₃ 0.10 M, Ag anode, steel spoon | Ag⁺ + e⁻ → Ag | Ag → Ag⁺ + e⁻ | 0 | 2 |
| CuCl₂ 0.50 M, graphite | Cu²⁺ + 2e⁻ → Cu | 2Cl⁻ → Cl₂ + 2e⁻ | 1.358 − 0.3419 = 1.0161 | 2 |
| Water, Na₂SO₄ 0.50 M, platinum | 4H₂O + 4e⁻ → 2H₂ + 4OH⁻ | 2H₂O → O₂ + 4H⁺ + 4e⁻ | 1.229 | 10 |

Only CuCl₂ uses the mass-transport resistance. With c = [Cu²⁺] in M and [Cl⁻] = 2c,
E_min = 1.0161 V − (RT / 2F) ln(c(2c)²), about 1.025 V initially. Consuming Cu²⁺
in 100 mL raises this threshold. In plating the dissolving anode replaces the ions and the
solution stays at its starting concentration. For plating and water the denominator is R alone.

Faraday's law gives charge Q = ∫I dt and product amount Q/(zF) mol for z electrons per
atom or molecule. At 2.00 A for 30 min the copper deposit is 1.19 g. The gas calculation
uses RT/P ≈ 24.47 L/mol at 25 °C and 1 atm. Although 500 C would produce 63.4 mL H₂
and 31.7 mL O₂, the apparatus stops at the first full 50 mL tube, giving 50 mL H₂ and
25 mL O₂. A plating run ends when the anode dissolves.

Time is scaled: 10 s, 1 min or 10 min of run time per second of real time.

## Simplifications and assumptions

Ion activities equal numerical molarities, solids have unit activity and gases are at
1 atm. Standard potentials are independent of temperature. The meter shows the Nernst
difference even under load, with zero assigned when the bridge is out. The model omits
overpotentials, competing electrode reactions, Mg reacting with water and Al passivation.
Resistances describe the simulation circuit.

## References

- *CRC Handbook of Chemistry and Physics*, “Electrochemical Series”, for reduction potentials,
  including Cl₂/Cl⁻ and O₂/H₂O. See also OpenStax *Chemistry 2e*, Appendix L.
- IUPAC 2021 standard atomic weights for electrode molar masses. The gas constant and
  Faraday constant use the CODATA 2018 values.

The tables were added on 2026-10-29. To refresh them, check `HalfCells.ts` and
`ElectrolysisSystems.ts` together. Copper's potential enters the CuCl₂ threshold, and
both tables carry copper and silver masses. Recalculate the voltage and deposit examples.
