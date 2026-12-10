# Capacity expansion: three regions of Australia

[All walkthroughs](Walkthroughs)

> **💡 Key learnings**
>
> **About the model**
>
> - **Wind and solar alone are an expensive system.** With nothing to store energy or
>   move it between regions, each region must meet its own load hour by hour,
>   by overbuilding wind and solar or by shedding load at 3,000 AUD/MWh: the average cost is about 227 AUD/MWh.
> - **Storage is the biggest saving.** Adding batteries for the daily cycle and hydrogen
>   for longer gaps cuts the total cost by more than half, from 31.6 to 14.0 bn AUD, and
>   the average cost to about 101 AUD/MWh.
> - **Transmission shares the weather.** The wind and sun differ between regions at any
>   one time, so HVDC links let one region's surplus cover another's shortfall. They cut
>   the cost again, to 13.0 bn AUD and about 93 AUD/MWh.
> - **Solving in stages shows what each option is worth.** Each stage is one more
>   technology on the same network, and the fall in the objective is its value to the
>   system.
> - **A dual is the price of a rule.** Each charger is tied to 0.95 times its discharger.
>   A dual of 0 means the rule costs nothing in that region: it would size them so anyway.
>   SA's dual of about 2,940 means the rule binds there, and loosening it by 1 MW would
>   save about that much a year.
>
> **Using Conductor**
>
> - **Every component type has Import CSV…,** so a whole stage of a model can be built
>   from files.
> - **Import a sheet loads many series at once.** It matches the file's columns to
>   components by name, and can fit an hourly file to a 3-hourly time axis.
> - **Save a version per stage.** Each stage's inputs and results stay in the network's
>   history.
> - **Custom constraints use the same expression language as custom statistics.** After
>   the solve, each shows its dual on **Custom constraints**.
> - **A link's p0 cell opens its flow over time.** A negative value is flow from bus1 to
>   bus0.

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
spacing, so every value is typed as upstream writes it.

**Data.** Upstream's two files, `australia-example-p_set.csv` and
`australia-example-p_max_pu.csv` from tubcloud.tu-berlin.de, cut to every third row, as
upstream does with `[::3]`, so that the time axis can be read from the load file. The
p_max_pu file also has its two header rows (region, technology) merged into one, such as
`VIC wind`, and the p_set columns are named as the loads, such as `VIC load`, so that every
column matches by name.

**Files to download**

| File | What it holds | Step |
|---|---|---|
| [`australia-p_set-3h.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-capacity-expansion-three-nodes/inputs/australia-p_set-3h.csv) | The time axis and each region's load, every third hour of 2011 | 2, 6 |
| [`australia-p_max_pu-3h.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-capacity-expansion-three-nodes/inputs/australia-p_max_pu-3h.csv) | The wind and solar availability of each region | 6 |
| [`cem3-carriers.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-capacity-expansion-three-nodes/inputs/cem3-carriers.csv) | The 14 carriers and their colours | 4 |
| [`cem3-buses-1.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-capacity-expansion-three-nodes/inputs/cem3-buses-1.csv) | The three regions | 4 |
| [`cem3-loads.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-capacity-expansion-three-nodes/inputs/cem3-loads.csv) | The three loads | 4 |
| [`cem3-generators.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-capacity-expansion-three-nodes/inputs/cem3-generators.csv) | Wind, solar and load shedding in each region | 4 |
| [`cem3-buses-2.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-capacity-expansion-three-nodes/inputs/cem3-buses-2.csv) | A hydrogen and a battery bus in each region | 10 |
| [`cem3-links-2.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-capacity-expansion-three-nodes/inputs/cem3-links-2.csv) | Electrolysis, turbine, battery charger and discharger in each region | 10 |
| [`cem3-stores.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-capacity-expansion-three-nodes/inputs/cem3-stores.csv) | A hydrogen and a battery store in each region | 10 |
| [`cem3-links-3.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-capacity-expansion-three-nodes/inputs/cem3-links-3.csv) | The three HVDC links | 14 |

The files as published,
[`australia-example-p_set.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-capacity-expansion-three-nodes/upstream/australia-example-p_set.csv)
and [`australia-example-p_max_pu.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-capacity-expansion-three-nodes/upstream/australia-example-p_max_pu.csv),
are used in the side notes of step 6;
[`prepare.py`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-capacity-expansion-three-nodes/prepare.py) makes the
files above from them.

| Component | Upstream | capital_cost |
|---|---|---|
| Wind | annuity(0.05, 30) × 2,000,000 | 130102.87016055314 |
| Solar | annuity(0.05, 30) × 700,000 | 45536.0045561936 |
| Electrolysis | annuity(0.05, 25) × 2,500,000 | 177381.143248074 |
| Turbine | annuity(0.05, 25) × 2,000,000 | 141904.9145984592 |
| Battery charger | annuity(0.05, 10) × 300,000 | 38851.37248963698 |
| Hydrogen storage | annuity(0.05, 30) × 80 | 5.204114806422125 |
| Battery storage | annuity(0.05, 25) × 250,000 | 17738.1143248074 |
| HVDC VIC-NSW | annuity(0.05, 40) × 1,000 × 700 km | 40794.712816224484 |
| HVDC VIC-SA | annuity(0.05, 40) × 1,000 × 650 km | 37880.804757922735 |
| HVDC NSW-SA | annuity(0.05, 40) × 1,000 × 1,150 km | 67019.88534094022 |

