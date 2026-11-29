# Quickstart 1: a two-zone market with a congested line

[All walkthroughs](Walkthroughs)

## What it models

PyPSA's [Quickstart 1 - Markets](https://github.com/PyPSA/PyPSA/blob/v1.4.0/docs/examples/example-1.ipynb).
Two zones, joined by one 400 MW line. Zone 1 has 500 MW of demand, zone 2 has 1,500 MW.
Each zone has a 2,000 MW generator with a quadratic cost:

- zone 1: 10 g + 0.005 g²
- zone 2: 13 g + 0.01 g²

The question: the least-cost dispatch, the price in each zone, the flow on the line, and
the congestion rent.

## Steps

### 1. Create the project

On **Home**, click **New project**. Name: `Quickstart 1`. Click **Create project**.

![Home](images/walkthroughs/pypsa-quickstart-1/01-home.png)

![New project](images/walkthroughs/pypsa-quickstart-1/02-new-project.png)

### 2. Create the network with one timestep

Click **New network**. Name: `Two-zone market`. Under **Time axis**, choose **Define**, start at 1 Jan 2026 00:00 for 1 hour, hourly, then click **Create network**.

The dialog has no framework choice; the network is a PyPSA network.

![New network with one hourly timestep](images/walkthroughs/pypsa-quickstart-1/03-new-network.png)

### 3. Add the buses

Open **Components → Buses**, then **Add bus ▾ → Add in a panel…**. Name: `zone_1`. Click **Add another name**, which suggests `zone_2`, then **Add 2 buses to draft**.

![Add bus menu](images/walkthroughs/pypsa-quickstart-1/04-add-menu.png)

![Add in a panel](images/walkthroughs/pypsa-quickstart-1/05-add-in-panel.png)

![Two bus names in the panel](images/walkthroughs/pypsa-quickstart-1/06-add-buses.png)

### 4. Add the loads

Open **Loads** and add `load_1` and `load_2` in a panel. Click **Separate values** beside Bus and beside Demand to give each load its own bus and demand.

| Name | bus | p_set (MW) |
|---|---|---|
| load_1 | zone_1 | 500 |
| load_2 | zone_2 | 1500 |

![Add loads with separate values](images/walkthroughs/pypsa-quickstart-1/07-add-loads.png)

### 5. Add the generators

Open **Generators** and add `gen_1` and `gen_2` in a panel, each with p_nom 2000 MW. Give each its own bus, marginal cost and quadratic marginal cost.

| Name | bus | p_nom (MW) | marginal_cost | marginal_cost_quadratic |
|---|---|---|---|---|
| gen_1 | zone_1 | 2000 | 10 | 0.005 |
| gen_2 | zone_2 | 2000 | 13 | 0.01 |

![Quadratic marginal cost per generator](images/walkthroughs/pypsa-quickstart-1/08-add-generators.png)

### 6. Add the line

Open **Lines** and add `line_1` in a panel, from bus0 `zone_1` to bus1 `zone_2`, with x 0.01 Ohm and s_nom 400 MVA.

| Name | bus0 | bus1 | x (Ohm) | s_nom (MVA) |
|---|---|---|---|---|
| line_1 | zone_1 | zone_2 | 0.01 | 400 |

![Add line](images/walkthroughs/pypsa-quickstart-1/09-add-line.png)

### 7. Save the draft

The header shows a draft of 7 changes. Click **Save version**, give it the title `Quickstart 1: two-zone market`, and click **Save v2**.

![Draft of seven changes](images/walkthroughs/pypsa-quickstart-1/10-draft.png)

![Save a new version](images/walkthroughs/pypsa-quickstart-1/11-save-version.png)

### 8. Solve

Click **Solve** in the header, keep the defaults (Method: Optimize, Solver: HiGHS), and click **Solve**. The Solve page follows the run until it succeeds.

![Solve button](images/walkthroughs/pypsa-quickstart-1/12-solve-button.png)

![Solve dialog](images/walkthroughs/pypsa-quickstart-1/13-solve-dialog.png)

![Run succeeded](images/walkthroughs/pypsa-quickstart-1/14-run-succeeded.png)

### 9. Read the prices, dispatch and flow

Click **View results**. Components opens with **Results** on, which adds the outputs as columns after the inputs. Read marginal_price on Buses, p on Generators, and p0 and p1 on Lines.

On Generators and Lines the output columns are past the right edge at 1440 px: click a row's name and press the right arrow key to scroll to them.

![View results](images/walkthroughs/pypsa-quickstart-1/15-view-results.png)

![Bus marginal prices](images/walkthroughs/pypsa-quickstart-1/16-bus-prices.png)

![Generator dispatch](images/walkthroughs/pypsa-quickstart-1/17-generator-dispatch.png)

![Line p0 and p1](images/walkthroughs/pypsa-quickstart-1/18-line-flow.png)

### 10. Show the congestion rent

On Lines, open **Columns** and, under **Statistics**, tick **Congestion rent**. The column shows the line's congestion rent for the run.

![Columns, Statistics](images/walkthroughs/pypsa-quickstart-1/19-columns-statistics.png)

![Congestion rent](images/walkthroughs/pypsa-quickstart-1/20-congestion-rent.png)

### 11. Check the run summary

Open **Visualisation**. The run summary at the top shows the objective and the peak line loading of 100 %, since the line is congested.

![Run summary](images/walkthroughs/pypsa-quickstart-1/21-run-summary.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, built the same way. The congestion rent and line loading
are worked out from PyPSA's prices and flow.

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| Objective | 39,450 | 39,450.0 | Yes |
| gen_1 p (MW) | 900 | 900.0 | Yes |
| gen_2 p (MW) | 1,100 | 1,100.0 | Yes |
| zone_1 marginal_price | 19.00009 | 19.00009 | Yes |
| zone_2 marginal_price | 35.00011 | 35.00011 | Yes |
| line_1 p0 (MW) | 400 | 400.0 | Yes |
| line_1 p1 (MW) | -400 | -400.0 | Yes |
| Congestion rent (currency) | 6,400.008 | 6,400.008 | Yes |
| Peak line loading (%) | 100 | 100 | Yes |

The UI reproduces every number.

## Bugs

- [#2747](https://github.com/transition-zero/tz-ps-conductor/issues/2747) The run summary counts unused capacity of non-variable generators as curtailment (open)
- [#2748](https://github.com/transition-zero/tz-ps-conductor/issues/2748) The solver log shows the server's temporary file paths (open)

## Missing features

- [#1714](https://github.com/transition-zero/tz-ps-conductor/issues/1714) No built-in congestion rent or line loading statistic (closed)

## Hard to do

- [#2741](https://github.com/transition-zero/tz-ps-conductor/issues/2741) With Results on, output columns come after every input, with no Outputs only view, so p, p0 and p1 are off screen (open)
- [#2746](https://github.com/transition-zero/tz-ps-conductor/issues/2746) The network's Overview ignores the open draft: "No buses yet" and 0 of each type (open)
- [#2370](https://github.com/transition-zero/tz-ps-conductor/issues/2370) Built-in statistics cut off their values (709.68…), and still scroll sideways with storage, at 1440 px (open)
- [#2104](https://github.com/transition-zero/tz-ps-conductor/issues/2104) Built-in statistics cut off their headers and put Opex past the right edge at 1440 px (closed)
