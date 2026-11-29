# Quickstart 2: a three-zone market with linear and AC power flow

[All walkthroughs](Walkthroughs)

## What it models

PyPSA's [Quickstart 2 - Power Flow](https://github.com/PyPSA/PyPSA/blob/v1.4.0/docs/examples/example-2.ipynb).
Three zones on 11 kV, joined in a triangle by three lines. Zone 1 has two cheap
generators; zones 2 and 3 have one each.

| Zone | Load (MW) | Generator | P Nom (MW) | Marginal Cost |
|---|---|---|---|---|
| zone_1 | 50 | gen_A | 140 | 7.5 |
| | | gen_B | 285 | 6 |
| zone_2 | 60 | gen_C | 90 | 14 |
| zone_3 | 300 | gen_D | 85 | 10 |

The question has two halves. First, the least-cost dispatch with the linear power flow
(reactance only): the price in each zone and the flow on each line. Then, with that
dispatch fixed, a non-linear AC power flow: the losses on the lines, the reactive power,
and the voltage at each bus. The slack generator, gen_A, covers the losses.

## Steps

### 1. Create the project and the network

On **Home**, click **New project**, name it `Quickstart 2` and click **Create project**. Then click **New network**: Name `Three-zone market`, and under **Time axis → Define** start at 1 Jan 2026 00:00 for 1 hour. Click **Create network**.

![New network with one hourly timestep](images/walkthroughs/pypsa-quickstart-2/01-new-network.png)

### 2. Add the three buses in one panel

Open **Components → Buses**, then **▾ → Add in a panel…**. Name: `zone_1`. Click **Add another name** twice; it fills in `zone_2` and `zone_3`. v_nom: `11`, which applies to all three. Click **Add 3 buses to draft**.

![The Add bus menu](images/walkthroughs/pypsa-quickstart-2/02-add-menu.png)

![Three buses in one panel](images/walkthroughs/pypsa-quickstart-2/03-add-three-buses.png)

### 3. Add the three loads in one panel

Open **Loads**, then **▾ → Add in a panel…**. Name `load_1`, and **Add another name** twice. Click **Separate values** beside Bus and beside p_set, and fill in each load's bus and demand. Click **Add 3 loads to draft**.

| Name | Bus | p_set (MW) |
|---|---|---|
| load_1 | zone_1 | 50 |
| load_2 | zone_2 | 60 |
| load_3 | zone_3 | 300 |

![Three loads with separate values](images/walkthroughs/pypsa-quickstart-2/04-add-loads.png)

### 4. Import the generators from a CSV file

Four generators with different buses and costs are quicker as a file. Open **Generators**, then **▾ → Import CSV…**, and choose `generators.csv`. The review lists 4 new rows. Click **Import**.

`generators.csv`:

```csv
name,bus,p_nom,marginal_cost
gen_A,zone_1,140,7.5
gen_B,zone_1,285,6
gen_C,zone_2,90,14
gen_D,zone_3,85,10
```

