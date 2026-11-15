# Capacity expansion, single node: wind, solar, a battery and hydrogen for one electricity node

Built with [d1d8dfab9](https://github.com/transition-zero/tz-ps-composer/commit/d1d8dfab97a2b19ede286bf5b5d19b7e4e273155) on 15 Nov 2026, from the `integration/fixes-2026-11-15` branch: `main` plus open fix PRs, not `main` alone.

[All walkthroughs](Walkthroughs)

https://github.com/user-attachments/assets/9058af56-84ae-45d2-bff3-404683b9be36

## What it models

PyPSA's [1-Node Capacity Expansion](https://docs.pypsa.org/latest/examples/capacity-expansion-planning-single-node/)
([notebook at v1.4.0](https://github.com/PyPSA/PyPSA/blob/v1.4.0/docs/examples/capacity-expansion-planning-single-node.ipynb)).
One electricity bus has one year of load (2019, peak 10,901 MW). The model sizes wind,
solar, a 3-hour battery and a hydrogen chain (electrolysis, an underground store and a
turbine) at least cost. Load shedding at 2,000 EUR/MWh keeps it feasible.

Upstream keeps every third hour of the year: 2,920 timesteps, each weighted 3 hours
(`n.snapshot_weightings = 3`). Step 3 sets the same weightings from the time axis's
spacing, so one run gives upstream's answer.

**Data.** The series are upstream's own file
(`https://tubcloud.tu-berlin.de/s/9toBssWEdaLgHzq/download/time-series.csv`), cut to every
third row by a scratch script, as upstream does with `[::3]`. `carriers.csv` holds
upstream's carrier colours. The costs are upstream's `technology-data` `costs_2030.csv`,
worked into a capital cost per MW as upstream does:
`(annuity(0.07, lifetime) + FOM / 100) × investment`. The battery's cost has two parts, a
10-year inverter and a 25-year store, entered as parts in the cost calculator.

```csv
name,color
wind,dodgerblue
solar,gold
hydrogen storage,black
battery storage,yellowgreen
load shedding,darkorange
electrolysis,magenta
turbine,red
electricity,grey
hydrogen,grey
```

The Python version is
`docs/examples/pypsa/capacity-expansion-planning-single-node/plan_capacity_for_one_electricity_node.ipynb`.

## Steps

### 1. Create the project

**Projects → New project.** Name: `Capacity expansion, single node`. Press Enter.

![Projects](images/walkthroughs/pypsa-capacity-expansion-single-node/01-projects.png)

### 2. Create the network with the time axis from the series file

**New network.** Name: `Electricity and hydrogen`, Framework: PyPSA. Under **Time axis**, choose **Upload CSV** and pick `time-series-3h.csv`. It reads 2,920 timesteps. Click **Create network**.

![New network](images/walkthroughs/pypsa-capacity-expansion-single-node/02-new-network.png)

![Network page](images/walkthroughs/pypsa-capacity-expansion-single-node/03-network-page.png)

### 3. Weight each timestep 3 hours

Under **Snapshot weightings** on the time axis, click **Set from spacing**. Objective, Generators and Stores now read 3 on 2,920 snapshots, as upstream sets them.

![Set from spacing](images/walkthroughs/pypsa-capacity-expansion-single-node/04-set-from-spacing.png)

![Weightings of 3](images/walkthroughs/pypsa-capacity-expansion-single-node/05-weightings.png)

### 4. Add the carriers

**Add component → Carrier**, then close the sheet: the empty Carrier grid stays open. Click **Import**, choose `carriers.csv`, and click **Add 9**.

![Add carrier](images/walkthroughs/pypsa-capacity-expansion-single-node/06-add-carrier.png)

![Empty Carrier grid](images/walkthroughs/pypsa-capacity-expansion-single-node/07-empty-carrier-grid.png)

![Import carriers](images/walkthroughs/pypsa-capacity-expansion-single-node/08-import-carriers.png)

### 5. Add the buses, the load and the generators

**Add component**, one sheet per row of the table. For two names in one sheet, click **Add another name**, then **Separate values** on each field that differs. Type Capital Cost straight in: the cost calculator would scale it to 2,920 of 8,760 hours.

| Type | Names | Bus | Carrier | Values |
|---|---|---|---|---|
| Bus | electricity, hydrogen | | electricity, hydrogen (separate) | |
| Load | demand | electricity | | (series in step 9) |
| Generator | load shedding | electricity | load shedding | P Nom 10901.16, Marginal Cost 2000 |
| Generator | wind, solar | electricity | wind, solar (separate) | P Nom Extendable; Capital Cost 128306.33032200082 and 64560.14335577917 (separate) |

![Add the buses](images/walkthroughs/pypsa-capacity-expansion-single-node/09-add-buses.png)

![Cost calculator](images/walkthroughs/pypsa-capacity-expansion-single-node/10-cost-calculator.png)

![Add wind and solar](images/walkthroughs/pypsa-capacity-expansion-single-node/11-add-wind-solar.png)

### 6. Add the battery

**Add component → StorageUnit.** Name `battery storage`, Bus `electricity`, Carrier `battery storage`. Tick **P Nom Extendable** and **Cyclic State Of Charge**. Max Hours `3`, Efficiency Store `0.96`, Efficiency Dispatch `0.96`. In the Capital Cost calculator, enter a discount rate of `0.07` and the inverter, 213.9279 per kW over 10 years with FOM 0.3375 %. Click **Add a part** and enter the storage, 189.861 per **kWh × Max Hours** over 25 years. Untick **Model horizon** and click **Use**.

| Part | Overnight cost | Per | Lifetime | FOM |
|---|---|---|---|---|
| 1, the inverter | 213.9279 | kW | 10 | 0.3375 % of overnight |
| 2, the storage | 189.861 | kWh × Max Hours | 25 | |

The calculator writes 80,056.73865830776, upstream's capital cost.

![Battery cost calculator](images/walkthroughs/pypsa-capacity-expansion-single-node/12-battery-cost-calculator.png)

![Add battery](images/walkthroughs/pypsa-capacity-expansion-single-node/13-add-battery.png)

### 7. Add the hydrogen chain

**Add component → Link** for the electrolysis and the turbine, and **Store** for the hydrogen storage, with the values in the table.

| Type | Name | Bus0 / Bus | Bus1 | Carrier | Values |
|---|---|---|---|---|---|
| Link | electrolysis | electricity | hydrogen | electrolysis | P Nom Extendable, Efficiency 0.6217, Capital Cost 237278.87451815803 |
| Link | turbine | hydrogen | electricity | turbine | P Nom Extendable, Efficiency 0.41, Capital Cost 146916.38859501746 |
| Store | hydrogen storage | hydrogen | | hydrogen storage | E Nom Extendable, E Cyclic, Capital Cost 187.40297262504282 |

![Add electrolysis](images/walkthroughs/pypsa-capacity-expansion-single-node/14-add-electrolysis.png)

![Add store](images/walkthroughs/pypsa-capacity-expansion-single-node/15-add-store.png)

### 8. Save the components

The draft holds 19 changes. Click **Save version…**, give it the title `Components as upstream writes them`, and click **Save version**.

![Draft](images/walkthroughs/pypsa-capacity-expansion-single-node/16-draft.png)

### 9. Load the three series from the same file

Each series is one column of `time-series-3h.csv`. On the row, click **Add series** in the cell, then **Load from CSV**, choose the file and pick the **Value column**. The fit reads "Same resolution, so nothing is filled". Click **Load 2,920 values**.

| Grid | Row | Column | Value column |
|---|---|---|---|
| Load | demand | P Set | load_mw |
| Generator | wind | P Max Pu | wind_pu |
| Generator | solar | P Max Pu | pv_pu |

![Load series from CSV](images/walkthroughs/pypsa-capacity-expansion-single-node/17-load-series-csv.png)

![Series loaded](images/walkthroughs/pypsa-capacity-expansion-single-node/18-series-loaded.png)

### 10. Run the model

Click **Run…** in the header. Keep Method **Optimize** and the defaults, and click **Run**. Follow the run until it succeeds: the objective is upstream's.

![Run button](images/walkthroughs/pypsa-capacity-expansion-single-node/19-run-button.png)

![Run dialog](images/walkthroughs/pypsa-capacity-expansion-single-node/20-run-dialog.png)

![Run succeeded](images/walkthroughs/pypsa-capacity-expansion-single-node/21-run-succeeded.png)

### 11. Read the sizes

From the run page, open **Components**, then each type in the sidebar: P Nom Opt and E Nom Opt hold the sizes.

![Generator capacity](images/walkthroughs/pypsa-capacity-expansion-single-node/22-generator-capacity.png)

![Battery capacity](images/walkthroughs/pypsa-capacity-expansion-single-node/23-battery-capacity.png)

![Link capacity](images/walkthroughs/pypsa-capacity-expansion-single-node/24-link-capacity.png)

![Store capacity](images/walkthroughs/pypsa-capacity-expansion-single-node/25-store-capacity.png)

### 12. Costs, energy and prices

On the network page, click **Open statistics**. Capex, opex and energy match upstream: the load reads 66.27 TWh for the year.

![Statistics](images/walkthroughs/pypsa-capacity-expansion-single-node/26-statistics.png)

### 13. Count the hours and work out the price

Click **Add custom statistic** twice: `hours_covered` with Expression `total_timestep_weight()`, and `electricity_price` in `currency/MWh` with Expression `mean(Bus["electricity"].marginal_price)`. The panel previews each value. Click **Save**.

| Name | Unit | Expression | Value |
|---|---|---|---|
| hours_covered | | `total_timestep_weight()` | 8,760 |
| electricity_price | currency/MWh | `mean(Bus["electricity"].marginal_price)` | 139.501934 |

![Price statistic](images/walkthroughs/pypsa-capacity-expansion-single-node/27-price-statistic.png)

![Custom statistics](images/walkthroughs/pypsa-capacity-expansion-single-node/28-custom-statistics.png)

![History after the statistics](images/walkthroughs/pypsa-capacity-expansion-single-node/29-history.png)

### 14. Read the price and the hydrogen level

Open the **Bus** grid and click the electricity row's Marginal Price chip: its mean is the price. Then open the **Store** grid and click the hydrogen storage row's E chip: the store fills from February to October.

![Electricity price](images/walkthroughs/pypsa-capacity-expansion-single-node/30-electricity-price.png)

![Hydrogen level](images/walkthroughs/pypsa-capacity-expansion-single-node/31-hydrogen-level.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, upstream's code on the same files, snapshot weight 3. Its
objective and capacities equal the published ones on docs.pypsa.org (total 10.13258693
bn EUR, wind 32.583318 GW, store 3,672.19 GWh).

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| Battery capital cost from the calculator (step 6) | 80,056.73865830776 | 80,056.73865830776 | Yes |
| Objective (step 10) | 10,132,586,933.378593 | 10,132,586,933.378593 | Yes |
| Wind | 32,583.318314 MW | 32,583.318314 MW | Yes |
| Solar | 26,089.521123 MW | 26,089.521123 MW | Yes |
| Battery | 14,047.946668 MW | 14,047.946668 MW | Yes |
| Electrolysis | 3,118.498489 MW | 3,118.498489 MW | Yes |
| Turbine | 9,692.63366 MW | 9,692.633660 MW | Yes |
| Hydrogen store | 3,672,190.854893 MWh | 3,672,190.854893 MWh | Yes |
| Capex: wind, solar, battery | 4.180646, 1.684343, 1.124633 G | same | Yes |
| Capex: electrolysis, turbine, store | 0.739954, 1.424007, 0.688179 G | same | Yes |
| Load shedding opex | 290.824885 M | 290.824885 M | Yes |
| Load withdrawal | 66.266089 TWh | 66.266088 TWh | Yes (2e-8) |
| Hours covered | 8,760 | 8,760 | Yes |
| Mean electricity price | 139.501934 currency/MWh | 139.501934 EUR/MWh | Yes |

The UI reproduces upstream's objective, every capacity, the costs, the energy and the
price to the digit, in one run with no hand rescaling.

## Bugs

- [#2107](https://github.com/transition-zero/tz-ps-composer/issues/2107) The cost calculator ignores snapshot weightings: it scales to 2,920 / 8,760 on a network weighted 3 (open)
- [#2106](https://github.com/transition-zero/tz-ps-composer/issues/2106) Saving a custom statistic adds a version titled "replace derived values" (open)
- [#1775](https://github.com/transition-zero/tz-ps-composer/issues/1775) After a second run, a grid opened before it shows the first run's outputs under the new run's name (closed)
- [#1773](https://github.com/transition-zero/tz-ps-composer/issues/1773) After a run succeeds, the network page and header can still show it as Running or Run queued (closed)
- [#1776](https://github.com/transition-zero/tz-ps-composer/issues/1776) After a custom statistic is saved, History shows Unknown version until the page is reloaded (closed)
- [#1788](https://github.com/transition-zero/tz-ps-composer/issues/1788) With unsaved changes, the sidebar breaks the network's name mid-word (closed)
- [#1782](https://github.com/transition-zero/tz-ps-composer/issues/1782) Timestep labels read from a CSV show :00 seconds (closed)
- [#1711](https://github.com/transition-zero/tz-ps-composer/issues/1711) A long unit is cut off in the Add sheet: Marginal Cost Quadratic reads currency/MW… (closed)
- [#1712](https://github.com/transition-zero/tz-ps-composer/issues/1712) History shows a raw request id (request urn:uuid:…) under a version with no description (closed)

## Missing features

- [#1801](https://github.com/transition-zero/tz-ps-composer/issues/1801) No energy balance chart, and no sum of one attribute across components over time (open)
- [#1526](https://github.com/transition-zero/tz-ps-composer/issues/1526) Epic: Keep snapshot weightings, show them and solve with them (open)
- [#1795](https://github.com/transition-zero/tz-ps-composer/issues/1795) A capital cost with several parts cannot be entered in the cost calculator (open)
- [#1539](https://github.com/transition-zero/tz-ps-composer/issues/1539) Add a storage energy capacity measure in MWh (closed)

## Hard to do

- [#2104](https://github.com/transition-zero/tz-ps-composer/issues/2104) Built-in statistics cut off their headers and put Opex past the right edge at 1440 px (open)
- [#1797](https://github.com/transition-zero/tz-ps-composer/issues/1797) Rows with different values need one Add component sheet each (open)
- [#1789](https://github.com/transition-zero/tz-ps-composer/issues/1789) There is no route to an empty type's grid, and so to its Import (closed)
- [#1095](https://github.com/transition-zero/tz-ps-composer/issues/1095) Hold series edits locally with the component draft and save them together (closed)
