# Quickstart 2: a three-zone market with linear power flow

Built with dmg/20261108 (455f4f3f6): #1586, #1587, #1617, #1642–#1649

[All walkthroughs](Walkthroughs)

## What it models

PyPSA's [Quickstart 2 - Power Flow](https://github.com/PyPSA/PyPSA/blob/v1.4.0/docs/examples/example-2.ipynb).
Three zones on 11 kV, joined in a triangle by three lines. Zone 1 has two cheap
generators; zones 2 and 3 have one each. The optimisation uses the linear power flow
(reactance only).

| Zone | Load (MW) | Generator | P Nom (MW) | Marginal Cost |
|---|---|---|---|---|
| zone_1 | 50 | gen_A | 140 | 7.5 |
| | | gen_B | 285 | 6 |
| zone_2 | 60 | gen_C | 90 | 14 |
| zone_3 | 300 | gen_D | 85 | 10 |

Upstream then fixes the optimal dispatch and runs a non-linear AC power flow (`n.pf()`) to
show losses and reactive power. **The UI cannot do that second half.** See Missing
features.

The Python version is
`docs/examples/pypsa/example-2/build_the_three_zone_market_with_power_flow.ipynb`.

## Steps

### 1. Create the project and the network

**New project**: `Quickstart 2`. Then **New network**: `Three-zone market`, framework
`PyPSA`, **Time axis → Define**: starts 01/01/2026 00:00, for 1 hour, Hourly.

![New network](images/walkthroughs/quickstart-2/01-new-network.png)

### 2. Add the three buses in one sheet

**Add component → Bus**. Name: `zone_1`. Click **Add another name** twice and enter
`zone_2` and `zone_3`. V Nom: `11` (applies to all three). Click **Add 3 buses to draft**.

![Three buses in one sheet](images/walkthroughs/quickstart-2/02-add-three-buses.png)

### 3. Add the loads

**Add component → Load**, one sheet each:

| Name | Bus | P Set (MW) |
|---|---|---|
| load_1 | zone_1 | 50 |
| load_2 | zone_2 | 60 |
| load_3 | zone_3 | 300 |

![Add load](images/walkthroughs/quickstart-2/03-add-load.png)

### 4. Import the generators from a CSV file

Four generators with different buses and costs are quicker as a file. Make
`generators.csv`:

```csv
name,bus,p_nom,marginal_cost
gen_A,zone_1,140,7.5
gen_B,zone_1,285,6
gen_C,zone_2,90,14
gen_D,zone_3,85,10
```

Open **Generator** (in the sidebar it is under "+ N empty types" until it has rows), click
**Import**, and choose the file. The review lists 4 new rows. Click **Add 4**.

![Import review](images/walkthroughs/quickstart-2/04-import-generators.png)

![Generators in the draft](images/walkthroughs/quickstart-2/05-generators-imported.png)

The four generators can also be added one by one with **Add component → Generator**.

### 5. Add the lines

**Add component → Line**, one sheet each. R is `0.01` for all three.

| Name | Bus0 | Bus1 | X (Ohm) | R (Ohm) | S Nom (MVA) |
|---|---|---|---|---|---|
| line_1 | zone_1 | zone_2 | 0.02 | 0.01 | 126 |
| line_2 | zone_1 | zone_3 | 0.02 | 0.01 | 250 |
| line_3 | zone_2 | zone_3 | 0.01 | 0.01 | 130 |

![Add line](images/walkthroughs/quickstart-2/06-add-line.png)

### 6. Save and run

**Save version…** with the title `Quickstart 2: three-zone market`. Then **Run…** with the
defaults.

![Run dialog](images/walkthroughs/quickstart-2/07-run.png)

The run succeeds with objective 2,835.

![Run succeeded](images/walkthroughs/quickstart-2/08-run-succeeded.png)

### 7. Read the results

**Bus**: Marginal Price, P and V Ang (radians). Tick V Ang in **Columns** if it is not shown.

![Bus prices](images/walkthroughs/quickstart-2/09-bus-prices.png)

**Generator**: P, at the right end of the grid.

![Generator dispatch](images/walkthroughs/quickstart-2/10-generator-dispatch.png)

**Line**: P0 and P1. line_1 is at its 126 MW limit.

![Line flows](images/walkthroughs/quickstart-2/11-line-flows.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, built the same way.

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| Objective | 2,835 | 2,835.0 | Yes |
| Marginal Price zone_1 / zone_2 / zone_3 | 7.5 / 11.25 / 10 | 7.5 / 11.25 / 10.0 | Yes |
| P gen_A / gen_B / gen_C / gen_D | 50 / 285 / 0 / 75 MW | 50 / 285 / 0 / 75 MW | Yes |
| P0 line_1 / line_2 / line_3 | 126 / 159 / 66 MW | 126 / 159 / 66 MW | Yes |
| V Ang zone_1 / zone_2 / zone_3 | 0.015702 / -0.005124 / -0.010579 rad | same | Yes |
| AC power flow losses | not available (P0 + P1 = 0) | 3.861 MW | No |
| gen_A after AC power flow (slack) | not available | 53.861 MW | No |
| Voltage angles after AC power flow | not available | 0 / -1.203 / -1.533 degrees | No |

The optimisation matches exactly. The AC power flow half of the example cannot be done.

## Missing features

- **AC power flow.** No way to fix the optimal dispatch and run a non-linear power flow.
  No line losses (P0 + P1 is 0 on every line), no reactive power (Q0, Q1, generator Q),
  no voltage magnitude. The run dialog has no power-flow option.
- **The optimisation model.** Upstream prints `n.model` and the `Bus-nodal_balance`
  constraint. The UI shows only results.
- **Angle units.** V Ang shows in radians only; upstream converts to degrees.

## Hard to do

- **Import review shows names only.** The review table lists `gen_A … gen_D` as "new" but
  not the bus, P Nom or cost it will write. A wrong column is found only after **Add 4**.
- **Mixed-value rows need one sheet each.** The three loads and three lines differ in bus
  and values, so each takes its own sheet: Add component → type → name → bus → fields →
  Add to draft, then back to the network page for the next one. "Separate values" in a
  multi-name sheet helps, but only within one type.
- **Output columns are off screen.** Generator P and Line P0/P1 come after every input
  column, so you scroll sideways at 1440 px.
- **The run log warns about undefined carriers** and tells you to "Run n.sanitize()", which
  is not in the UI.