![Import review with each row's values](images/walkthroughs/pypsa-quickstart-2/05-import-generators.png)

![Generators in the draft](images/walkthroughs/pypsa-quickstart-2/06-generators-imported.png)

### 5. Add the three lines in one panel

Open **Lines**, then **▾ → Add in a panel…**. Name `line_1`, and **Add another name** twice. r: `0.01` Ohm for all three. Click **Separate values** beside bus0, bus1, x and s_nom, and fill them in from the table. Click **Add 3 lines to draft**.

| Name | bus0 | bus1 | x (Ohm) | r (Ohm) | s_nom (MVA) |
|---|---|---|---|---|---|
| line_1 | zone_1 | zone_2 | 0.02 | 0.01 | 126 |
| line_2 | zone_1 | zone_3 | 0.02 | 0.01 | 250 |
| line_3 | zone_2 | zone_3 | 0.01 | 0.01 | 130 |

![Three lines with separate values](images/walkthroughs/pypsa-quickstart-2/07-add-lines.png)

### 6. Save the version

The version chip reads **V1 · Draft · 13 changes**. Click **Save version**, give it the title `Quickstart 2: three-zone market`, and click **Save v2**.

![Draft with 13 changes](images/walkthroughs/pypsa-quickstart-2/08-draft.png)

### 7. Optimise

Click **Solve** in the header. Keep **Method: Optimize** and the other defaults, and click **Solve**. The Solve page follows the run until it succeeds, with objective 2,835.

![Solve dialog with the Method help open](images/walkthroughs/pypsa-quickstart-2/09-solve-dialog.png)

![Solve succeeded](images/walkthroughs/pypsa-quickstart-2/10-solve-succeeded.png)

### 8. Read the prices, dispatch and flows

Click **View results**: the Components tab opens on the version the solve wrote, with **Results** on. On Buses, **Columns**, search `v_ang` and tick it. Generators show p, and Lines p0 and p1. line_1 is at its 126 MW limit.

![Bus prices and angles](images/walkthroughs/pypsa-quickstart-2/11-bus-prices.png)

![Generator dispatch](images/walkthroughs/pypsa-quickstart-2/12-generator-dispatch.png)

![Line flows](images/walkthroughs/pypsa-quickstart-2/13-line-flows.png)

### 9. Fix the optimal dispatch

Click **Solve** again. Choose **Method → Fix optimal dispatch** and click **Solve**. The run writes v4, whose generator set-points are the dispatch just found.

![Method menu](images/walkthroughs/pypsa-quickstart-2/14-method-menu.png)

![Fix optimal dispatch](images/walkthroughs/pypsa-quickstart-2/15-fix-dispatch.png)

![Fix run succeeded](images/walkthroughs/pypsa-quickstart-2/16-fix-succeeded.png)

### 10. Run the AC power flow

Click **Solve** again. The dialog names v4, the version the fix wrote. Choose **Method → Power flow** and click **Solve**.

![Power flow options](images/walkthroughs/pypsa-quickstart-2/17-power-flow.png)

![Power flow succeeded](images/walkthroughs/pypsa-quickstart-2/18-pf-succeeded.png)

### 11. Read the losses, reactive power and voltages

Click **View results**. Generators: gen_A, the slack, now makes 53.861 MW, covering the losses; **Columns** adds q. Lines: p0 + p1 is no longer 0, and **Columns** adds q0 and q1. Buses: **Columns** adds v_mag_pu beside v_ang.

![Generators after the power flow](images/walkthroughs/pypsa-quickstart-2/19-pf-generators.png)

![Lines after the power flow](images/walkthroughs/pypsa-quickstart-2/20-pf-lines.png)

![Buses after the power flow](images/walkthroughs/pypsa-quickstart-2/21-pf-buses.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, built the same way. The notebook prints no values, so
they come from running it. The notebook prints the angles in degrees; the UI shows
PyPSA's radians, so the PyPSA column gives both.

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| Objective | 2,835 | 2,835.0 | Yes |
| marginal_price zone_1 / zone_2 / zone_3 | 7.5 / 11.25 / 10 | 7.5 / 11.25 / 10.0 | Yes |
| p gen_A / gen_B / gen_C / gen_D (MW) | 50 / 285 / 0 / 75 | 50 / 285 / 0 / 75 | Yes |
| p0 line_1 / line_2 / line_3 (MW) | 126 / 159 / 66 | 126 / 159 / 66 | Yes |
| p1 line_1 / line_2 / line_3 (MW) | -126 / -159 / -66 | -126 / -159 / -66 | Yes |
| v_ang zone_1 / zone_2 / zone_3, linear (radians) | 0.015702 / -0.005124 / -0.010579 | 0.0157025 / -0.0051240 / -0.0105785 (0.8996858° / -0.2935817° / -0.6061041°) | Yes |
| **AC power flow** | | | |
| p gen_A, the slack (MW) | 53.860705 | 53.8607047 | Yes |
| p gen_B / gen_D (MW) | 285 / 75 | 285 / 75 | Yes |
| q gen_A (MVar) | 7.379326 | 7.3793263 | Yes |
| p0 line_1 / line_2 / line_3 (MW) | 124.843189 / 164.017515 / 63.554834 | 124.8431893 / 164.0175153 / 63.5548337 | Yes |
| p1 line_1 / line_2 / line_3 (MW) | -123.554834 / -161.787249 / -63.212751 | -123.5548337 / -161.7872494 / -63.2127506 | Yes |
| q0 line_1 / line_2 / line_3 (MVar) | -1.811567 / 9.190894 / -4.388279 | -1.8115673 / 9.1908936 / -4.3882786 | Yes |
| q1 line_1 / line_2 / line_3 (MVar) | 4.388279 / -4.730362 / 4.730362 | 4.3882786 / -4.7303617 / 4.7303617 | Yes |
| Losses, sum of p0 + p1 (MW) | 3.860704 | 3.8607047 | Yes |
| v_mag_pu zone_1 / zone_2 / zone_3 | 1 / 0.9902 / 0.985278 | 1.0 / 0.9901999827 / 0.9852781 | Yes |
| v_ang zone_1 / zone_2 / zone_3, AC (radians) | 0 / -0.020992 / -0.026748 | 0 / -0.0209922 / -0.0267477 (0° / -1.2027647° / -1.5325288°) | Yes |

The UI reproduces both halves of the example, the AC power flow included, but shows the
angles in radians where upstream shows degrees.

## Bugs

- [#2743](https://github.com/transition-zero/tz-ps-conductor/issues/2743) v_ang is shown in radians only (open)
- [#2744](https://github.com/transition-zero/tz-ps-conductor/issues/2744) After a Fix optimal dispatch run, the Solve page's Solver card keeps that method and shows "This version holds no results…" (open)
- [#2745](https://github.com/transition-zero/tz-ps-conductor/issues/2745) A power flow or Fix run's Outcome reads "Solve time: None for this method" (open)

## Missing features

- [#1803](https://github.com/transition-zero/tz-ps-conductor/issues/1803) No view of the optimisation model (open)
- [#1793](https://github.com/transition-zero/tz-ps-conductor/issues/1793) A power flow run's solver output shows only "Running pf()" (closed)

## Hard to do

- [#2741](https://github.com/transition-zero/tz-ps-conductor/issues/2741) With Results on, output columns come after every input, with no Outputs only view, so p, p0 and p1 are off screen (open)
- [#2742](https://github.com/transition-zero/tz-ps-conductor/issues/2742) Bus voltage results v_ang and v_mag_pu are not among the Results columns (open)
