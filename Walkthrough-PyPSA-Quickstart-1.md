# Quickstart 1: a two-zone market with a congested line

Built with dmg/20261108 (455f4f3f6): #1586, #1587, #1617, #1642–#1649

[All walkthroughs](Walkthroughs)

## What it models

PyPSA's [Quickstart 1 - Markets](https://github.com/PyPSA/PyPSA/blob/v1.4.0/docs/examples/example-1.ipynb).
Two zones, joined by one 400 MW line. Zone 1 has 500 MW of demand, zone 2 has 1,500 MW.
Each zone has a 2,000 MW generator with a quadratic cost:

- zone 1: 10 g + 0.005 g²
- zone 2: 13 g + 0.01 g²

The question: the least-cost dispatch, the price in each zone, the flow on the line, and
the congestion rent.

The Python version is `docs/examples/pypsa/example-1/build_the_two_zone_market.ipynb`.

## Steps

### 1. Create the project

**Projects → New project.** Name: `Quickstart 1`. Press Enter.

![New project](images/walkthroughs/quickstart-1/01-new-project.png)

### 2. Create the network with one timestep

**New network.** Name: `Two-zone market`. Framework: `PyPSA`.
Under **Time axis**, choose **Define**:

| Field | Value |
|---|---|
| Starts | 01/01/2026 00:00 |
| for | 1 hour |
| Step | Hourly |

The form shows "1 step · 2026-01-01 00:00". Click **Create network**.

PyPSA's example uses its default snapshot `now`. The name does not change the answer.

![New network with one timestep](images/walkthroughs/quickstart-1/02-new-network.png)

### 3. Add the buses

On the network page, click **Add component → Bus**.

![Add component menu](images/walkthroughs/quickstart-1/03-add-component-menu.png)

Name: `zone_1`. Click **Add to draft**. Do the same for `zone_2`.

### 4. Add the loads

**Add component → Load**:

| Name | Bus | P Set (MW) |
|---|---|---|
| load_1 | zone_1 | 500 |
| load_2 | zone_2 | 1500 |

![Add load](images/walkthroughs/quickstart-1/04-add-load.png)

### 5. Add the generators

**Add component → Generator**. Marginal Cost Quadratic is not in the common fields: click
**Show all 45 fields** and scroll to it.

| Name | Bus | P Nom (MW) | Marginal Cost | Marginal Cost Quadratic |
|---|---|---|---|---|
| gen_1 | zone_1 | 2000 | 10 | 0.005 |
| gen_2 | zone_2 | 2000 | 13 | 0.01 |

![Add generator](images/walkthroughs/quickstart-1/05-add-generator.png)

### 6. Add the line

**Add component → Line**:

| Name | Bus0 | Bus1 | X (Ohm) | S Nom (MVA) |
|---|---|---|---|---|
| line_1 | zone_1 | zone_2 | 0.01 | 400 |

![Add line](images/walkthroughs/quickstart-1/06-add-line.png)

### 7. Save the draft

The draft bar shows "7 unsaved changes". Click **Save version…**, give it the title
`Quickstart 1: two-zone market`, and click **Save version**.

![Draft with seven changes](images/walkthroughs/quickstart-1/07-draft.png)

### 8. Run

Click **Run…** in the header. Keep the defaults (Solver `highs`, Method `Default`) and click
**Run**. Then click the **Running** link to open the run page.

![Run dialog](images/walkthroughs/quickstart-1/08-run.png)

The run succeeds with objective 39,450.

![Run succeeded](images/walkthroughs/quickstart-1/09-run-succeeded.png)

### 9. Read the prices, dispatch and flow

Open **Bus** in the sidebar. The Results switch is on, and Marginal Price is shown.

![Bus prices](images/walkthroughs/quickstart-1/10-bus-prices.png)

Open **Generator**. P is an output column at the right end of the grid. Scroll the grid
sideways to see it.

![Generator dispatch](images/walkthroughs/quickstart-1/11-generator-dispatch.png)

Open **Line**. Tick P0 and P1 in **Columns** if they are not shown, then scroll right.

![Line flow](images/walkthroughs/quickstart-1/12-line-flow.png)

### 10. Work out the congestion rent

Open **Statistics** from the network page. Click **Add custom statistic**:

| Field | Value |
|---|---|
| Name | congestion_rent |
| Unit | currency |
| Expression | `(Bus["zone_2"].marginal_price - Bus["zone_1"].marginal_price) * Line["line_1"].p0` |

The panel previews the value for the run before you save. Click **Save**.

![Congestion rent](images/walkthroughs/quickstart-1/13-congestion-rent.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, built the same way.

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| Objective | 39,450 | 39,450.0 | Yes |
| gen_1 P | 900 MW | 900.0 MW | Yes |
| gen_2 P | 1,100 MW | 1,100.0 MW | Yes |
| zone_1 Marginal Price | 19.00009 | 19.00009 | Yes |
| zone_2 Marginal Price | 35.00011 | 35.00011 | Yes |
| line_1 P0 / P1 | 400 / -400 MW | 400.0 / -400.0 MW | Yes |
| Congestion rent | 6.400008 k currency | 6,400.008 | Yes |

The UI reproduces every number.

## Missing features

- No built-in congestion rent or line loading statistic. A custom statistic does it, but
  the user must know the expression grammar.

## Hard to do

- **Marginal Cost Quadratic is hidden.** It sits under "Show all 45 fields", near the
  bottom, and its unit reads `currency/MWh`. The quadratic coefficient is in
  currency/MWh².
- **Output columns are off screen.** P, P0 and P1 come after every input column. At
  1440 px wide you scroll sideways to read the dispatch and the flow.
- **Each new component type means going back.** After **Add to draft** the page moves to
  that type's grid. **Add component** is only on the network page, so the next type needs
  the breadcrumb first.
- **The network page ignores the draft.** With 7 unsaved changes, Components still says
  "No components yet." and the sidebar counts read 0.
- **The run log shows PyPSA advice a UI user cannot follow.** "The following buses have
  carriers which are not defined. Run n.sanitize() to add them." and "The following lines
  have zero r, which could break the linear load flow". There is no sanitize in the UI.
- **A custom statistic's unit is rescaled.** The unit `currency` became `k currency` and
  the rent shows as 6.400008, not 6,400.
- **Built-in statistics use attribute names as headings** (`optimal_capacity`, `supply`),
  where the grids use Title Case. Capacities show in GW here (2 GW), and the 900 MW of
  supply shows as 0.9 GWh.
- **The run dialog speaks of linopy.** "The solver linopy hands the model to." A UI user
  does not need to know about linopy.
