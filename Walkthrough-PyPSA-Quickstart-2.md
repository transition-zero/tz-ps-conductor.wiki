# Quickstart 2: a three-zone market with linear and AC power flow

Built with [d1d8dfab9](https://github.com/transition-zero/tz-ps-composer/commit/d1d8dfab97a2b19ede286bf5b5d19b7e4e273155) on 15 Nov 2026, from the `integration/fixes-2026-11-15` branch: `main` plus open fix PRs, not `main` alone.

https://github.com/user-attachments/assets/bcd570cb-85e5-45e4-a75a-6b150bb4f9ab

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

**Projects → New project.** Name: `Quickstart 2`. Then **New network**: Name `Three-zone market`, Framework PyPSA, and under **Time axis → Define** one hourly step from 1 Jan 2026 00:00. Click **Create network**.

![New network with one hourly timestep](images/walkthroughs/pypsa-quickstart-2/01-new-network.png)

### 2. Add the three buses in one sheet

**Add component → Bus.** Name: `zone_1`. Click **Add another name** twice; it fills in `zone_2` and `zone_3`. V Nom: `11`, which applies to all three. Click **Add 3 buses to draft**.

![Add component menu](images/walkthroughs/pypsa-quickstart-2/02-add-component-menu.png)

![Three buses in one sheet](images/walkthroughs/pypsa-quickstart-2/03-add-three-buses.png)

### 3. Add the loads

**Add component → Load**, one sheet each: `load_1` on `zone_1` with P Set 50 MW, `load_2` on `zone_2` with 60 MW, and `load_3` on `zone_3` with 300 MW.

| Name | Bus | P Set (MW) |
|---|---|---|
| load_1 | zone_1 | 50 |
| load_2 | zone_2 | 60 |
| load_3 | zone_3 | 300 |

![Add load](images/walkthroughs/pypsa-quickstart-2/04-add-load.png)

### 4. Import the generators from a CSV file

Four generators with different buses and costs are quicker as a file. In the sidebar, open **+ empty types → Generator**, click **Import**, and choose `generators.csv`. The review lists 4 new rows. Click **Add 4**.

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

### 5. Add the lines

**Add component → Line**, one sheet each, with R 0.01 Ohm on all three: `line_1` from `zone_1` to `zone_2` with X 0.02 Ohm and S Nom 126 MVA; `line_2` from `zone_1` to `zone_3` with X 0.02 and S Nom 250; `line_3` from `zone_2` to `zone_3` with X 0.01 and S Nom 130.

| Name | Bus0 | Bus1 | X (Ohm) | R (Ohm) | S Nom (MVA) |
|---|---|---|---|---|---|
| line_1 | zone_1 | zone_2 | 0.02 | 0.01 | 126 |
| line_2 | zone_1 | zone_3 | 0.02 | 0.01 | 250 |
| line_3 | zone_2 | zone_3 | 0.01 | 0.01 | 130 |

![Add line](images/walkthroughs/pypsa-quickstart-2/07-add-line.png)

### 6. Save the draft

The draft bar shows 13 unsaved changes. Click **Save version…**, give it the title `Quickstart 2: three-zone market`, and click **Save version**.

![Draft with 13 changes](images/walkthroughs/pypsa-quickstart-2/08-draft.png)

### 7. Optimise

Click **Run…** in the header. Keep **Method: Optimize** and the other defaults, and click **Run**. Then click the **Running** link to follow the run until it succeeds, with objective 2,835.

![Run dialog with the Method help open](images/walkthroughs/pypsa-quickstart-2/09-run-dialog.png)

![Run succeeded](images/walkthroughs/pypsa-quickstart-2/10-run-succeeded.png)

### 8. Read the prices, dispatch and flows

From the run page, open **Components**. On each of Bus, Generator and Line, click **Columns → Outputs only** to see Marginal Price and V Ang (degrees), P, and P0 and P1. line_1 is at its 126 MW limit.

![Bus results](images/walkthroughs/pypsa-quickstart-2/11-bus-prices.png)

![Generator dispatch](images/walkthroughs/pypsa-quickstart-2/12-generator-dispatch.png)

![Line flows](images/walkthroughs/pypsa-quickstart-2/13-line-flows.png)

### 9. Fix the optimal dispatch

Click **Run…** in the header again. Choose **Method → Fix optimal dispatch** and click **Run**. The run writes a new version whose generator set-points are the dispatch just found.

![Method menu](images/walkthroughs/pypsa-quickstart-2/14-method-menu.png)

![Fix optimal dispatch](images/walkthroughs/pypsa-quickstart-2/15-fix-dispatch.png)

![Fix run succeeded](images/walkthroughs/pypsa-quickstart-2/16-fix-succeeded.png)

### 10. Run the AC power flow

Click **Three-zone market** in the sidebar, then **Run…**. Choose **Method → Power flow** and click **Run**. The dialog names v4, the version the fix wrote. The run page's Objective reads "None for this method".

![Power flow options](images/walkthroughs/pypsa-quickstart-2/17-power-flow.png)

![Power flow succeeded](images/walkthroughs/pypsa-quickstart-2/18-pf-succeeded.png)

### 11. Read the losses, reactive power and voltages

Open **Components** from the run page. Generator: gen_A, the slack, now makes 53.861 MW, covering the losses. Line: P0 + P1 is no longer 0, and Q0 and Q1 carry reactive power. Bus: V Mag Pu and V Ang.

![Generators after the power flow](images/walkthroughs/pypsa-quickstart-2/19-pf-generators.png)

![Lines after the power flow](images/walkthroughs/pypsa-quickstart-2/20-pf-lines.png)

![Buses after the power flow](images/walkthroughs/pypsa-quickstart-2/21-pf-buses.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, built the same way. The notebook prints no values, so
they come from running it.

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| Objective | 2,835 | 2,835.0 | Yes |
| Marginal Price zone_1 / zone_2 / zone_3 | 7.5 / 11.25 / 10 | 7.5 / 11.25 / 10.0 | Yes |
| P gen_A / gen_B / gen_C / gen_D (MW) | 50 / 285 / 0 / 75 | 50 / 285 / 0 / 75 | Yes |
| P0 line_1 / line_2 / line_3 (MW) | 126 / 159 / 66 | 126 / 159 / 66 | Yes |
| P1 line_1 / line_2 / line_3 (MW) | -126 / -159 / -66 | -126 / -159 / -66 | Yes |
| V Ang zone_1 / zone_2 / zone_3, linear (degrees) | 0.899686 / -0.293582 / -0.606104 | 0.8996858 / -0.2935817 / -0.6061041 | Yes |
| **AC power flow** | | | |
| P gen_A, the slack (MW) | 53.860705 | 53.8607047 | Yes |
| P gen_B / gen_D (MW) | 285 / 75 | 285 / 75 | Yes |
| Q gen_A (MVar) | 7.379326 | 7.3793263 | Yes |
| P0 line_1 / line_2 / line_3 (MW) | 124.843189 / 164.017515 / 63.554834 | 124.8431893 / 164.0175153 / 63.5548337 | Yes |
| P1 line_1 / line_2 / line_3 (MW) | -123.554834 / -161.787249 / -63.212751 | -123.5548337 / -161.7872494 / -63.2127506 | Yes |
| Q0 line_1 / line_2 / line_3 (MVar) | -1.811567 / 9.190894 / -4.388279 | -1.8115673 / 9.1908936 / -4.3882786 | Yes |
| Q1 line_1 / line_2 / line_3 (MVar) | 4.388279 / -4.730362 / 4.730362 | 4.3882786 / -4.7303617 / 4.7303617 | Yes |
| Losses, sum of P0 + P1 (MW) | 3.860704 | 3.8607047 | Yes |
| V Mag Pu zone_1 / zone_2 / zone_3 | 1 / 0.9902 / 0.985278 | 1.0 / 0.9901999827 / 0.9852781 | Yes |
| V Ang zone_1 / zone_2 / zone_3, AC (degrees) | 0 / -1.202765 / -1.532529 | 0 / -1.2027647 / -1.5325288 | Yes |

The UI reproduces both halves of the example, the AC power flow included, and shows the
angles in degrees, as upstream does.

## Bugs

- [#1777](https://github.com/transition-zero/tz-ps-composer/issues/1777) After a Fix optimal dispatch run, the network page and the Run dialog still name the version before it (closed)
- [#1712](https://github.com/transition-zero/tz-ps-composer/issues/1712) History shows a raw request id (request urn:uuid:…) under a version with no description (closed)
- [#2105](https://github.com/transition-zero/tz-ps-composer/issues/2105) On a run's page, the run id's Copy button wraps onto a line of its own (open)

## Missing features

- [#1793](https://github.com/transition-zero/tz-ps-composer/issues/1793) A power flow run's solver output shows only "Running pf()" (open)
- [#1803](https://github.com/transition-zero/tz-ps-composer/issues/1803) No view of the optimisation model (open)
- [#1805](https://github.com/transition-zero/tz-ps-composer/issues/1805) V Ang is shown in radians only (closed)

## Hard to do

- [#1713](https://github.com/transition-zero/tz-ps-composer/issues/1713) Dispatch and flow (P, P0, P1) are off screen even with Columns → Outputs only (closed)
