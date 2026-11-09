# Walkthroughs

Each walkthrough builds one of PyPSA's examples in the Composer UI from an empty project,
runs it, and checks the answer against PyPSA.

| Walkthrough | Models | Matches PyPSA | Built with |
|---|---|---|---|
| [Quickstart 1](Walkthrough-PyPSA-Quickstart-1) | Two-zone market with a congested line and quadratic costs | Yes: objective 39,450, prices 19.00009 / 35.00011, rent 6,400.008 | [76e2c6f2c](https://github.com/transition-zero/tz-ps-composer/commit/76e2c6f2ca1d8e952d982404d0a4331d741bbb6a), 9 Nov 2026 |
| [Quickstart 2](Walkthrough-PyPSA-Quickstart-2) | Three-zone market with linear power flow | Optimisation yes: objective 2,835. AC power flow cannot be done | dmg/20261108 (455f4f3f6), 8 Nov 2026 |
| [Quickstart 3](Walkthrough-PyPSA-Quickstart-3) | Solar and battery sizing for a data centre over 8,760 hours | Yes: solar 709.685014 MW, battery 342.58008 MW; objective within 15 EUR | dmg/20261108 (455f4f3f6), 8 Nov 2026 |
| [Capacity expansion, single node](Walkthrough-PyPSA-Capacity-Expansion-Single-Node) | Wind, solar, battery and hydrogen for one node over 2,920 3-hour timesteps | Only with a hand rescaling: objective 10,132,586,933.38, every capacity to the digit. As written: 7,859,735,241.62, 22% low | dmg/20261108 (455f4f3f6), 8 Nov 2026 |
| [Capacity expansion, three nodes](Walkthrough-PyPSA-Capacity-Expansion-Three-Nodes) | Three Australian regions in three stages: renewables, storage, HVDC | Only with the same rescaling: 31,635,086,948.61 / 14,034,045,471.28 / 12,984,993,665.65, every capacity and dual | dmg/20261108 (455f4f3f6), 8 Nov 2026 |
| [Unit commitment](Walkthrough-PyPSA-Unit-Commitment) | Coal and gas on one bus under part load, up and down times, start-up and shut-down costs and ramp limits, in 9 cases | Yes, all 9: objectives 356,000 / 306,150 / 486,000 / 491,025 / 40 / 950,000 / 1,675,000 / 1,149,000 / 2,227,450, every status series. The rolling horizon is solved as one window | dmg/20261108 (455f4f3f6), 8 Nov 2026 |

Every step was done in the UI. Nothing was imported as a `.nc` file and no API call was
used. For the capacity expansion pages, the upstream series files were cut to every third
row (and one had its two header rows merged) in a scratch script before upload; the pages
say why. For unit commitment, each demand series was written as a small CSV file,
because a series cannot be typed in.

## Findings

Each finding is a GitHub issue labelled `walkthrough`. Open issues come first, then those
hit in more walkthroughs.

| Issue | Finding | Kind | State | Hit in |
|---|---|---|---|---|
| [#1710](https://github.com/transition-zero/tz-ps-composer/issues/1710) | Marginal Cost Quadratic is only under Show all fields in the Add generator sheet | Hard to do | open | Quickstart 1 |
| [#1711](https://github.com/transition-zero/tz-ps-composer/issues/1711) | A long unit is cut off in the Add sheet: Marginal Cost Quadratic reads currency/MW… | Bug | open | Quickstart 1 |
| [#1712](https://github.com/transition-zero/tz-ps-composer/issues/1712) | History shows a raw request id (request urn:uuid:…) under a version with no description | Bug | open | Quickstart 1 |
| [#1713](https://github.com/transition-zero/tz-ps-composer/issues/1713) | Dispatch and flow (P, P0, P1) are off screen even with Columns → Outputs only | Hard to do | open | Quickstart 1 |
| [#1714](https://github.com/transition-zero/tz-ps-composer/issues/1714) | No built-in congestion rent or line loading statistic | Missing feature | open | Quickstart 1 |

## Findings not yet filed

Found on 8 Nov 2026 with dmg/20261108 (455f4f3f6), before findings became issues. A
walkthrough's refresh files the ones it still hits and takes its name out of "Hit in".
Q2 and Q3 name the quickstarts; C1 is capacity expansion on a single node and C3 on three
nodes; UC is unit commitment.

### Blocks or changes the answer

| # | Finding | Kind | Hit in |
|---|---|---|---|
| 1 | No snapshot weighting. The time axis reads "Every 3 hours" but every timestep counts 1 hour, and the run succeeds with a wrong answer and no warning (C1: 7.86e9 against 10.13e9, turbine 2,826 MW against 9,693 MW). The workaround rescales each cost type by its own factor, then store sizes, prices and energies back | Missing feature | C1, C3 |
| 2 | No AC power flow: no losses, no reactive power, no voltage magnitude; P0 + P1 = 0 on every line | Missing feature | Q2 |
| 3 | No rolling horizon. Upstream solves in overlapping windows, each from the last one's state; the UI solves the whole time axis at once. The 30-timestep case costs the same either way; a year of hourly commitment may not solve at all | Missing feature | UC |
| 4 | A series finer than the time axis is averaged over each timestep, with no option to take the value at the timestep. Upstream samples every third hour, so the upstream hourly files give different inputs | Hard to do | C3 |
| 5 | **Create network** is off screen after a CSV time axis is read: the dialog is taller than a 900 px window and does not scroll. Only Enter in Name submits it | Hard to do | Q3, C1, C3 |
| 6 | **Add series** is disabled for a component that is only in the draft, with no reason shown. You must save a version first | Hard to do | Q3, C1, C3 |
| 7 | A capital cost with several parts cannot be entered: the calculator takes one overnight cost and one lifetime, and no fixed operating cost (FOM). Upstream's `(annuity + FOM) × investment` and the battery's inverter plus storage are worked out by hand | Missing feature | Q3, C1 |
| 8 | The cost calculator rounds what it writes (28381 for 28,380.98; 54633.4 for 54,633.39), which moves the objective by 15 EUR | Hard to do | Q3 |

### Slows every build

| # | Finding | Kind | Hit in |
|---|---|---|---|
| 9 | A series cannot be typed in. "No series held" offers only **Load from CSV** and **Copy from another series**, so a 4-value demand needs a file. Once a series exists, its panel can be edited | Hard to do | UC |
| 10 | **Run…** is greyed out on a solved version ("This version is already solved.", in a tooltip only). To try another MIP gap or **Linearized unit commitment**, copy or change the network first | Hard to do | UC |
| 11 | A CSV with two header rows (region, then technology) does not import: "0 of 6 columns matched". The file must be rewritten | Hard to do | C3 |
| 12 | A constraint covers one pair of components. Upstream's one charger-ratio constraint becomes one per region, with the name typed into each | Missing feature | C3 |
| 13 | The draft is kept in the browser's storage, and so is the series draft. A fresh browser shows no draft and no warning; a 24-row draft and an edited series were lost | Hard to do | C3, UC |
| 14 | **Add component** is only on the network page, and **Add to draft** moves you to that type's grid. Each new type needs the breadcrumb first | Hard to do | Q2, Q3, C1, UC |
| 15 | Output columns such as P, P0 and P1 sit after every input column; at 1440 px you scroll sideways to read dispatch and flows. The commitment outputs Status, Start Up and Shut Down are off in **Columns** altogether, and each is a "Series · 4" chip to open | Hard to do | Q2, Q3, UC |
| 16 | The network page and the sidebar ignore the draft: "No components yet." and counts of 0 with 4 to 19 unsaved changes | Hard to do | Q2, Q3, C1, UC |
| 17 | Several edits save a version at once, outside the draft: a CSV series load or sheet import, each constraint ("replace constraints") and each custom statistic ("replace derived values"). Components go through the draft | Hard to do | Q3, C1, C3, UC |
| 18 | Output series (dispatch, state of charge) are not in the Series page's Attribute list; they open only from a chip in the grid | Hard to do | Q3 |
| 19 | Rows with different values need one sheet each; "Separate values" in a multi-name sheet helps only within one type. Component import is the way round it | Hard to do | Q2, C1 |
| 20 | Component import review lists names only, not the values it will write | Hard to do | Q2, C1, C3 |
| 21 | Double-click on a series-capable number cell opens the series panel, because **Add series** fills its right half. Click and press Enter to edit | Hard to do | C1 |
| 22 | Fields a case depends on are under "Show all 45 fields": Marginal Cost Quadratic (whose unit reads currency/MWh rather than currency/MWh²), Committable and every unit commitment field, and Ramp Limit Up and Down | Hard to do | UC |

### Confusing, but you get there

| # | Finding | Kind | Hit in |
|---|---|---|---|
| 23 | Start Up and Shut Down are events only when they carry a cost. With none, coal reads start_up 0, 1, 1, 1 while it never starts. PyPSA does the same; the UI gives no note, and a statistic that counts them is wrong | Hard to do | UC |
| 24 | The run log shows PyPSA messages the UI contradicts or cannot act on: "Run n.sanitize()", undefined carriers, "lines have zero r", constraint duals "were not assigned to the network" | Hard to do | Q2, C3 |
| 25 | Built-in statistics: headings are attribute names (`optimal_capacity`, `supply`); units jump between GW and MW, G and M by size; capex, opex and revenue are past the right edge at 1440 px; a Store's optimal_capacity reads "—" | Hard to do | Q3, C1, C3, UC |
| 26 | The sidebar cuts network names to about ten characters: three networks read "Minimum …", two "Ramp limit…" | Hard to do | UC |
| 28 | The calculator takes the discount rate in %, the Discount Rate field in per unit; Overnight Cost and Discount Rate show "default NaN" | Hard to do | Q3, C1 |
| 29 | Series charts: y-axis labels lose their leading digits above 100,000 ("00,000"); points are joined by slopes, so a 0/1 status reads as a ramp, with 15-minute ticks for hourly data | Hard to do | C1, UC |
| 30 | Constraint cards wrap the expression into a narrow column; two lines become nine | Hard to do | C3 |
| 31 | The Series page opens on q_set for loads, not p_set | Hard to do | C3 |
| 32 | The series table prints full float precision (25.483073507895668) while grids round | Hard to do | Q3, C1, C3 |
| 33 | The run dialog says "The solver linopy hands the model to." | Hard to do | Q2, Q3, C1, C3, UC |
| 34 | Min Up Time, Min Down Time, Up Time Before and Down Time Before are in "snapshots", where the rest of the UI says timesteps | Hard to do | UC |

### Missing, with a workaround or of low weight

| # | Finding | Kind | Hit in |
|---|---|---|---|
| 35 | No energy balance chart, and no sum of one attribute across components over time (upstream's total hydrogen level) | Missing feature | Q3, C1, C3 |
| 36 | No rolling mean or resampling in series charts; upstream's weekly mean of HVDC flow shows the season | Missing feature | C3 |
| 37 | No view of the optimisation model (upstream prints `n.model` and `Bus-nodal_balance`) | Missing feature | Q2 |
| 38 | No export of the whole network to a file (upstream writes `.xlsx` and `.nc`); export is per component type as CSV | Missing feature | Q3 |
| 39 | No map, though buses carry x and y; upstream draws balances and prices on one | Missing feature | C3 |
| 41 | Built-in opex adds start-up and shut-down costs to fuel cost with no split (coal 225 k = 220,000 + 5,000); a custom statistic counts start-ups | Missing feature | UC |
| 42 | V Ang is shown in radians only; upstream shows degrees | Missing feature | Q2 |
| 43 | No Initial Status field. Upstream's ramp example sets `initial_status=0`, which PyPSA 1.4.0 ignores, so nothing changes today | Missing feature | UC |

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
- **Save as new network…** copies components and series, so a case that differs in a few
  cells is a copy and three edits.
- A held series can be edited cell by cell in its panel.
- The run dialog sets HiGHS's MIP gap, and the log shows it reached the solver
  ("tolerance: 50%").
- All nine unit commitment cases match PyPSA to the digit, on/off series included.
