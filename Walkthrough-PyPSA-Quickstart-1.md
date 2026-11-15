# Quickstart 1: a two-zone market with a congested line

Built with [d1d8dfab9](https://github.com/transition-zero/tz-ps-composer/commit/d1d8dfab97a2b19ede286bf5b5d19b7e4e273155) on 15 Nov 2026, from the `integration/fixes-2026-11-15` branch: `main` plus open fix PRs, not `main` alone.

https://github.com/user-attachments/assets/c747245c-beb9-4e5e-88f4-3e412d698c0b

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

**Projects → New project.** Name: `Quickstart 1`. Press Enter.

![Projects page](images/walkthroughs/pypsa-quickstart-1/01-projects.png)

![New project](images/walkthroughs/pypsa-quickstart-1/02-new-project.png)

### 2. Create the network with one timestep

**New network.** Name: `Two-zone market`, Framework: PyPSA. Under **Time axis**, choose **Define** and make it one hourly step from 1 Jan 2026 00:00, then click **Create network**.

![New network with one hourly timestep](images/walkthroughs/pypsa-quickstart-1/03-new-network.png)

### 3. Add the buses

On the network page, click **Add component → Bus**. Name: `zone_1`. Click **Add to draft**. Do the same for `zone_2`.

![Add component menu](images/walkthroughs/pypsa-quickstart-1/04-add-component-menu.png)

![Add bus](images/walkthroughs/pypsa-quickstart-1/05-add-bus.png)

### 4. Add the loads

**Add component → Load**: `load_1` on bus `zone_1` with P Set 500 MW, and `load_2` on `zone_2` with P Set 1500 MW.

| Name | Bus | P Set (MW) |
|---|---|---|
| load_1 | zone_1 | 500 |
| load_2 | zone_2 | 1500 |

![Add load](images/walkthroughs/pypsa-quickstart-1/06-add-load.png)

### 5. Add the generators

**Add component → Generator**: `gen_1` on `zone_1` and `gen_2` on `zone_2`, each with P Nom 2000 MW. Marginal Cost is 10 and 13, and Marginal Cost Quadratic is 0.005 and 0.01.

| Name | Bus | P Nom (MW) | Marginal Cost | Marginal Cost Quadratic |
|---|---|---|---|---|
| gen_1 | zone_1 | 2000 | 10 | 0.005 |
| gen_2 | zone_2 | 2000 | 13 | 0.01 |

![Marginal Cost Quadratic filled in](images/walkthroughs/pypsa-quickstart-1/07-add-generator.png)

### 6. Add the line

**Add component → Line**: `line_1` from `zone_1` to `zone_2`, with X 0.01 Ohm and S Nom 400 MVA.

| Name | Bus0 | Bus1 | X (Ohm) | S Nom (MVA) |
|---|---|---|---|---|
| line_1 | zone_1 | zone_2 | 0.01 | 400 |

![Add line](images/walkthroughs/pypsa-quickstart-1/08-add-line.png)

### 7. Save the draft

The draft bar shows 7 unsaved changes. Click **Save version…**, give it the title `Quickstart 1: two-zone market`, and click **Save version**.

![Draft with seven changes](images/walkthroughs/pypsa-quickstart-1/09-draft.png)

### 8. Run

Click **Run…** in the header, keep the defaults (Method: Optimize, Solver: highs), and click **Run**. Then click the **Running** link to follow the run until it succeeds.

![Run button](images/walkthroughs/pypsa-quickstart-1/10-run-button.png)

![Run dialog](images/walkthroughs/pypsa-quickstart-1/11-run-dialog.png)

![Run succeeded](images/walkthroughs/pypsa-quickstart-1/12-run-succeeded.png)

### 9. Read the prices, dispatch and flow

From the run page, open **Components**. On each of Bus, Generator and Line, click **Columns → Outputs only** to see Marginal Price, P, and P0 and P1.

![Columns, Outputs only](images/walkthroughs/pypsa-quickstart-1/13-outputs-only.png)

![Bus marginal prices](images/walkthroughs/pypsa-quickstart-1/14-bus-prices.png)

![Generator dispatch](images/walkthroughs/pypsa-quickstart-1/15-generator-dispatch.png)

![Line P0](images/walkthroughs/pypsa-quickstart-1/16-line-p0.png)

![Line P1](images/walkthroughs/pypsa-quickstart-1/17-line-p1.png)

### 10. Work out the congestion rent

On the network page, click **Open statistics**, then **Add custom statistic**. Name: `congestion_rent`, Unit: `currency`, Expression: the price difference between the zones times the line's flow. The panel previews the value for the run. Click **Save**.

| Field | Value |
|---|---|
| Name | congestion_rent |
| Unit | currency |
| Expression | `(Bus["zone_2"].marginal_price - Bus["zone_1"].marginal_price) * Line["line_1"].p0` |

![Statistics page](images/walkthroughs/pypsa-quickstart-1/18-statistics.png)

![Custom statistic preview](images/walkthroughs/pypsa-quickstart-1/19-preview.png)

![Add custom statistic](images/walkthroughs/pypsa-quickstart-1/20-congestion-rent.png)

![congestion_rent saved](images/walkthroughs/pypsa-quickstart-1/21-custom-statistics.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, built the same way.

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| Objective | 39,450 | 39,450.0 | Yes |
| gen_1 P (MW) | 900 | 900.0 | Yes |
| gen_2 P (MW) | 1,100 | 1,100.0 | Yes |
| zone_1 Marginal Price | 19.00009 | 19.00009 | Yes |
| zone_2 Marginal Price | 35.00011 | 35.00011 | Yes |
| line_1 P0 (MW) | 400 | 400.0 | Yes |
| line_1 P1 (MW) | -400 | -400.0 | Yes |
| Congestion rent (currency) | 6,400.008 | 6,400.008 | Yes |

The UI reproduces every number.

## Bugs

- [#1711](https://github.com/transition-zero/tz-ps-composer/issues/1711) A long unit is cut off in the Add sheet: Marginal Cost Quadratic reads currency/MW… (closed)
- [#1712](https://github.com/transition-zero/tz-ps-composer/issues/1712) History shows a raw request id (request urn:uuid:…) under a version with no description (closed)
- [#1778](https://github.com/transition-zero/tz-ps-composer/issues/1778) A run's page is titled with its raw 32-character id (closed)

## Missing features

- [#1714](https://github.com/transition-zero/tz-ps-composer/issues/1714) No built-in congestion rent or line loading statistic (open)

## Hard to do

- [#1713](https://github.com/transition-zero/tz-ps-composer/issues/1713) Dispatch and flow (P, P0, P1) are off screen even with Columns → Outputs only (closed)
- [#2104](https://github.com/transition-zero/tz-ps-composer/issues/2104) Built-in statistics cut off their headers and put Opex past the right edge at 1440 px (open)