## Steps

### 1. Create the project

Close the welcome dialog with **Go to Home**. On **Home**, click **New project**. Name: `Capacity expansion, three nodes`. Click **Create project**.

![New project](images/walkthroughs/pypsa-capacity-expansion-three-nodes/01-new-project.png)

### 2. Create the network with the time axis from the load file

Click **New network**. Name: `Australia`. Under **Time axis**, choose **Upload CSV**, click **Choose CSV** and pick `australia-p_set-3h.csv`: it reads 2,920 steps. Click **Create network**.

Framework stays PyPSA.

![New network](images/walkthroughs/pypsa-capacity-expansion-three-nodes/02-new-network.png)

### 3. Weight each timestep 3 hours

In the facts on the **Overview**, click **Weightings** (1 at every snapshot), then **Weight by spacing**. Weightings now read 3 at every snapshot, as upstream sets them.

The dialog warns first: "Weightings differ from the spacing (3 hours)". Weight by spacing
saves the weightings at once, as a version titled "Weight by spacing".

![Weightings row](images/walkthroughs/pypsa-capacity-expansion-three-nodes/03-weightings-row.png)

![Weight by spacing](images/walkthroughs/pypsa-capacity-expansion-three-nodes/04-weight-by-spacing.png)

![Weightings of 3](images/walkthroughs/pypsa-capacity-expansion-three-nodes/05-weightings.png)

### 4. Import the stage 1 components

Open **Components**. On each type, open the menu beside **Add …**, choose **Import CSV…**, choose the file and click **Import N …**: 14 carriers, 3 buses, 3 loads and 9 generators.

