# Capacity expansion: one electricity node with hydrogen

Built with dmg/20261108 (455f4f3f6): #1586, #1587, #1617, #1642–#1649

[All walkthroughs](Walkthroughs)

## What it models

PyPSA's [1-Node Capacity Expansion](https://docs.pypsa.org/latest/examples/capacity-expansion-planning-single-node/)
([notebook at v1.4.0](https://github.com/PyPSA/PyPSA/blob/v1.4.0/docs/examples/capacity-expansion-planning-single-node.ipynb)).
One electricity bus has one year of load (2019, peak 10,901 MW). The model sizes wind,
solar, a 3-hour battery, and a hydrogen chain: electrolysis, an underground store and a
turbine. Load shedding at 2,000 EUR/MWh keeps it feasible.

Upstream keeps every third hour of the year: 2,920 timesteps, **each weighted 3 hours**
(`n.snapshot_weightings = 3`). The UI has no snapshot weighting. Step 9 shows the wrong
answer this gives, and step 10 the workaround.

**Data.** The series are upstream's own file
(`https://tubcloud.tu-berlin.de/s/9toBssWEdaLgHzq/download/time-series.csv`), cut to every
third row in a scratch script, as upstream does with `[::3]`. The costs are upstream's
`technology-data` `costs_2030.csv`, worked into a capital cost per MW as upstream does:
`(annuity(0.07, lifetime) + FOM / 100) × investment`.

| Component | Capital Cost (currency/MW, or /MWh for the store) | Other values |
|---|---|---|
| wind | 128306.33032200082 | Marginal Cost 0 |
| solar | 64560.14335577917 | Marginal Cost 0 |
| battery storage | 80056.73865830776 (inverter, 10 years, plus 3 × storage, 25 years) | Max Hours 3, Efficiency Store and Dispatch 0.96 |
| electrolysis | 237278.87451815803 | Efficiency 0.6217 |
| turbine | 146916.38859501746 (OCGT cost / 0.41) | Efficiency 0.41 |
| hydrogen storage | 187.40297262504282 | |
| load shedding | | P Nom 10901.16, Marginal Cost 2000 |

Wind and solar have Marginal Cost 0. Upstream writes `VOM + fuel / efficiency`; these
technologies have no fuel, so the sum is NaN and PyPSA reads it as 0.

The Python version is
`docs/examples/pypsa/capacity-expansion-planning-single-node/plan_capacity_for_one_electricity_node.ipynb`.

## Steps

### 1. Create the network with the time axis from the series file

**New project**: `Capacity expansion, single node`. **New network**: `Electricity and
hydrogen`, framework `PyPSA`. Under **Time axis**, choose **Upload CSV** and pick
`time-series-3h.csv`. It reports "2,920 timesteps · header "timestamp" skipped · no
repeats".

**Create network** is off screen again. Click in **Name** and press **Enter**.

![New network](images/walkthroughs/cem-1-node/01-new-network.png)

The network page shows 2,920 timesteps, **Step: Every 3 hours**. There is no field for
how many hours a timestep stands for.

### 2. Import the carriers

Upstream gives each carrier a colour. Open **Carrier** and click **Import** with
`carriers.csv`:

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

The review lists 9 new rows. Click **Add 9**.

![Import carriers](images/walkthroughs/cem-1-node/02-import-carriers.png)

### 3. Add the buses, the load and the generators

**Add component**, one sheet each:

| Type | Name | Bus | Carrier | Values |
|---|---|---|---|---|
| Bus | electricity | | electricity | |
| Bus | hydrogen | | hydrogen | |
| Load | demand | electricity | | (series in step 7) |
| Generator | load shedding | electricity | load shedding | P Nom 10901.16, Marginal Cost 2000 |
| Generator | wind | electricity | wind | P Nom Extendable, Capital Cost 128306.33032200082 |
| Generator | solar | electricity | solar | P Nom Extendable, Capital Cost 64560.14335577917 |

Type Capital Cost straight in. The cost calculator has no field for fixed operating cost
(FOM), so it cannot make upstream's figure.

![Add wind](images/walkthroughs/cem-1-node/03-add-wind.png)

### 4. Add the battery

**Add component → StorageUnit**. Name `battery storage`, Bus `electricity`, Carrier
`battery storage`. Tick **P Nom Extendable** and **Cyclic State Of Charge**. Max Hours `3`,
Capital Cost `80056.73865830776`, Efficiency Store `0.96`, Efficiency Dispatch `0.96`.

![Add battery](images/walkthroughs/cem-1-node/04-add-battery.png)

### 5. Add the hydrogen chain

| Type | Name | Bus0 / Bus | Bus1 | Carrier | Values |
|---|---|---|---|---|---|
| Link | electrolysis | electricity | hydrogen | electrolysis | P Nom Extendable, Efficiency 0.6217, Capital Cost 237278.87451815803 |
| Link | turbine | hydrogen | electricity | turbine | P Nom Extendable, Efficiency 0.41, Capital Cost 146916.38859501746 |
| Store | hydrogen storage | hydrogen | | hydrogen storage | E Nom Extendable, E Cyclic, Capital Cost 187.40297262504282 |

![Add electrolysis](images/walkthroughs/cem-1-node/05-add-electrolysis.png)

![Add store](images/walkthroughs/cem-1-node/06-add-store.png)

### 6. Save the components

The draft holds 19 changes. **Save version…** with the title `Components as upstream
writes them`. Save before step 7: **Add series** is disabled in the draft.

![Network saved](images/walkthroughs/cem-1-node/07-network-saved.png)

### 7. Load the three series from the same file

Each series comes from one column of `time-series-3h.csv`:

| Grid | Row | Column | Value column |
|---|---|---|---|
| Load | demand | P Set | load_mw |
| Generator | wind | P Max Pu | wind_pu |
| Generator | solar | P Max Pu | pv_pu |

On the row, click **Add series**, then **Load from CSV**, choose the file and pick the
**Value column**. The fit box reads "Same resolution, so nothing is filled". Click **Load
2,920 values**.

![Load series from CSV](images/walkthroughs/cem-1-node/08-load-series-csv.png)

Wind shows 2,920 values, min 0.0002, max 0.9693, mean 0.229162. Each load saves its own
version, so this step adds three.

![Series loaded](images/walkthroughs/cem-1-node/09-series-loaded.png)

### 8. Run the model as upstream writes it

**Run…**, keep the defaults, **Run**. It finishes in 16 s (solve 7.7 s). The objective is
**7,859,735,241.62**. Upstream's is **10,132,586,933.38**.

![Run as written](images/walkthroughs/cem-1-node/10-run-as-written.png)

### 9. Why the answer is wrong

The UI counts every timestep as one hour, though the time axis says "Every 3 hours". The
model therefore holds one third of the year's energy and costs against a full year of
capacity costs. It sizes wind at 25,024 MW against 32,583 MW, and the turbine at 2,826 MW
against 9,693 MW. Nothing warns. A statistic shows it: `hours()` returns 2,920.

7,859,735,241.62 is exactly PyPSA's answer for the same inputs with weight 1, so the
translation is right and only the weighting is lost.

### 10. Rescale the model to one-hour timesteps

Multiply every cost per MWh of energy by 3, and shrink every energy size by 3:

| Grid | Row | Column | From | To | Why |
|---|---|---|---|---|---|
| Generator | load shedding | Marginal Cost | 2000 | 6000 | each timestep's energy costs 3 hours |
| StorageUnit | battery storage | Max Hours | 3 | 1 | one timestep of dispatch is 3 hours |
| Store | hydrogen storage | Capital Cost | 187.40297262504282 | 562.2089178751285 | one stored unit is 3 MWh |

Wind and solar have Marginal Cost 0, so they stay. Capital costs per MW stay.

Edit in the grid: click the cell, press **Enter**, type, press **Enter**. Double-clicking
a Marginal Cost cell opens the series panel instead, because **Add series** fills its right
half.

![Edit marginal cost](images/walkthroughs/cem-1-node/11-edit-marginal-cost.png)

Save the draft as `Workaround for 3-hour timesteps`.

This works only because upstream gives Capital Cost by hand. The Overnight Cost, Discount
Rate, Lifetime and Fom Cost fields are a trap here: PyPSA scales that annuity by the hours
modelled over 8,760, so at weight 1 it charges a third (`docs/examples/pypsa/COVERAGE.md`,
gap 1).

### 11. Run again

**Run…** → **Run**. 16 s (solve 7.1 s). Objective **10,132,586,933.378561**.

![Run with workaround](images/walkthroughs/cem-1-node/12-run-workaround.png)

### 12. Read the sizes

P Nom Opt and E Nom Opt are next to P Nom and E Nom in each grid.

| Grid | Row | P Nom Opt / E Nom Opt |
|---|---|---|
| Generator | wind | 32,583.318314 MW |
| Generator | solar | 26,089.521123 MW |
| StorageUnit | battery storage | 14,047.946668 MW |
| Link | electrolysis | 3,118.498489 MW |
| Link | turbine | 9,692.63366 MW |
| Store | hydrogen storage | 1,224,063.618298, × 3 = 3,672,190.85 MWh |

The store's size is in the rescaled units; multiply by 3.

![Generator capacity](images/walkthroughs/cem-1-node/13-generator-capacity.png)

![Battery capacity](images/walkthroughs/cem-1-node/14-battery-capacity.png)

![Link capacity](images/walkthroughs/cem-1-node/15-link-capacity.png)

![Store capacity](images/walkthroughs/cem-1-node/16-store-capacity.png)

### 13. Costs, energy and prices

Open **Statistics**. Capex and opex in the built-in table are right as they stand. Supply
and withdrawal are one third of the real energy: the load reads 22.088696 TWh, which is
66.27 TWh. The Store row shows "—" for optimal_capacity.

Add two custom statistics:

| Name | Unit | Expression | Value |
|---|---|---|---|
| hours_covered | | `hours()` | 2,920 |
| electricity_price | currency/MWh | `mean(Bus[name="electricity"].marginal_price) / 3` | 139.501934 |

`hours()` is renamed `total_timestep_weight()` in a later build.

![Statistics](images/walkthroughs/cem-1-node/17-statistics.png)

The price series (**Bus** grid, electricity row, Marginal Price chip) has mean 418.505801
and max 6,000. Divide by 3: 139.50 and 2,000.

![Electricity price](images/walkthroughs/cem-1-node/18-electricity-price.png)

The hydrogen store (**Store** grid, E chip) fills from February to October and empties
in November. The y-axis labels lose their leading digits and read "00,000".

![Hydrogen level](images/walkthroughs/cem-1-node/19-hydrogen-level.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, upstream's code on the same files, snapshot weight 3. Its
objective and capacities equal the published ones on docs.pypsa.org (total 10.13258693
bn EUR, wind 32.583318 GW, store 3,672.19 GWh).

| Quantity | UI (step 11) | PyPSA | Match |
|---|---|---|---|
| Objective | 10,132,586,933.378561 | 10,132,586,933.378593 | Yes (3e-15) |
| Wind | 32,583.318314 MW | 32,583.318314 MW | Yes |
| Solar | 26,089.521123 MW | 26,089.521123 MW | Yes |
| Battery | 14,047.946668 MW | 14,047.946668 MW | Yes |
| Electrolysis | 3,118.498489 MW | 3,118.498489 MW | Yes |
| Turbine | 9,692.63366 MW | 9,692.633660 MW | Yes |
| Hydrogen store | 1,224,063.618298 × 3 | 3,672,190.854893 MWh | Yes |
| Mean electricity price | 418.505801 / 3 = 139.501934 | 139.501934 | Yes |
| Capex: wind, solar, battery | 4.180646, 1.684343, 1.124633 G | same | Yes |
| Capex: electrolysis, turbine, store | 0.739954, 1.424007, 0.688179 G | same | Yes |
| Load shedding opex | 290.824885 M | 290.824885 M | Yes |
| Electrolysis use | 5.218993 × 3 = 15.657 TWh | 15.657 TWh | Yes |
| Turbine output | 1.330306 × 3 = 3.991 TWh | 3.991 TWh | Yes |
| Wind + solar output | (17.723303 + 8.449439) × 3 = 78.518 TWh | 78.518 TWh | Yes |
| Wind output alone | 53.17 TWh | 52.91 TWh | No, see below |
| Objective as written (step 8) | 7,859,735,241.617269 | 7,859,735,241.617269 at weight 1 | Yes, but not upstream's answer |

The wind and solar split differs. Both cost 0 per MWh, so the solver may curtail either,
and many dispatches reach the same cost. The total, the capacities and every cost match.

The model has no emissions limit, so there is no shadow price to compare.

## Missing features

- **Snapshot weighting.** The time axis knows each step is 3 hours but counts 1. There is
  no field for it on the time axis, in **Edit time axis** or in the run options.
- **Fixed operating cost in the cost calculator.** Upstream's capital cost is annuity plus
  FOM. The calculator takes overnight cost, rate and lifetime only.
- **A capital cost with several parts** (again). The battery's 10-year inverter and
  25-year storage are added up by hand.
- **Store capacity in the built-in statistics.** optimal_capacity reads "—" for the
  hydrogen store; upstream lists 3,672 GWh.
- **An energy balance chart** (again). Upstream plots the electricity balance over time.

## Hard to do

- **The wrong answer is silent.** Run 1 succeeds with an objective 22% low and a turbine a
  third of the size. Nothing on the time axis, the run dialog or the result says the
  timesteps are weighted 1 hour.
- **The workaround is a rule per cost type.** Marginal costs × 3, Max Hours ÷ 3, store
  cost × 3, hand-made Capital Cost unchanged, overnight costs × 3 (not used here). Then
  store sizes and energies × 3, prices ÷ 3. A wrong factor gives a wrong plan with no
  error.
- **Every energy statistic must be rescaled by hand.** Supply, withdrawal, prices and
  `hours()` are in timestep units.
- **Double-click on a series-capable cell opens the series panel**, not the editor. Use
  **Enter**.
- **Chart y-axis labels are cut** above 100,000: the hydrogen level's axis reads
  "00,000".
- **Custom statistics save versions at once**, titled "replace derived values" (v10 and v11
  here), next to the versions that hold the model.
- Recurring: **Create network** off screen after a CSV time axis; **Add series** disabled in
  the draft; each CSV series load saves its own version; the sidebar reads "0 components"
  with 19 unsaved changes; one sheet per component when values differ; the import review
  lists names only; the series table prints full float precision (364107.91776409664).
