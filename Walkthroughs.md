# Walkthroughs

Each walkthrough builds one of PyPSA's examples in the Composer UI from an empty project,
runs it, and checks the answer against PyPSA.

Built with dmg/20261108 (455f4f3f6): #1586, #1587, #1617, #1642–#1649

| Walkthrough | Models | Matches PyPSA |
|---|---|---|
| [Quickstart 1](Walkthrough-PyPSA-Quickstart-1) | Two-zone market with a congested line and quadratic costs | Yes: objective 39,450, prices 19.00009 / 35.00011, rent 6,400.008 |
| [Quickstart 2](Walkthrough-PyPSA-Quickstart-2) | Three-zone market with linear power flow | Optimisation yes: objective 2,835. AC power flow cannot be done |
| [Quickstart 3](Walkthrough-PyPSA-Quickstart-3) | Solar and battery sizing for a data centre over 8,760 hours | Yes: solar 709.685014 MW, battery 342.58008 MW; objective within 15 EUR |

Every step was done in the UI. Nothing was imported as a `.nc` file and no API call was
used.

## All findings

Ranked by how much each one blocks a user. Q1, Q2 and Q3 name the walkthroughs that hit
it.

### Blocks or changes the answer

| # | Finding | Kind | Hit in |
|---|---|---|---|
| 1 | No AC power flow: no losses, no reactive power, no voltage magnitude; P0 + P1 = 0 on every line | Missing feature | Q2 |
| 2 | **Create network** is off screen after a CSV time axis is read: the dialog is 1,007 px tall in a 900 px window and does not scroll. Only Enter in Name submits it | Hard to do | Q3 |
| 3 | **Add series** is disabled for a component that is only in the draft, with no reason shown. You must save a version first | Hard to do | Q3 |
| 4 | A capital cost with several parts (inverter per kW, storage per kWh × Max Hours, different lifetimes) cannot be entered; the calculator takes one overnight cost and one lifetime | Missing feature | Q3 |
| 5 | The cost calculator rounds what it writes (28381 for 28,380.98; 54633.4 for 54,633.39), which moves the objective by 15 EUR | Hard to do | Q3 |

### Slows every build

| # | Finding | Kind | Hit in |
|---|---|---|---|
| 6 | **Add component** is only on the network page, and **Add to draft** moves you to that type's grid. Each new type needs the breadcrumb first | Hard to do | Q1, Q2, Q3 |
| 7 | Output columns such as P, P0 and P1 sit after every input column; at 1440 px you scroll sideways to read dispatch and flows | Hard to do | Q1, Q2, Q3 |
| 8 | The network page and the sidebar ignore the draft: "No components yet." and counts of 0 with 7 or 8 unsaved changes | Hard to do | Q1, Q2, Q3 |
| 9 | A CSV series load saves its own version at once, outside the draft; components go through the draft | Hard to do | Q3 |
| 10 | Output series (dispatch, state of charge) are not in the Series page's Attribute list; they open only from a chip in the grid | Hard to do | Q3 |
| 11 | Rows with different values need one sheet each; "Separate values" in a multi-name sheet helps only within one type | Hard to do | Q2 |
| 12 | Component import review lists names only, not the values it will write | Hard to do | Q2 |
| 13 | Marginal Cost Quadratic is under "Show all 45 fields", and its unit reads currency/MWh rather than currency/MWh² | Hard to do | Q1 |

### Confusing, but you get there

| # | Finding | Kind | Hit in |
|---|---|---|---|
| 14 | The run log shows PyPSA advice the UI cannot act on: "Run n.sanitize()", undefined carriers, "lines have zero r" | Hard to do | Q1, Q2 |
| 15 | A custom statistic's unit is rescaled: `currency` became `k currency` and 6,400 shows as 6.400008 | Hard to do | Q1 |
| 16 | Built-in statistics: headings are attribute names (`optimal_capacity`, `supply`); units jump between GW and MW by size; capex, opex and revenue are past the right edge at 1440 px | Hard to do | Q1, Q3 |
| 17 | The calculator takes the discount rate in %, the Discount Rate field in per unit; Overnight Cost and Discount Rate show "default NaN" | Hard to do | Q1, Q3 |
| 18 | The series table prints full float precision (25.483073507895668) while grids round | Hard to do | Q3 |
| 19 | The run dialog says "The solver linopy hands the model to." | Hard to do | Q1, Q2, Q3 |

### Missing, with a workaround or of low weight

| # | Finding | Kind | Hit in |
|---|---|---|---|
| 20 | No view of the optimisation model (upstream prints `n.model` and `Bus-nodal_balance`) | Missing feature | Q2 |
| 21 | No energy balance chart across components; charts show one attribute at a time | Missing feature | Q3 |
| 22 | No export of the whole network to a file (upstream writes `.xlsx` and `.nc`); export is per component type as CSV | Missing feature | Q3 |
| 23 | No built-in congestion rent or line loading statistic; a custom statistic does it | Missing feature | Q1 |
| 24 | V Ang is shown in radians only; upstream shows degrees | Missing feature | Q2 |

## What worked well

- The custom statistic editor previews the value for the latest run as you type.
- **Add another name** adds several components of one type in one sheet.
- The time axis can be read straight from the series CSV.
- The cost calculator turns overnight cost, rate and lifetime into an annuity, as
  PyPSA's `annuity()` does.