Files and rows: `cem3-carriers.csv` (14 carriers, name and color, as upstream's), `cem3-buses-1.csv` (3 buses), `cem3-loads.csv` (3 loads) and `cem3-generators.csv` (9 generators).

Buses:

| name | x | y |
|---|---|---|
| VIC | 145.01 | -37.81 |
| SA | 138.63 | -34.93 |
| NSW | 151.2 | -33.87 |

Loads, each on the bus of its name:

| name | bus | carrier |
|---|---|---|
| VIC load | VIC | load |
| SA load | SA | load |
| NSW load | NSW | load |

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

On **Loads**, hover VIC load's p_set cell and click **Add series**, then **Open**. Click **Import a sheet** and choose `australia-p_set-3h.csv`: its three columns match the loads by name. Click **Import 3 series**, then **Discard edits** to drop the series added by hand. Do the same on **Generators**, p_max_pu, with `australia-p_max_pu-3h.csv` and **Import 6 series**.

The Series page, where Import a sheet lives, opens from the **Open** button of a cell's
series panel, which shows only once a series exists. A series of zeros added by hand to
one cell opens the way; the import then asks to discard it. Each import writes a new
version (v4, v5).

![Add series on one cell](images/walkthroughs/pypsa-capacity-expansion-three-nodes/10-add-series.png)

![Open the series page](images/walkthroughs/pypsa-capacity-expansion-three-nodes/11-open-in-editor.png)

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

Open **Components → Generators**. p_nom_opt holds each generator's size.

![Stage 1 generators](images/walkthroughs/pypsa-capacity-expansion-three-nodes/20-stage-1-generators.png)

### 9. Add the average cost and the VIC price as custom statistics

Open **Statistics**. Under **Custom statistics**, click **Add custom statistic**. Name: `average_cost`. Expression: `objective() / sum(withdrawal(Load))`. The value reads 226.572105. Click **Save**. Add a second: `VIC_price`, `mean(Bus[name="VIC"].marginal_price)`, which reads 250.439589.

Upstream's average cost sums the 3-hourly load unweighted and divides by 3 again; the
withdrawal here is weighted, so neither expression divides by 3. The dialog shows the
value as you type. Saving writes a version each (v7, v8), and the Custom statistics list
shows each statistic's value for the latest solve.

![Average cost statistic](images/walkthroughs/pypsa-capacity-expansion-three-nodes/21-average-cost-statistic.png)

![Custom statistics](images/walkthroughs/pypsa-capacity-expansion-three-nodes/22-custom-statistics.png)

### 10. Add the storage

Import `cem3-buses-2.csv` on **Buses** (6 buses), `cem3-links-2.csv` on **Links** (12 links: electrolysis, turbine, battery charger and discharger in each region) and `cem3-stores.csv` on **Stores** (6 stores).

Links (VIC shown; SA and NSW the same, on their own buses):

| name | bus0 | bus1 | carrier | p_nom_extendable | efficiency | capital_cost |
|---|---|---|---|---|---|---|
| VIC electrolysis | VIC | VIC hydrogen | electrolysis | on | 0.7 | 177381.143248074 |
| VIC turbine | VIC hydrogen | VIC | turbine | on | 0.4 | 141904.9145984592 |
| VIC battery charger | VIC | VIC battery | battery charger | on | 0.95 | 38851.37248963698 |
| VIC battery discharger | VIC battery | VIC | battery discharger | on | 0.95 | |

Stores (VIC shown; SA and NSW the same):

| name | bus | carrier | e_nom_extendable | e_cyclic | capital_cost |
|---|---|---|---|---|---|
| VIC hydrogen storage | VIC hydrogen | hydrogen storage | on | on | 5.204114806422125 |
| VIC battery storage | VIC battery | battery storage | on | on | 17738.1143248074 |

Links and Stores are listed with the other types from the start.

![Links and Stores in the type list](images/walkthroughs/pypsa-capacity-expansion-three-nodes/24-links-and-stores.png)

![Import links](images/walkthroughs/pypsa-capacity-expansion-three-nodes/25-import-links.png)

### 11. Tie each charger to its discharger

Upstream adds one constraint for all chargers; here it takes one per region. On **Custom constraints**, open the menu beside **Add custom constraint** and choose **Add in a panel…**: Name `VIC charger ratio`, Expression `sum(Link[name="VIC battery charger"].p_nom) - 0.95 * sum(Link[name="VIC battery discharger"].p_nom) == 0`, **Add to draft**. Do the same for SA and NSW, then **Save version** as `Stage 2: hydrogen and battery storage`.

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

**Links** p_nom_opt holds each link's size and **Stores** e_nom_opt each store's: VIC hydrogen storage holds 3,022,369.7 MWh. On **Statistics**, grouped by **Component**, its optimal_energy_capacity reads 3,022,370. On **Custom constraints**, dual holds each constraint's dual. The two custom statistics now read 100.512549 and 97.886648.

The built-in statistics are on **Statistics**; the store's optimal_energy_capacity is its e_nom_opt rounded to whole MWh.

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

**Links** p_nom_opt holds each HVDC link's size; the duals are on **Custom constraints** and the two custom statistics on **Statistics**.

![Stage 3 links](images/walkthroughs/pypsa-capacity-expansion-three-nodes/37-stage-3-links.png)

![Stage 3 duals](images/walkthroughs/pypsa-capacity-expansion-three-nodes/38-stage-3-duals.png)

![Stage 3 average cost](images/walkthroughs/pypsa-capacity-expansion-three-nodes/39-stage-3-average-cost.png)

### 17. Flows between regions

On **Links**, click the VIC-NSW row's p0 series. A negative p0 is flow from NSW to VIC. Upstream shows the season with a 7-day rolling mean; the chart here draws all 2,920 values.

![VIC-NSW p0](images/walkthroughs/pypsa-capacity-expansion-three-nodes/40-vic-nsw-p0.png)

![VIC-NSW flow](images/walkthroughs/pypsa-capacity-expansion-three-nodes/41-vic-nsw-flow.png)

## Results

These are the values Conductor shows, and they match PyPSA's own results.

| Quantity | Value |
|---|---|
| Stage 1 objective | 31,635,086,948.605247 |
| Stage 1 wind VIC (MW) | 55,072.771739 |
| Stage 1 wind SA (MW) | 12,037.052632 |
| Stage 1 wind NSW (MW) | 84,753.221154 |
| Stage 1 average cost | 226.572105 |
| Stage 1 VIC mean price | 250.439589 |
| Stage 2 objective | 14,034,045,471.28482 |
| Stage 2 NSW battery charger (MW) | 11,425.153082 |
| Stage 2 NSW battery discharger (MW) | 12,026.476928 |
| Stage 2 VIC hydrogen store (MWh) | 3,022,369.74385 |
| Stage 2 VIC hydrogen store, optimal_energy_capacity on Statistics (MWh) | 3,022,370 |
| Stage 2 charger dual VIC | 0 |
| Stage 2 charger dual SA | 2,939.550557 |
| Stage 2 charger dual NSW | 0 |
| Stage 2 average cost | 100.512549 |
| Stage 2 VIC mean price | 97.886648 |
| Stage 3 objective | 12,984,993,665.649261 |
| Stage 3 HVDC VIC-NSW (MW) | 2,512.595216 |
| Stage 3 HVDC VIC-SA (MW) | 2,349.643925 |
| Stage 3 HVDC NSW-SA (MW) | 434.719022 |
| Stage 3 charger dual VIC | 1,896.184199 |
| Stage 3 charger dual SA | 849.89539 |
| Stage 3 charger dual NSW | 0 |
| Stage 3 average cost | 92.999186 |
| Stage 3 VIC mean price | 89.725646 |

The HVDC links are lossless and cost nothing to run, so many flow patterns reach the same
cost, and the flow on each link can differ from one solve to another.
