# Quickstart 1: a two-zone market with a congested line

[All walkthroughs](Walkthroughs)

> **💡 Key learnings**
>
> **About the model**
>
> - **A congested line splits one market into two prices.** Zone 1's generator is cheaper,
>   but the 400 MW line cannot carry all it could sell. Zone 2 must make its last
>   1,100 MW itself, so each zone's price is set by its own generator.
> - **With a quadratic cost, the price is the cost of the last MWh.** Each MWh costs more
>   than the one before: zone 1's price is 10 + 2 × 0.005 × 900 = 19, zone 2's is
>   13 + 2 × 0.01 × 1,100 = 35.
> - **Congestion rent is the value of the bottleneck.** The line moves 400 MW from a price
>   of 19 to a price of 35, worth 400 × 16 = 6,400 an hour. It is a first measure of what
>   more transmission between the zones would be worth.
>
> **Using Conductor**
>
> - **A project holds networks, and each network has a time axis.** Here the axis is a
>   single hour, set with **Define** when the network is created.
> - **Changes collect in a draft.** The header counts them, and **Save version** turns
>   them into a numbered version. A solve always runs on a saved version.
> - **Add in a panel… adds several components of one type at once.** **Add another name**
>   adds a row, and **Separate values** gives each row its own value for a field.
> - **After a solve, View results opens the grids with a Results group of columns**
>   beside the inputs, such as marginal_price on Buses and p on Generators.
> - **Built-in statistics are on the Statistics tab.** **Group by** sums them by
>   component or by carrier; congestion rent is one of them.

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

Close the welcome dialog with **Go to Home**. On **Home**, click **New project**. Name: `Quickstart 1`. Click **Create project**.

![Home](images/walkthroughs/pypsa-quickstart-1/01-home.png)

![New project](images/walkthroughs/pypsa-quickstart-1/02-new-project.png)

### 2. Create the network with one timestep

Click **New network**. Name: `Two-zone market`. Under **Time axis**, choose **Define**, start at 1 Jan 2026 00:00 for 1 hour, hourly, then click **Create network**.

The Framework is PyPSA, the default.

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

Click **View results**. Components opens with the run's outputs in a **Results** group of columns after the inputs. Read marginal_price on Buses, p on Generators, and p0 and p1 on Lines.

On Generators and Lines the output columns are past the right edge at 1440 px: click a row's name and press the right arrow key to scroll to them.

![View results](images/walkthroughs/pypsa-quickstart-1/15-view-results.png)

![Bus marginal prices](images/walkthroughs/pypsa-quickstart-1/16-bus-prices.png)

![Generator dispatch](images/walkthroughs/pypsa-quickstart-1/17-generator-dispatch.png)

![Line p0 and p1](images/walkthroughs/pypsa-quickstart-1/18-line-flow.png)

### 10. Show the congestion rent

Open **Statistics** and, beside **Group by**, choose **Component**. Read congestion_rent on the line_1 row.

![Statistics](images/walkthroughs/pypsa-quickstart-1/19-statistics.png)

![Congestion rent](images/walkthroughs/pypsa-quickstart-1/20-congestion-rent.png)

### 11. Check the results dashboard

Open **Visualisation**, then the **Results** dashboard. The Objective card shows 39,450, and the Line loading card shows line_1 at 1, a loading of 100 %, since the line is congested.

![Line loading](images/walkthroughs/pypsa-quickstart-1/21-line-loading.png)

## Results

These are the values Conductor shows, and they match PyPSA's own results.

| Quantity | Value |
|---|---|
| Objective | 39,450 |
| gen_1 p (MW) | 900 |
| gen_2 p (MW) | 1,100 |
| zone_1 marginal_price | 19.00009 |
| zone_2 marginal_price | 35.00011 |
| line_1 p0 (MW) | 400 |
| line_1 p1 (MW) | -400 |
| Congestion rent (currency) | 6,400 |
| line_1 loading (fraction) | 1 |
