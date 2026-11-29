# Capacity expansion: three regions of Australia

[All walkthroughs](Walkthroughs)

## What it models

PyPSA's [3-Node Capacity Expansion](https://docs.pypsa.org/latest/examples/3-node-cem/)
([notebook at v1.4.0](https://github.com/PyPSA/PyPSA/blob/v1.4.0/docs/examples/3-node-cem.ipynb)).
Victoria (VIC), South Australia (SA) and New South Wales (NSW) each have their 2011 load.
The model sizes wind and solar in each region, with load shedding at 3,000 AUD/MWh. It is
solved three times on one growing network:

1. wind, solar and load shedding only;
2. plus hydrogen (electrolysis, store, turbine) and batteries (charger, store, discharger),
   with each charger sized at 0.95 × its discharger;
3. plus three bidirectional HVDC links.

Upstream keeps every third hour of the year: 2,920 timesteps, each weighted 3 hours
(`n.snapshot_weightings = 3`). Step 3 sets the same weightings from the time axis's
spacing, so every value is typed as upstream writes it and each run gives upstream's
answer. Upstream solves with Gurobi; the UI and the reference use HiGHS.

**Data.** Upstream's two files, `australia-example-p_set.csv` and
`australia-example-p_max_pu.csv` from tubcloud.tu-berlin.de, cut to every third row, as
upstream does with `[::3]`, so that the time axis can be read from the load file. The
p_max_pu file also has its two header rows (region, technology) merged into one, such as
`VIC wind`, and the p_set columns are named as the loads, such as `VIC load`, so that every
column matches by name. The upstream files, the prepared files and the script that makes
them (`prepare.py`) are in the wiki's git repository, in
`walkthroughs/pypsa-capacity-expansion-three-nodes/`.

| Cost | Upstream | capital_cost in the UI |
|---|---|---|
| Wind | annuity(0.05, 30) × 2,000,000 | 130102.87016055314 |
| Solar | annuity(0.05, 30) × 700,000 | 45536.0045561936 |
| Electrolysis | annuity(0.05, 25) × 2,500,000 | 177381.143248074 |
| Turbine | annuity(0.05, 25) × 2,000,000 | 141904.9145984592 |
| Battery charger | annuity(0.05, 10) × 300,000 | 38851.37248963698 |
| Hydrogen storage | annuity(0.05, 30) × 80 | 5.204114806422125 |
| Battery storage | annuity(0.05, 25) × 250,000 | 17738.1143248074 |
| HVDC, per link | annuity(0.05, 40) × 1,000 × km | 40794.712816224484 (VIC-NSW, 700 km), 37880.804757922735 (VIC-SA, 650 km), 67019.88534094022 (NSW-SA, 1,150 km) |

## Steps

### 1. Create the project

On **Home**, click **New project**. Name: `Capacity expansion, three nodes`. Click **Create project**.

![New project](images/walkthroughs/pypsa-capacity-expansion-three-nodes/01-new-project.png)

### 2. Create the network with the time axis from the load file

Click **New network**. Name: `Australia`. Under **Time axis**, choose **Upload CSV** and pick `australia-p_set-3h.csv`: 2,920 steps. Click **Create network**.

The dialog has no framework choice: the server offers PyPSA only.

![New network](images/walkthroughs/pypsa-capacity-expansion-three-nodes/02-new-network.png)

### 3. Weight each timestep 3 hours

On **Overview**, click **Weightings** (1 at every snapshot), then **Weight by spacing**. Weightings now read 3 at every snapshot, as upstream sets them.

The dialog warns first: "Weightings differ from the spacing (3 hours)". Weight by spacing
saves the weightings at once, as a version titled "Weight by spacing".

![Weightings row](images/walkthroughs/pypsa-capacity-expansion-three-nodes/03-weightings-row.png)

![Weight by spacing](images/walkthroughs/pypsa-capacity-expansion-three-nodes/04-weight-by-spacing.png)

![Weightings of 3](images/walkthroughs/pypsa-capacity-expansion-three-nodes/05-weightings.png)

### 4. Import the stage 1 components

Open **Components**. On each type, open the menu beside **Add …**, choose **Import CSV…**, choose the file and click **Import N …**: 14 carriers, 3 buses, 3 loads and 9 generators.

| Type | File | Rows |
|---|---|---|
| Carriers | `cem3-carriers.csv`: name, color, as upstream's 14 carriers | 14 |
| Buses | `cem3-buses-1.csv`: VIC 145.01 / -37.81, SA 138.63 / -34.93, NSW 151.2 / -33.87 (x / y) | 3 |
| Loads | `cem3-loads.csv`: `VIC load`, `SA load`, `NSW load`, on their buses, carrier `load` | 3 |
| Generators | `cem3-generators.csv` | 9 |

`cem3-generators.csv`:

```csv
name,bus,carrier,p_nom,p_nom_extendable,capital_cost,marginal_cost
VIC wind,VIC,wind,,true,130102.87016055314,0.5
SA wind,SA,wind,,true,130102.87016055314,0.5
NSW wind,NSW,wind,,true,130102.87016055314,0.5
VIC solar,VIC,solar,,true,45536.0045561936,
SA solar,SA,solar,,true,45536.0045561936,
NSW solar,NSW,solar,,true,45536.0045561936,
VIC load shedding,VIC,load shedding,9526.119999999999,,,3000
SA load shedding,SA,load shedding,3374.1949999999997,,,3000
NSW load shedding,NSW,load shedding,14552.795,,,3000
```

Load shedding p_nom is each region's hourly peak, as upstream takes it before cutting to
3-hourly. Every type, empty or not, is listed down the left, and the import review lists
each row's values before they are added to the draft.

![Import CSV in the add menu](images/walkthroughs/pypsa-capacity-expansion-three-nodes/06-import-menu.png)

![Import generators](images/walkthroughs/pypsa-capacity-expansion-three-nodes/07-import-generators.png)

![Generators in the draft](images/walkthroughs/pypsa-capacity-expansion-three-nodes/08-generators-draft.png)

### 5. Save stage 1

Click **Save version**, title it `Stage 1: wind, solar and load shedding`, and click **Save v3**.

![Save stage 1](images/walkthroughs/pypsa-capacity-expansion-three-nodes/09-save-stage-1.png)

### 6. Import the series as sheets

On **Loads**, hover VIC load's p_set cell and click **Add series**, then **Open in editor**. Click **Import a sheet** and choose `australia-p_set-3h.csv`: its three columns match the loads by name. Click **Import 3 series**, then **Discard edits** to drop the series added by hand. Do the same on **Generators**, p_max_pu, with `australia-p_max_pu-3h.csv` and **Import 6 series**.

The Series page, where Import a sheet lives, is linked from a column's "N series" badge,
which shows only once a series exists. A series of zeros added by hand to one cell opens
the way; the import then asks to discard it. Each import writes a new version (v4, v5).

![Add series on one cell](images/walkthroughs/pypsa-capacity-expansion-three-nodes/10-add-series.png)

![Open in editor](images/walkthroughs/pypsa-capacity-expansion-three-nodes/11-open-in-editor.png)

Upstream's hourly p_set file, with one column pointed at a load by hand: the count reads
"1 of 3 columns matched", and the fit offers **Mean within the timestep** or **Value at
the timestep**, which is upstream's `[::3]`.

![Hourly file fitted to 3-hourly timesteps](images/walkthroughs/pypsa-capacity-expansion-three-nodes/12-hourly-file-fit.png)

![Import p_set](images/walkthroughs/pypsa-capacity-expansion-three-nodes/13-import-p-set.png)

![Discard the series added by hand](images/walkthroughs/pypsa-capacity-expansion-three-nodes/14-discard-edits.png)

Upstream's p_max_pu file, two header rows as published: the import joins them
(`VIC onwind`, `VIC solar`), so the solar columns match and the `onwind` ones need
pointing at the wind generators.

![Two header rows](images/walkthroughs/pypsa-capacity-expansion-three-nodes/15-two-header-file.png)

![Import p_max_pu](images/walkthroughs/pypsa-capacity-expansion-three-nodes/16-import-p-max-pu.png)

![Series page](images/walkthroughs/pypsa-capacity-expansion-three-nodes/17-series-page.png)

### 7. Run stage 1

Click **Solve**, keep the defaults (Optimize, HiGHS), and click **Solve**. The run's page follows it until it succeeds; hover the objective for its full value.

The objective shows as 3.164 × 10¹⁰; its full value is in the hover title only.

![Solve dialog](images/walkthroughs/pypsa-capacity-expansion-three-nodes/18-solve-dialog.png)

![Stage 1 objective](images/walkthroughs/pypsa-capacity-expansion-three-nodes/19-stage-1-objective.png)

### 8. Read the stage 1 capacities

Open **Components → Generators** with **Results** on. p_nom_opt holds each generator's size.

![Stage 1 generators](images/walkthroughs/pypsa-capacity-expansion-three-nodes/20-stage-1-generators.png)

### 9. Chart the average cost and the VIC price

Open **Visualisation**, click **Add chart**, then **Value → Write a formula…**: Name `average_cost`, Expression `objective() / sum(withdrawal(Load))`, **Apply**. Add a second: `VIC_price`, `mean(Bus[name="VIC"].marginal_price)`. Each chart draws one bar; **Show data** gives its value.

Upstream's average cost sums the 3-hourly load unweighted and divides by 3 again; the
withdrawal here is weighted, so neither formula divides by 3. Show data rounds to three
decimals.

![Average cost formula](images/walkthroughs/pypsa-capacity-expansion-three-nodes/21-average-cost-formula.png)

![Average cost chart](images/walkthroughs/pypsa-capacity-expansion-three-nodes/22-average-cost-chart.png)

![VIC price chart](images/walkthroughs/pypsa-capacity-expansion-three-nodes/23-vic-price-chart.png)

### 10. Add the storage

Under **Components**, click **Advanced fields** to list Links and Stores. Import `cem3-buses-2.csv` on **Buses** (6 buses), `cem3-links-2.csv` on **Links** (12 links: electrolysis, turbine, battery charger and discharger in each region) and `cem3-stores.csv` on **Stores** (6 stores).

Links per region (VIC shown; SA and NSW the same):

| name | bus0 | bus1 | efficiency | capital_cost |
|---|---|---|---|---|
| VIC electrolysis | VIC | VIC hydrogen | 0.7 | 177381.143248074 |
| VIC turbine | VIC hydrogen | VIC | 0.4 | 141904.9145984592 |
| VIC battery charger | VIC | VIC battery | 0.95 | 38851.37248963698 |
| VIC battery discharger | VIC battery | VIC | 0.95 | |

All with p_nom_extendable. Stores: `VIC hydrogen storage` on `VIC hydrogen`, capital_cost
5.204114806422125; `VIC battery storage` on `VIC battery`, 17738.1143248074; both
e_nom_extendable and e_cyclic.

![Advanced fields](images/walkthroughs/pypsa-capacity-expansion-three-nodes/24-advanced-fields.png)

![Import links](images/walkthroughs/pypsa-capacity-expansion-three-nodes/25-import-links.png)

### 11. Tie each charger to its discharger

Upstream adds one constraint for all chargers; here it takes one per region. On **Custom constraints**, click **Add a constraint**: Name `VIC charger ratio`, Expression `sum(Link[name="VIC battery charger"].p_nom) - 0.95 * sum(Link[name="VIC battery discharger"].p_nom) == 0`, **Apply to draft**. Do the same for SA and NSW, then **Save version** as `Stage 2: hydrogen and battery storage`.

Written once over every charger, the expression is refused: "The two sides share no
component. Each side's components are aligned by name".

![One constraint for all chargers](images/walkthroughs/pypsa-capacity-expansion-three-nodes/26-one-constraint-for-all.png)

![Add constraint](images/walkthroughs/pypsa-capacity-expansion-three-nodes/27-add-constraint.png)

![Constraints](images/walkthroughs/pypsa-capacity-expansion-three-nodes/28-constraints.png)

### 12. Run stage 2

Click **Solve** and **Solve**, and follow the run until it succeeds.

![Solve stage 2](images/walkthroughs/pypsa-capacity-expansion-three-nodes/29-solve-stage-2.png)

![Stage 2 objective](images/walkthroughs/pypsa-capacity-expansion-three-nodes/30-stage-2-objective.png)

### 13. Read the stage 2 sizes and duals

With **Results** on, **Links** p_nom_opt holds each link's size and **Stores** e_nom_opt each store's: VIC hydrogen storage holds 3,022,369.7 MWh. On **Custom constraints**, Dual holds each constraint's dual.

The built-in statistics are columns of each grid: **Columns → Statistics**.

![Stage 2 stores](images/walkthroughs/pypsa-capacity-expansion-three-nodes/31-stage-2-stores.png)

![Store statistics](images/walkthroughs/pypsa-capacity-expansion-three-nodes/32-stage-2-store-statistics.png)

![Stage 2 duals](images/walkthroughs/pypsa-capacity-expansion-three-nodes/33-stage-2-duals.png)

### 14. Add the HVDC links

Import `cem3-links-3.csv` on **Links**: VIC-NSW, VIC-SA and NSW-SA, carrier HVDC, extendable, p_min_pu -1 so they run both ways. **Save version** as `Stage 3: HVDC links`.

```csv
name,bus0,bus1,carrier,p_nom_extendable,p_min_pu,capital_cost
VIC-NSW,VIC,NSW,HVDC,true,-1,40794.712816224484
VIC-SA,VIC,SA,HVDC,true,-1,37880.804757922735
NSW-SA,NSW,SA,HVDC,true,-1,67019.88534094022
```

![Import HVDC](images/walkthroughs/pypsa-capacity-expansion-three-nodes/34-import-hvdc.png)

### 15. Run stage 3

Click **Solve** and **Solve**. This solve takes a few minutes.

![Solve stage 3](images/walkthroughs/pypsa-capacity-expansion-three-nodes/35-solve-stage-3.png)

![Stage 3 objective](images/walkthroughs/pypsa-capacity-expansion-three-nodes/36-stage-3-objective.png)

### 16. Read the HVDC sizes and the duals

With **Results** on, **Links** p_nom_opt holds each HVDC link's size; the duals are on **Custom constraints** and the two values on **Visualisation**.

![Stage 3 links](images/walkthroughs/pypsa-capacity-expansion-three-nodes/37-stage-3-links.png)

![Stage 3 duals](images/walkthroughs/pypsa-capacity-expansion-three-nodes/38-stage-3-duals.png)

![Stage 3 average cost](images/walkthroughs/pypsa-capacity-expansion-three-nodes/39-stage-3-average-cost.png)

### 17. Flows between regions

On **Links** with **Results** on, click the VIC-NSW row's p0 series. A negative p0 is flow from NSW to VIC. Upstream shows the season with a 7-day rolling mean; the chart here draws all 2,920 values.

![VIC-NSW p0](images/walkthroughs/pypsa-capacity-expansion-three-nodes/40-vic-nsw-p0.png)

![VIC-NSW flow](images/walkthroughs/pypsa-capacity-expansion-three-nodes/41-vic-nsw-flow.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, upstream's code on the full files cut to 3-hourly, snapshot
weight 3, the charger constraint through `extra_functionality`. Its objectives, average
costs and HVDC sizes equal the published ones (3.16e10, 1.40e10, 1.30e10; 226.57, 100.51,
93.00 AUD/MWh; 2,512.60, 2,349.64, 434.72 MW). The app solves with HiGHS 1.16.0.

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| Stage 1 objective | 31,635,086,948.605247 | 31,635,086,948.60535 | Yes |
| Stage 1 wind VIC / SA / NSW | 55,072.771739 / 12,037.052632 / 84,753.221154 MW | 55,072.772 / 12,037.053 / 84,753.221 | Yes |
| Stage 1 average cost | 226.572 | 226.572105 | Yes |
| Stage 1 VIC mean price | 250.44 | 250.439589 | Yes |
| Stage 2 objective | 14,034,045,471.284817 | 14,034,045,471.284824 | Yes |
| Stage 2 NSW battery charger / discharger | 11,425.153082 / 12,026.476928 MW | 11,425.153 / 12,026.477 | Yes |
| Stage 2 VIC hydrogen store | 3,022,369.74385 MWh | 3,022,369.743849 MWh | Yes |
| Stage 2 charger duals VIC / SA / NSW | 0 / 2,939.550557 / 0 | 0 / 2,939.550557 / 0 | Yes |
| Stage 2 average cost | 100.513 | 100.512549 | Yes |
| Stage 2 VIC mean price | 97.887 | 97.886648 | Yes |
| Stage 3 objective | 12,984,993,665.64926 | 12,984,993,665.649216 | Yes |
| Stage 3 HVDC VIC-NSW / VIC-SA / NSW-SA | 2,512.595216 / 2,349.643925 / 434.719022 MW | 2,512.595216 / 2,349.643925 / 434.719022 | Yes |
| Stage 3 charger duals VIC / SA / NSW | 1,896.184199 / 849.89539 / 0 | 1,896.184199 / 849.895390 / 0 | Yes |
| Stage 3 average cost | 92.999 | 92.999186 | Yes |
| Stage 3 VIC mean price | 89.726 | 89.725646 | Yes |

With weightings of 3 set from the spacing, the UI reproduces every objective, capacity,
store size, price and dual of all three stages as upstream writes the model, with no
hand rescaling; the average cost and the price show to three decimals only. The VIC-NSW
mean flow (-685.16 MW here, -684.58 MW in PyPSA) is not compared: the links are
lossless and free to run, so many flow patterns reach the same cost.

## Bugs

- [#2764](https://github.com/transition-zero/tz-ps-conductor/issues/2764) With constraints in the draft, the type picker still reads Custom constraints 0 (open)
- [#2765](https://github.com/transition-zero/tz-ps-conductor/issues/2765) The top bar cuts the project name with room to spare (open)

## Missing features

- [#1796](https://github.com/transition-zero/tz-ps-conductor/issues/1796) A constraint covers one pair of components, so one is needed per region (open)
- [#1801](https://github.com/transition-zero/tz-ps-conductor/issues/1801) No energy balance chart, and no sum of one attribute across components over time (open)
- [#1802](https://github.com/transition-zero/tz-ps-conductor/issues/1802) No rolling mean or resampling in series charts (open)
- [#1526](https://github.com/transition-zero/tz-ps-conductor/issues/1526) Epic: Keep snapshot weightings, show them and solve with them (open)
- [#2750](https://github.com/transition-zero/tz-ps-conductor/issues/2750) A custom statistic cannot be saved with the network or shown as one number (open)

## Hard to do

- [#2370](https://github.com/transition-zero/tz-ps-conductor/issues/2370) Built-in statistics cut off their values (709.68…), and still scroll sideways with storage, at 1440 px (open)
- [#2763](https://github.com/transition-zero/tz-ps-conductor/issues/2763) Import a sheet on the series page can be reached only once a series exists (open)
- [#2753](https://github.com/transition-zero/tz-ps-conductor/issues/2753) Links and Stores are hidden behind a button labelled "Advanced fields", which reveals types, not fields (open)
