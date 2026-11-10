# Quickstart 3: sizing solar and a battery for a data centre

Built with [b59f6b545](https://github.com/transition-zero/tz-ps-composer/commit/b59f6b5458c141b2d87647133a500a7ece412d39) on 10 Nov 2026.

[All walkthroughs](Walkthroughs)

https://github.com/user-attachments/assets/01c75e52-9ad9-43e0-9ede-3e74558017ec

## What it models

PyPSA's [Quickstart 3 - Investments & Storage](https://github.com/PyPSA/PyPSA/blob/v1.2.4/docs/examples/example-3.ipynb).
A data centre in Seville has a constant 100 MW demand. Grid power costs 120 EUR/MWh. The
operator can build solar PV and a 4-hour battery. The question is the least-cost size of
each over a year of hourly timesteps.

| Part | Overnight cost | Lifetime | Discount rate |
|---|---|---|---|
| Solar PV | 400 EUR/kW | 25 years | 5% |
| Battery storage | 150 EUR/kWh | 25 years | 5% |
| Battery inverter | 170 EUR/kW | 25 years, as in PyPSA's code | 5% |

The round-trip efficiency is 90%, so each direction is √0.9 = 0.9486832980505138.

Upstream downloads its solar series from model.energy. This walkthrough uses the committed
series `backend/tests/fixtures/example_3_solar.csv` (8,760 hours of 2011), as the Python
version `docs/examples/pypsa/example-3/build_the_data_centre_network.ipynb` does. The
reference values below are PyPSA 1.4.0 with HiGHS 1.15.1 on the same file. The script
expects the file next to it.

## Steps

### 1. Create the project

**Projects → New project.** Name: `Quickstart 3`. Press Enter.

![Projects](images/walkthroughs/pypsa-quickstart-3/01-projects.png)

### 2. Create the network with the time axis from the CSV

**New network.** Name: `Seville data centre`, Framework: PyPSA. Under **Time axis**, choose **Upload CSV** and pick `example_3_solar.csv`; it reads 8,760 timesteps. Click **Create network**.

![Time axis from the CSV](images/walkthroughs/pypsa-quickstart-3/02-time-axis-from-csv.png)
![Create network](images/walkthroughs/pypsa-quickstart-3/03-create-network.png)
![The network](images/walkthroughs/pypsa-quickstart-3/04-network.png)

### 3. Add the carriers

**Add component → Carrier.** Names `grid`, `solar` and `battery`, using **Add another name**. Click **Add 3 carriers to draft**.

![Add component menu](images/walkthroughs/pypsa-quickstart-3/05-add-component-menu.png)
![Three carriers](images/walkthroughs/pypsa-quickstart-3/06-add-carriers.png)

### 4. Add the bus, the load and the grid supply

**Add component** a Bus `seville`; a Load `demand` on `seville` with P Set 100 MW; and a Generator `grid` on `seville`, carrier `grid`, with P Nom 100 MW and Marginal Cost 120.

| Type | Name | Bus | Carrier | Values |
|---|---|---|---|---|
| Bus | seville | | | |
| Load | demand | seville | | P Set 100 |
| Generator | grid | seville | grid | P Nom 100, Marginal Cost 120 |

![Add the load](images/walkthroughs/pypsa-quickstart-3/07-add-load.png)
![Add the grid supply](images/walkthroughs/pypsa-quickstart-3/08-add-grid.png)

### 5. Add solar with the cost calculator

**Add component → Generator.** Name `solar`, Bus `seville`, Carrier `solar`; tick **P Nom Extendable**. Click the calculator in **Capital Cost** and enter an overnight cost of 400 per kW, a discount rate of 0.05 and a lifetime of 25 years. Click **Use**.

| Field | Value |
|---|---|
| Overnight cost | 400, Units, per kW |
| Discount rate | 0.05 per unit |
| Lifetime | 25 years |

Capital Cost becomes 28380.98291969184 currency/MW.

![Cost calculator](images/walkthroughs/pypsa-quickstart-3/09-solar-cost-calculator.png)
![Capital Cost written](images/walkthroughs/pypsa-quickstart-3/10-solar-capital-cost.png)

### 6. Add the battery

**Add component → StorageUnit.** Name `battery`, Bus `seville`, Carrier `battery`; tick **P Nom Extendable**; Max Hours 4; Efficiency Store and Efficiency Dispatch 0.9486832980505138, the square root of 0.9. The calculator takes one overnight cost, so enter 770 per kW, the inverter's 170 plus four hours of storage at 150, with 0.05 and 25 years. Click **Use**.

| Field | Value |
|---|---|
| P Nom Extendable | ticked |
| Max Hours | 4 |
| Efficiency Store | 0.9486832980505138 |
| Efficiency Dispatch | 0.9486832980505138 |
| Capital Cost | calculator: 770 per kW, 0.05, 25 years |

Capital Cost becomes 54633.39212040679 currency/MW.

![Battery cost calculator](images/walkthroughs/pypsa-quickstart-3/11-battery-cost-calculator.png)
![Add the battery](images/walkthroughs/pypsa-quickstart-3/12-add-battery.png)

### 7. Save the components

The draft holds 8 changes. Click **Save version…**, give it the title `Components`, and click **Save version**.

![The draft](images/walkthroughs/pypsa-quickstart-3/13-draft.png)

### 8. Load the solar availability series

Open **Generator** and scroll right to **P Max Pu**. On the `solar` row, click **Add series**, then **Load from CSV**. Choose `example_3_solar.csv`, keep `solar` as the value column, and click **Load 8,760 values**.

![Add series](images/walkthroughs/pypsa-quickstart-3/14-add-series.png)
![Series sheet](images/walkthroughs/pypsa-quickstart-3/15-series-sheet.png)
![Load from CSV](images/walkthroughs/pypsa-quickstart-3/16-load-series-csv.png)
![Series loaded](images/walkthroughs/pypsa-quickstart-3/17-series-loaded.png)

### 9. Run

Click **Run…** in the header. Keep the defaults: Method **Optimize**, Solver **highs** and Algorithm **Default**. Click **Run**, then the **Running** link, and wait until the run succeeds.

![Run button](images/walkthroughs/pypsa-quickstart-3/18-run-button.png)
![Run dialog](images/walkthroughs/pypsa-quickstart-3/19-run-dialog.png)
![Run succeeded](images/walkthroughs/pypsa-quickstart-3/20-run-succeeded.png)

### 10. Read the sizes

From the run page, open **Components**. On **Generator**, click **Columns → Outputs only**: P Nom Opt for `solar` is the solar size. Do the same on **StorageUnit** for the battery's power.

![Results grid](images/walkthroughs/pypsa-quickstart-3/21-results-grid.png)
![Outputs only](images/walkthroughs/pypsa-quickstart-3/22-outputs-only.png)
![Solar capacity](images/walkthroughs/pypsa-quickstart-3/23-solar-capacity.png)
![Battery capacity](images/walkthroughs/pypsa-quickstart-3/24-battery-capacity.png)

### 11. Work out the average cost

On the network page, click **Open statistics**, then **Add custom statistic**. Name `average_cost`, Unit `currency/MWh`, Expression `objective() / sum(withdrawal(Load))`. Click **Save**.

| Field | Value |
|---|---|
| Name | average_cost |
| Unit | currency/MWh |
| Expression | `objective() / sum(withdrawal(Load))` |

![Statistics](images/walkthroughs/pypsa-quickstart-3/25-statistics.png)
![Capex, opex and revenue](images/walkthroughs/pypsa-quickstart-3/26-statistics-costs.png)
![Average cost](images/walkthroughs/pypsa-quickstart-3/27-average-cost.png)
![Custom statistics](images/walkthroughs/pypsa-quickstart-3/28-custom-statistics.png)

### 12. See when the grid is used and how the battery runs

In **Generator**, with **Outputs only**, click the series chip in the `grid` row's **P** column: grid supply comes in winter. In **StorageUnit**, open **State Of Charge** the same way: the battery fills each day and empties each night.

![Grid dispatch chip](images/walkthroughs/pypsa-quickstart-3/29-grid-dispatch-chip.png)
![Grid dispatch](images/walkthroughs/pypsa-quickstart-3/30-grid-dispatch.png)
![Battery state of charge](images/walkthroughs/pypsa-quickstart-3/31-battery-state-of-charge.png)
![Series attributes](images/walkthroughs/pypsa-quickstart-3/32-series-attributes.png)
![Network actions](images/walkthroughs/pypsa-quickstart-3/33-network-actions.png)

## Results compared with PyPSA

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| Solar Capital Cost written | 28380.98291969184 | 28,380.98291969184 | Yes |
| Battery Capital Cost written | 54633.39212040679 | 54,633.39212040679 | Yes |
| Objective | 41,292,841.859068416 | 41,292,841.86 | Yes |
| Solar P Nom Opt | 709.685014 MW | 709.685014 MW | Yes |
| Battery P Nom Opt | 342.58008 MW | 342.58008 MW | Yes |
| Grid energy | 20.291431 GWh | 20,291.43 MWh | Yes |
| Solar energy | 906.635797 GWh | 906,635.80 MWh | Yes |
| Solar capex | 20.141558 M currency | 20,141,558.26 | Yes |
| Battery capex | 18.716312 M currency | 18,716,311.84 | Yes |
| Grid opex | 2.434972 M currency | 2,434,971.72 | Yes |
| Average cost | 47.137947 currency/MWh | 47.137947 | Yes |
| Grid mean dispatch | 2.316373 MW | 2.316373 MW | Yes |
| Battery state of charge, most | 1,370.320319 MWh | 1,370.32032 MWh | Yes |

The UI reproduces PyPSA's answer to every digit shown, the objective included.

## Bugs

- [#1780](https://github.com/transition-zero/tz-ps-composer/issues/1780) Series charts label the time axis with US dates and a 12-hour clock (open)
- [#1711](https://github.com/transition-zero/tz-ps-composer/issues/1711) A long unit is cut off in the Add sheet: Marginal Cost Quadratic reads currency/MW… (open)
- [#1712](https://github.com/transition-zero/tz-ps-composer/issues/1712) History shows a raw request id (request urn:uuid:…) under a version with no description (open)
- [#1785](https://github.com/transition-zero/tz-ps-composer/issues/1785) A toast covers the buttons at the foot of a dialog or sheet (open)
- [#1779](https://github.com/transition-zero/tz-ps-composer/issues/1779) Escape inside an editor closes the whole sheet or panel, not just the editor (open)

## Missing features

- [#1795](https://github.com/transition-zero/tz-ps-composer/issues/1795) A capital cost with several parts cannot be entered in the cost calculator (open)
- [#1801](https://github.com/transition-zero/tz-ps-composer/issues/1801) No energy balance chart, and no sum of one attribute across components over time (open)
- [#1659](https://github.com/transition-zero/tz-ps-composer/issues/1659) Export a whole network to one file (open)

## Hard to do

- [#1095](https://github.com/transition-zero/tz-ps-composer/issues/1095) Hold series edits locally with the component draft and save them together (open)
- [#1800](https://github.com/transition-zero/tz-ps-composer/issues/1800) Built-in statistics put Capex, Opex and Revenue past the right edge at 1440 px (open)
- [#1713](https://github.com/transition-zero/tz-ps-composer/issues/1713) Dispatch and flow (P, P0, P1) are off screen even with Columns → Outputs only (open)
