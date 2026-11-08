# Walkthroughs

Each walkthrough builds one of PyPSA's examples in the Composer UI from an empty project,
runs it, and checks the answer against PyPSA.

Built with dmg/20261108 (455f4f3f6): #1586, #1587, #1617, #1642–#1649

| Walkthrough | Models | Matches PyPSA |
|---|---|---|
| [Quickstart 1](Walkthrough-PyPSA-Quickstart-1) | Two-zone market with a congested line and quadratic costs | Yes: objective 39,450, prices 19.00009 / 35.00011, rent 6,400.008 |
| [Quickstart 2](Walkthrough-PyPSA-Quickstart-2) | Three-zone market with linear power flow | Optimisation yes: objective 2,835. AC power flow cannot be done |
| [Quickstart 3](Walkthrough-PyPSA-Quickstart-3) | Solar and battery sizing for a data centre over 8,760 hours | Yes: solar 709.685014 MW, battery 342.58008 MW; objective within 15 EUR |
| [Capacity expansion, single node](Walkthrough-PyPSA-Capacity-Expansion-Single-Node) | Wind, solar, battery and hydrogen for one node over 2,920 3-hour timesteps | Only with a hand rescaling: objective 10,132,586,933.38, every capacity to the digit. As written: 7,859,735,241.62, 22% low |
| [Capacity expansion, three nodes](Walkthrough-PyPSA-Capacity-Expansion-Three-Nodes) | Three Australian regions in three stages: renewables, storage, HVDC | Only with the same rescaling: 31,635,086,948.61 / 14,034,045,471.28 / 12,984,993,665.65, every capacity and dual |

Every step was done in the UI. Nothing was imported as a `.nc` file and no API call was
used. For the capacity expansion pages, the upstream series files were cut to every third
row (and one had its two header rows merged) in a scratch script before upload; the pages
say why.

## All findings

Ranked by how much each one blocks a user. Q1, Q2 and Q3 name the quickstarts; C1 is
capacity expansion on a single node and C3 on three nodes.

### Blocks or changes the answer

| # | Finding | Kind | Hit in |
|---|---|---|---|
| 1 | No snapshot weighting. The time axis reads "Every 3 hours" but every timestep counts 1 hour, and the run succeeds with a wrong answer and no warning (C1: 7.86e9 against 10.13e9, turbine 2,826 MW against 9,693 MW). The workaround rescales each cost type by its own factor, then store sizes, prices and energies back | Missing feature | C1, C3 |
| 2 | No AC power flow: no losses, no reactive power, no voltage magnitude; P0 + P1 = 0 on every line | Missing feature | Q2 |
| 3 | A series finer than the time axis is averaged over each timestep, with no option to take the value at the timestep. Upstream samples every third hour, so the upstream hourly files give different inputs | Hard to do | C3 |
| 4 | **Create network** is off screen after a CSV time axis is read: the dialog is taller than a 900 px window and does not scroll. Only Enter in Name submits it | Hard to do | Q3, C1, C3 |
| 5 | **Add series** is disabled for a component that is only in the draft, with no reason shown. You must save a version first | Hard to do | Q3, C1, C3 |
| 6 | A capital cost with several parts cannot be entered: the calculator takes one overnight cost and one lifetime, and no fixed operating cost (FOM). Upstream's `(annuity + FOM) × investment` and the battery's inverter plus storage are worked out by hand | Missing feature | Q3, C1 |
| 7 | The cost calculator rounds what it writes (28381 for 28,380.98; 54633.4 for 54,633.39), which moves the objective by 15 EUR | Hard to do | Q3 |

### Slows every build

