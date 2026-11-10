# Capacity expansion, single node: wind, solar, a battery and hydrogen for one electricity node

Built with [b59f6b545](https://github.com/transition-zero/tz-ps-composer/commit/b59f6b5458c141b2d87647133a500a7ece412d39) on 10 Nov 2026.

[All walkthroughs](Walkthroughs)

https://github.com/user-attachments/assets/4606f2a8-1f1f-49f5-9e69-2ed5211294fd

## What it models

PyPSA's [1-Node Capacity Expansion](https://docs.pypsa.org/latest/examples/capacity-expansion-planning-single-node/)
([notebook at v1.4.0](https://github.com/PyPSA/PyPSA/blob/v1.4.0/docs/examples/capacity-expansion-planning-single-node.ipynb)).
One electricity bus has one year of load (2019, peak 10,901 MW). The model sizes wind,
solar, a 3-hour battery and a hydrogen chain (electrolysis, an underground store and a
turbine) at least cost. Load shedding at 2,000 EUR/MWh keeps it feasible.

Upstream keeps every third hour of the year: 2,920 timesteps, each weighted 3 hours
(`n.snapshot_weightings = 3`). The UI has no snapshot weighting, so the run in step 9
answers for weight 1, and steps 11 and 12 rescale the model by hand to get upstream's
answer.

**Data.** The series are upstream's own file
(`https://tubcloud.tu-berlin.de/s/9toBssWEdaLgHzq/download/time-series.csv`), cut to every
third row by a scratch script, as upstream does with `[::3]`. `carriers.csv` holds
upstream's carrier colours. The costs are upstream's `technology-data` `costs_2030.csv`,
worked into a capital cost per MW as upstream does:
`(annuity(0.07, lifetime) + FOM / 100) × investment`. The battery's is a 10-year inverter
plus 3 × a 25-year store, added up by hand.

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

### 3. Add the carriers

**Add component → Carrier.** Name: `electricity`, Color: `grey`. Click **Add to draft**. The network page now lists Carrier: open it, click **Import**, choose `carriers.csv`, and click **Add 8**.

![Add carrier](images/walkthroughs/pypsa-capacity-expansion-single-node/04-add-carrier.png)

![Carrier in the draft](images/walkthroughs/pypsa-capacity-expansion-single-node/05-carrier-in-draft.png)

![Import carriers](images/walkthroughs/pypsa-capacity-expansion-single-node/06-import-carriers.png)

### 4. Add the buses, the load and the generators

**Add component**, one sheet each, with the values in the table. Type Capital Cost straight in: the cost calculator would scale it to 2,920 of 8,760 hours.

| Type | Name | Bus | Carrier | Values |
|---|---|---|---|---|
| Bus | electricity | | electricity | |
| Bus | hydrogen | | hydrogen | |
| Load | demand | electricity | | (series in step 8) |
| Generator | load shedding | electricity | load shedding | P Nom 10901.16, Marginal Cost 2000 |
| Generator | wind | electricity | wind | P Nom Extendable, Capital Cost 128306.33032200082 |
| Generator | solar | electricity | solar | P Nom Extendable, Capital Cost 64560.14335577917 |

![Add wind](images/walkthroughs/pypsa-capacity-expansion-single-node/07-add-wind.png)

![Cost calculator](images/walkthroughs/pypsa-capacity-expansion-single-node/08-cost-calculator.png)

### 5. Add the battery

**Add component → StorageUnit.** Name `battery storage`, Bus `electricity`, Carrier `battery storage`. Tick **P Nom Extendable** and **Cyclic State Of Charge**. Max Hours `3`, Capital Cost `80056.73865830776`, Efficiency Store `0.96`, Efficiency Dispatch `0.96`.

![Add battery](images/walkthroughs/pypsa-capacity-expansion-single-node/09-add-battery.png)

### 6. Add the hydrogen chain

**Add component → Link** for the electrolysis and the turbine, and **Store** for the hydrogen storage, with the values in the table.

| Type | Name | Bus0 / Bus | Bus1 | Carrier | Values |
|---|---|---|---|---|---|
| Link | electrolysis | electricity | hydrogen | electrolysis | P Nom Extendable, Efficiency 0.6217, Capital Cost 237278.87451815803 |
| Link | turbine | hydrogen | electricity | turbine | P Nom Extendable, Efficiency 0.41, Capital Cost 146916.38859501746 |
| Store | hydrogen storage | hydrogen | | hydrogen storage | E Nom Extendable, E Cyclic, Capital Cost 187.40297262504282 |

![Add electrolysis](images/walkthroughs/pypsa-capacity-expansion-single-node/10-add-electrolysis.png)

![Add store](images/walkthroughs/pypsa-capacity-expansion-single-node/11-add-store.png)

### 7. Save the components

The draft holds 19 changes. Click **Save version…**, give it the title `Components as upstream writes them`, and click **Save version**.

![Draft](images/walkthroughs/pypsa-capacity-expansion-single-node/12-draft.png)

### 8. Load the three series from the same file

Each series is one column of `time-series-3h.csv`. On the row, click **Add series** in the cell, then **Load from CSV**, choose the file and pick the **Value column**. The fit reads "Same resolution, so nothing is filled". Click **Load 2,920 values**.

| Grid | Row | Column | Value column |
|---|---|---|---|
| Load | demand | P Set | load_mw |
| Generator | wind | P Max Pu | wind_pu |
| Generator | solar | P Max Pu | pv_pu |

![Load series from CSV](images/walkthroughs/pypsa-capacity-expansion-single-node/13-load-series-csv.png)

![Series loaded](images/walkthroughs/pypsa-capacity-expansion-single-node/14-series-loaded.png)

### 9. Run the model as upstream writes it

Click **Run…** in the header. Keep Method **Optimize** and the defaults, and click **Run**. Follow the run until it succeeds.

![Run button](images/walkthroughs/pypsa-capacity-expansion-single-node/15-run-button.png)

![Run dialog](images/walkthroughs/pypsa-capacity-expansion-single-node/16-run-dialog.png)

![Run as written](images/walkthroughs/pypsa-capacity-expansion-single-node/17-run-as-written.png)

### 10. Why the answer is wrong

The time axis says "Every 3 hours", but the model counts every timestep as one hour, so it holds one third of the year's energy against a full year of capacity costs. Upstream weights each timestep 3 hours. There is no field for that, and nothing on the run warns.

![Time axis step](images/walkthroughs/pypsa-capacity-expansion-single-node/18-time-axis-step.png)

### 11. Rescale the model to one-hour timesteps

Scale each cost per MWh by 3 and each energy size by 1/3: set load shedding's Marginal Cost to `6000`, the battery's Max Hours to `1` and the store's Capital Cost to `562.2089178751285`. Double-click a cell to edit it. Save the draft as `Workaround for 3-hour timesteps`.

| Grid | Row | Column | From | To |
|---|---|---|---|---|
| Generator | load shedding | Marginal Cost | 2000 | 6000 |
| StorageUnit | battery storage | Max Hours | 3 | 1 |
| Store | hydrogen storage | Capital Cost | 187.40297262504282 | 562.2089178751285 |

![Enter opens the series panel](images/walkthroughs/pypsa-capacity-expansion-single-node/19-enter-opens-series.png)

![Edit marginal cost](images/walkthroughs/pypsa-capacity-expansion-single-node/20-edit-marginal-cost.png)

![Save the workaround](images/walkthroughs/pypsa-capacity-expansion-single-node/21-save-workaround.png)

### 12. Run again

**Run… → Run**, and follow the run until it succeeds.

![Run with the workaround](images/walkthroughs/pypsa-capacity-expansion-single-node/22-run-workaround.png)

### 13. Read the sizes

From the run page, open **Components**, then each type in the sidebar: P Nom Opt and E Nom Opt hold the sizes. Reload a grid you opened before this run, or it shows the first run's sizes. The store's size is in rescaled units; multiply it by 3.

![Generator grid before a reload](images/walkthroughs/pypsa-capacity-expansion-single-node/23-generator-capacity-stale.png)

![Generator capacity](images/walkthroughs/pypsa-capacity-expansion-single-node/24-generator-capacity.png)

![Battery capacity](images/walkthroughs/pypsa-capacity-expansion-single-node/25-battery-capacity.png)

![Link capacity](images/walkthroughs/pypsa-capacity-expansion-single-node/26-link-capacity.png)

![Store capacity](images/walkthroughs/pypsa-capacity-expansion-single-node/27-store-capacity.png)

### 14. Costs, energy and prices

On the network page, click **Open statistics**. Capex and opex are right as they stand. Supply and withdrawal are one third of the real energy: the load reads 22.088696 TWh for a 66.27 TWh year.

![Statistics](images/walkthroughs/pypsa-capacity-expansion-single-node/28-statistics.png)

### 15. Count the hours and work out the price

Click **Add custom statistic** twice: `hours_covered` with Expression `total_timestep_weight()`, and `electricity_price` in `currency/MWh` with Expression `mean(Bus["electricity"].marginal_price) / 3`. The panel previews each value. Click **Save**.

| Name | Unit | Expression | Value |
|---|---|---|---|
| hours_covered | | `total_timestep_weight()` | 2,920 |
| electricity_price | currency/MWh | `mean(Bus["electricity"].marginal_price) / 3` | 139.501934 |

![Price statistic](images/walkthroughs/pypsa-capacity-expansion-single-node/29-price-statistic.png)

![Custom statistics](images/walkthroughs/pypsa-capacity-expansion-single-node/30-custom-statistics.png)

![History after the statistics](images/walkthroughs/pypsa-capacity-expansion-single-node/31-history.png)

### 16. Read the price and the hydrogen level

Open the **Bus** grid and click the electricity row's Marginal Price chip: its mean divided by 3 is the price. Then open the **Store** grid and click the hydrogen storage row's E chip: the store fills from February to October.

![Electricity price](images/walkthroughs/pypsa-capacity-expansion-single-node/32-electricity-price.png)

![Hydrogen level](images/walkthroughs/pypsa-capacity-expansion-single-node/33-hydrogen-level.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, upstream's code on the same files, snapshot weight 3. Its
objective and capacities equal the published ones on docs.pypsa.org (total 10.13258693
bn EUR, wind 32.583318 GW, store 3,672.19 GWh). The first row compares with PyPSA on the
same inputs at weight 1, which is the model the UI solves as written.

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| Objective as written (step 9) | 7,859,735,241.617269 | 7,859,735,241.617269 at weight 1; 10,132,586,933.38 at weight 3 | Yes at weight 1; 22% below upstream |
| Objective, rescaled (step 12) | 10,132,586,933.378561 | 10,132,586,933.378593 | Yes (3e-15) |
| Wind | 32,583.318314 MW | 32,583.318314 MW | Yes |
| Solar | 26,089.521123 MW | 26,089.521123 MW | Yes |
| Battery | 14,047.946668 MW | 14,047.946668 MW | Yes |
| Electrolysis | 3,118.498489 MW | 3,118.498489 MW | Yes |
| Turbine | 9,692.63366 MW | 9,692.633660 MW | Yes |
| Hydrogen store | 1,224,063.618298 × 3 = 3,672,190.854894 MWh | 3,672,190.854893 MWh | Yes |
| Mean electricity price | 418.505801 / 3 = 139.501934 currency/MWh | 139.501934 EUR/MWh | Yes |
| Capex: wind, solar, battery | 4.180646, 1.684343, 1.124633 G | same | Yes |
| Capex: electrolysis, turbine, store | 0.739954, 1.424007, 0.688179 G | same | Yes |
| Load shedding opex | 290.824885 M | 290.824885 M | Yes |

With the hand rescaling, the UI reproduces upstream's objective, every capacity, the costs
and the price to the digit. As written, it gives PyPSA's weight-1 answer, 22% below
upstream's.

## Bugs

- [#1775](https://github.com/transition-zero/tz-ps-composer/issues/1775) After a second run, a grid opened before it shows the first run's outputs under the new run's name (open)
- [#1773](https://github.com/transition-zero/tz-ps-composer/issues/1773) After a run succeeds, the network page and header can still show it as Running or Run queued (open)
- [#1776](https://github.com/transition-zero/tz-ps-composer/issues/1776) After a custom statistic is saved, History shows Unknown version until the page is reloaded (open)
- [#1788](https://github.com/transition-zero/tz-ps-composer/issues/1788) With unsaved changes, the sidebar breaks the network's name mid-word (open)
- [#1782](https://github.com/transition-zero/tz-ps-composer/issues/1782) Timestep labels read from a CSV show :00 seconds (open)
- [#1711](https://github.com/transition-zero/tz-ps-composer/issues/1711) A long unit is cut off in the Add sheet: Marginal Cost Quadratic reads currency/MW… (open)
- [#1712](https://github.com/transition-zero/tz-ps-composer/issues/1712) History shows a raw request id (request urn:uuid:…) under a version with no description (open)

## Missing features

- [#1526](https://github.com/transition-zero/tz-ps-composer/issues/1526) Epic: Keep snapshot weightings, show them and solve with them (open)
- [#1795](https://github.com/transition-zero/tz-ps-composer/issues/1795) A capital cost with several parts cannot be entered in the cost calculator (open)
- [#1539](https://github.com/transition-zero/tz-ps-composer/issues/1539) Add a storage energy capacity measure in MWh (open)
- [#1801](https://github.com/transition-zero/tz-ps-composer/issues/1801) No energy balance chart, and no sum of one attribute across components over time (open)

## Hard to do

- [#1790](https://github.com/transition-zero/tz-ps-composer/issues/1790) Enter on a series-capable number cell opens the series panel, not the editor (open)
- [#1789](https://github.com/transition-zero/tz-ps-composer/issues/1789) There is no route to an empty type's grid, and so to its Import (open)
- [#1095](https://github.com/transition-zero/tz-ps-composer/issues/1095) Hold series edits locally with the component draft and save them together (open)
- [#1797](https://github.com/transition-zero/tz-ps-composer/issues/1797) Rows with different values need one Add component sheet each (open)
- [#1800](https://github.com/transition-zero/tz-ps-composer/issues/1800) Built-in statistics put Capex, Opex and Revenue past the right edge at 1440 px (open)