| # | Finding | Kind | Hit in |
|---|---|---|---|
| 8 | A CSV with two header rows (region, then technology) does not import: "0 of 6 columns matched". The file must be rewritten | Hard to do | C3 |
| 9 | A constraint covers one pair of components. Upstream's one charger-ratio constraint becomes one per region, with the name typed into each | Missing feature | C3 |
| 10 | The draft is kept in the browser's storage. A fresh browser shows no draft and no warning; a 24-row draft was lost | Hard to do | C3 |
| 11 | **Add component** is only on the network page, and **Add to draft** moves you to that type's grid. Each new type needs the breadcrumb first | Hard to do | Q1, Q2, Q3, C1 |
| 12 | Output columns such as P, P0 and P1 sit after every input column; at 1440 px you scroll sideways to read dispatch and flows | Hard to do | Q1, Q2, Q3 |
| 13 | The network page and the sidebar ignore the draft: "No components yet." and counts of 0 with 7 to 19 unsaved changes | Hard to do | Q1, Q2, Q3, C1 |
| 14 | Several edits save a version at once, outside the draft: a CSV series load or sheet import, each constraint ("replace constraints") and each custom statistic ("replace derived values"). Components go through the draft | Hard to do | Q3, C1, C3 |
| 15 | Output series (dispatch, state of charge) are not in the Series page's Attribute list; they open only from a chip in the grid | Hard to do | Q3 |
| 16 | Rows with different values need one sheet each; "Separate values" in a multi-name sheet helps only within one type. Component import is the way round it | Hard to do | Q2, C1 |
| 17 | Component import review lists names only, not the values it will write | Hard to do | Q2, C1, C3 |
| 18 | Double-click on a series-capable number cell opens the series panel, because **Add series** fills its right half. Click and press Enter to edit | Hard to do | C1 |
| 19 | Marginal Cost Quadratic is under "Show all 45 fields", and its unit reads currency/MWh rather than currency/MWh² | Hard to do | Q1 |

### Confusing, but you get there

| # | Finding | Kind | Hit in |
|---|---|---|---|
| 20 | The run log shows PyPSA messages the UI contradicts or cannot act on: "Run n.sanitize()", undefined carriers, "lines have zero r", constraint duals "were not assigned to the network" | Hard to do | Q1, Q2, C3 |
| 21 | Built-in statistics: headings are attribute names (`optimal_capacity`, `supply`); units jump between GW and MW, G and M by size; capex, opex and revenue are past the right edge at 1440 px; a Store's optimal_capacity reads "—" | Hard to do | Q1, Q3, C1, C3 |
| 22 | A custom statistic's unit is rescaled: `currency` became `k currency` and 6,400 shows as 6.400008 | Hard to do | Q1 |
| 23 | The calculator takes the discount rate in %, the Discount Rate field in per unit; Overnight Cost and Discount Rate show "default NaN" | Hard to do | Q1, Q3, C1 |
| 24 | Series chart y-axis labels lose their leading digits above 100,000 ("00,000") | Hard to do | C1 |
| 25 | Constraint cards wrap the expression into a narrow column; two lines become nine | Hard to do | C3 |
| 26 | The Series page opens on q_set for loads, not p_set | Hard to do | C3 |
| 27 | The series table prints full float precision (25.483073507895668) while grids round | Hard to do | Q3, C1, C3 |
| 28 | The run dialog says "The solver linopy hands the model to." | Hard to do | Q1, Q2, Q3, C1, C3 |

### Missing, with a workaround or of low weight

| # | Finding | Kind | Hit in |
|---|---|---|---|
| 29 | No energy balance chart, and no sum of one attribute across components over time (upstream's total hydrogen level) | Missing feature | Q3, C1, C3 |
| 30 | No rolling mean or resampling in series charts; upstream's weekly mean of HVDC flow shows the season | Missing feature | C3 |
| 31 | No view of the optimisation model (upstream prints `n.model` and `Bus-nodal_balance`) | Missing feature | Q2 |
| 32 | No export of the whole network to a file (upstream writes `.xlsx` and `.nc`); export is per component type as CSV | Missing feature | Q3 |
| 33 | No map, though buses carry x and y; upstream draws balances and prices on one | Missing feature | C3 |
| 34 | No built-in congestion rent or line loading statistic; a custom statistic does it | Missing feature | Q1 |
| 35 | V Ang is shown in radians only; upstream shows degrees | Missing feature | Q2 |

## What worked well

- The custom statistic editor previews the value for the latest run as you type.
- **Add another name** adds several components of one type in one sheet.
- The time axis can be read straight from the series CSV.
- The cost calculator turns overnight cost, rate and lifetime into an annuity, as
  PyPSA's `annuity()` does.
- Component import adds 12 links or 9 generators with different values in one step, and
  carriers with their colours.
- **Import a sheet** matches CSV columns to components by name and loads 6 series at once.
- The constraint editor shows what each side matches ("1 component") as you type, and
  each constraint card shows its dual after the run.
- With the rescaling, three solves on a growing network match PyPSA to 1e-15, duals
  included.
