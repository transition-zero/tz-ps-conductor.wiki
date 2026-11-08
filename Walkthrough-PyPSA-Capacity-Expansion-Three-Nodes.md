# Capacity expansion: three regions of Australia

Built with dmg/20261108 (455f4f3f6): #1586, #1587, #1617, #1642–#1649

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

Upstream keeps every third hour of the year, 2,920 timesteps **each weighted 3 hours**. The
UI has no snapshot weighting, so this walkthrough builds the rescaled model from the
start. The [single-node walkthrough](Walkthrough-PyPSA-Capacity-Expansion-Single-Node)
shows the wrong answer you get without it.

Upstream solves with Gurobi; the UI and the reference use HiGHS.

**Data.** Upstream's two files, `australia-example-p_set.csv` and
`australia-example-p_max_pu.csv` from tubcloud.tu-berlin.de, cut to every third row in a
scratch script. The p_max_pu file also had its two header rows (region, technology)
merged into one, such as `VIC wind`. Steps 3 and 5 say why.

| Cost | Upstream | Capital Cost in the UI |
|---|---|---|
| Wind | annuity(0.05, 30) × 2,000,000 | 130102.87016055314 |
| Solar | annuity(0.05, 30) × 700,000 | 45536.0045561936 |
| Electrolysis | annuity(0.05, 25) × 2,500,000 | 177381.143248074 |
| Turbine | annuity(0.05, 25) × 2,000,000 | 141904.9145984592 |
| Battery charger | annuity(0.05, 10) × 300,000 | 38851.37248963698 |
| Hydrogen storage | annuity(0.05, 30) × 80 | 5.204114806422125 **× 3** = 15.612344419266375 |
| Battery storage | annuity(0.05, 25) × 250,000 | 17738.1143248074 **× 3** = 53214.3429744222 |
| HVDC, per link | annuity(0.05, 40) × 1,000 × km | 40794.712816224484 (VIC-NSW, 700 km), 37880.804757922735 (VIC-SA, 650 km), 67019.88534094022 (NSW-SA, 1,150 km) |

The rescaling for 3-hour timesteps: every Marginal Cost × 3 (wind 0.5 → **1.5**, load
shedding 3000 → **9000**) and every Store's Capital Cost × 3. Store sizes come out ÷ 3,
prices and energies × 3.

## Steps

### 1. Create the network with the time axis from the load file

**New project**: `Capacity expansion, three nodes`. **New network**: `Australia`,
framework `PyPSA`, **Time axis → Upload CSV** with `australia-p_set-3h.csv`: "2,920
timesteps · header "snapshot" skipped · no repeats". **Create network** is off screen;
press **Enter** in **Name**.

![New network](images/walkthroughs/cem-3-node/01-new-network.png)

### 2. Stage 1 components by import

On each type's grid, click **Import** and choose the file. Each review lists the new rows;
click **Add N**.

| Grid | File | Rows |
|---|---|---|
| Carrier | `cem3-carriers.csv`: name, color, as upstream's 14 carriers | 14 |
| Bus | `cem3-buses-1.csv`: VIC 145.01 / -37.81, SA 138.63 / -34.93, NSW 151.2 / -33.87 (x / y) | 3 |
| Load | `cem3-loads.csv`: `VIC load`, `SA load`, `NSW load`, carrier `load` | 3 |
| Generator | `cem3-generators.csv` | 9 |

`cem3-generators.csv`:

```csv
name,bus,carrier,p_nom,p_nom_extendable,capital_cost,marginal_cost
VIC wind,VIC,wind,,true,130102.87016055314,1.5
SA wind,SA,wind,,true,130102.87016055314,1.5
NSW wind,NSW,wind,,true,130102.87016055314,1.5
VIC solar,VIC,solar,,true,45536.0045561936,
SA solar,SA,solar,,true,45536.0045561936,
NSW solar,NSW,solar,,true,45536.0045561936,
VIC load shedding,VIC,load shedding,9526.12,,,9000
SA load shedding,SA,load shedding,3374.195,,,9000
NSW load shedding,NSW,load shedding,14552.795,,,9000
```

Load shedding P Nom is each region's hourly peak, as upstream takes it before cutting to
3-hourly.

![Import generators](images/walkthroughs/cem-3-node/02-import-generators.png)

![Generators in the draft](images/walkthroughs/cem-3-node/03-generators-draft.png)

**Save version…** `Stage 1: wind, solar and load shedding`.

### 3. Import the series as sheets

Open **Load**, then **Edit series**. The page opens on **q_set**; set **Attribute** to
**p_set**. Click **Import a sheet** and choose `australia-p_set-3h.csv`. Its columns
`VIC load`, `SA load`, `NSW load` match the loads by name. Click **Import 3 series**.

![Import p_set](images/walkthroughs/cem-3-node/04-import-p-set.png)

Do the same on **Generator**, Attribute **p_max_pu**, with `australia-p_max_pu-3h.csv`.
Six columns match; the three load-shedding rows get none. Click **Import 6 series**.

![Import p_max_pu](images/walkthroughs/cem-3-node/05-import-p-max-pu.png)

Why the files were prepared outside the UI:

- **Upstream's p_max_pu file has two header rows.** The import reads only the first, so
  every column is named `VIC`, `SA` or `NSW` and none match: "0 of 6 columns matched".
- **The upstream files are hourly.** Given an hourly file, the fit box says "Each timestep
  takes the mean of the file's values within it". Upstream takes every third value
  instead, so the inputs would differ.

![Upstream file, no match](images/walkthroughs/cem-3-node/06-upstream-file-not-matched.png)

Each import saves a version at once.

### 4. Run stage 1

**Run…** → **Run**. 11 s (solve 0.5 s). Objective **31,635,086,948.60535**.

![Run stage 1](images/walkthroughs/cem-3-node/07-run-stage-1.png)

![Stage 1 generators](images/walkthroughs/cem-3-node/08-stage-1-generators.png)

In **Statistics**, add:

| Name | Unit | Expression | Stage 1 |
|---|---|---|---|
| average_cost | currency/MWh | `objective() / sum(withdrawal(Load)) / 3` | 226.572105 |
| VIC_price | currency/MWh | `mean(Bus[name="VIC"].marginal_price) / 3` | 250.439589 |

Upstream's own average cost also divides by 3, because it sums the load unweighted. Here
`/ 3` undoes the rescaling.

### 5. Stage 2: add storage

Import three more files:

| Grid | File | Rows |
|---|---|---|
| Bus | `cem3-buses-2.csv`: `VIC hydrogen`, `VIC battery` and so on, carriers `hydrogen` and `battery`, with x and y | 6 |
| Link | `cem3-links-2.csv` | 12 |
| Store | `cem3-stores.csv` | 6 |

Links per region (VIC shown; SA and NSW the same):

| Name | Bus0 | Bus1 | Efficiency | Capital Cost |
|---|---|---|---|---|
| VIC electrolysis | VIC | VIC hydrogen | 0.7 | 177381.143248074 |
| VIC turbine | VIC hydrogen | VIC | 0.4 | 141904.9145984592 |
| VIC battery charger | VIC | VIC battery | 0.95 | 38851.37248963698 |
| VIC battery discharger | VIC battery | VIC | 0.95 | |

All with P Nom Extendable. Stores: `VIC hydrogen storage` on `VIC hydrogen`, Capital Cost
15.612344419266375; `VIC battery storage` on `VIC battery`, 53214.3429744222; both E Nom
Extendable and E Cyclic.

![Import links](images/walkthroughs/cem-3-node/09-import-links.png)

**Save version…** `Stage 2: hydrogen and battery storage` **before** adding the
constraints. The draft lives in the browser's storage; when the next step opened a fresh
browser, a 24-row draft had gone.

### 6. Tie each charger to its discharger

Upstream adds one constraint for all chargers through `extra_functionality`. The UI needs
one per region. On the network page, **Add constraint**:

| Name | Expression |
|---|---|
| VIC charger ratio | `sum(Link[name="VIC battery charger"].p_nom) - 0.95 * sum(Link[name="VIC battery discharger"].p_nom) == 0` |
| SA charger ratio | same with `SA` |
| NSW charger ratio | same with `NSW` |

The sheet shows "Link.p_nom: 1 component" for each side. Each **Save** writes a version
at once, titled "replace constraints".

![Add constraint](images/walkthroughs/cem-3-node/10-add-constraint.png)

### 7. Run stage 2

33 s solve. Objective **14,034,045,471.284813**.

![Run stage 2](images/walkthroughs/cem-3-node/11-run-stage-2.png)

Store sizes are in rescaled units; multiply by 3. VIC hydrogen storage 1,007,456.581283 →
3,022,369.7 MWh.

![Stage 2 stores](images/walkthroughs/cem-3-node/12-stage-2-stores.png)

The constraint cards show Value 0, Binding Yes and the dual: VIC 0, SA 2,939.550557,
NSW 0.

![Stage 2 constraints](images/walkthroughs/cem-3-node/13-stage-2-constraints.png)

### 8. Stage 3: add the HVDC links

Import `cem3-links-3.csv` on **Link**:

```csv
name,bus0,bus1,carrier,p_nom_extendable,p_min_pu,capital_cost
VIC-NSW,VIC,NSW,HVDC,true,-1,40794.712816224484
VIC-SA,VIC,SA,HVDC,true,-1,37880.804757922735
NSW-SA,NSW,SA,HVDC,true,-1,67019.88534094022
```

P Min Pu -1 makes each link bidirectional.

![Import HVDC](images/walkthroughs/cem-3-node/14-import-hvdc.png)

**Save version…** `Stage 3: HVDC links`, then **Run…** → **Run**. The solve takes 5 min
24 s. PyPSA alone took 3 min 12 s; two reference solves ran on the same machine during the
UI's run. Objective **12,984,993,665.649202**.

![Run stage 3](images/walkthroughs/cem-3-node/15-run-stage-3.png)

![Stage 3 links](images/walkthroughs/cem-3-node/16-stage-3-links.png)

![Stage 3 statistics](images/walkthroughs/cem-3-node/17-stage-3-statistics.png)

### 9. Flows between regions

**Link** grid, VIC-NSW row, P0 chip: min -2,512.595216, max 2,512.595216, mean -678.64. A
negative P0 is flow from NSW to VIC, so VIC imports on average. Upstream shows the season
with a 7-day rolling mean; the chart here draws all 2,920 values as one band.

![VIC-NSW flow](images/walkthroughs/cem-3-node/18-vic-nsw-flow.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, upstream's code on the full files cut to 3-hourly, snapshot
weight 3, the charger constraint through `extra_functionality`. Its objectives, average
costs and HVDC sizes equal the published ones (3.16e10, 1.40e10, 1.30e10; 226.57, 100.51,
93.00 AUD/MWh; 2,512.60, 2,349.64, 434.72 MW).

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| Stage 1 objective | 31,635,086,948.60535 | 31,635,086,948.60535 | Yes |
| Stage 1 average cost | 226.572105 | 226.572105 | Yes |
| Stage 1 VIC mean price | 250.439589 | 250.4396 | Yes |
| Stage 1 wind VIC / SA / NSW | 55,072.772 / 12,037.053 / 84,753.221 MW | same | Yes |
| Stage 1 solar, wind, shed energy | 52.65, 83.73, 3.25 TWh (× 3) | same | Yes |
| Stage 2 objective | 14,034,045,471.284813 | 14,034,045,471.284824 | Yes (8e-16) |
| Stage 2 average cost | 100.512549 | 100.512549 | Yes |
| Stage 2 VIC mean price | 97.886648 | 97.8866 | Yes |
| Stage 2 NSW battery charger / discharger | 11,425.153 / 12,026.477 MW | same | Yes |
| Stage 2 VIC hydrogen store | 1,007,456.581283 × 3 | 3,022,369.7 MWh | Yes |
| Stage 2 charger duals VIC / SA / NSW | 0 / 2,939.550557 / 0 | 0 / 2,939.550557 / 0 | Yes |
| Stage 3 objective | 12,984,993,665.649202 | 12,984,993,665.649216 | Yes (1e-15) |
| Stage 3 average cost | 92.999186 | 92.999186 | Yes |
| Stage 3 VIC mean price | 89.725646 | 89.7256 | Yes |
| Stage 3 HVDC VIC-NSW / VIC-SA / NSW-SA | 2,512.595216 / 2,349.643925 / 434.719022 MW | 2,512.595 / 2,349.644 / 434.719 | Yes |
| Stage 3 charger duals VIC / SA / NSW | 1,896.184199 / 849.89539 / 0 | 1,896.184199 / 849.895390 / 0 | Yes |
| Stage 3 solar, wind energy | 111.02, 46.55 TWh (× 3) | 111.02, 46.55 | Yes |
| Stage 3 VIC-NSW mean flow | -678.64 MW | -684.58 MW | No, see below |

Every objective, capacity, price and dual matches. The mean HVDC flow differs by 6 MW
because the links are lossless and free to run: many flow patterns reach the same cost,
and HiGHS returns a different one when the model is built in a different order.

The model has no emissions limit, so there is no emissions shadow price to compare.

## Missing features

- **Snapshot weighting** (see the single-node page). Here it changes every marginal cost,
  every store cost, and the reading of every store size, price and energy.
- **One constraint over many components.** Upstream ties all chargers to their
  dischargers in one line. The UI needs three constraints with the region typed into
  each.
- **Rolling means or resampling in charts.** Upstream plots a 7-day mean of each HVDC flow
  to show the season. The UI draws 2,920 raw values.
- **A sum over components through time.** Upstream plots the total hydrogen in the three
  stores. The UI charts one component's series.
- **A map.** Buses carry x and y, and upstream draws the energy balance and prices on a
  map. The UI has no map.

## Hard to do

- **A file with two header rows does not import.** Upstream's p_max_pu file (region, then
  technology) matches 0 of 6 columns. The file has to be rewritten with one header row.
- **A finer series is averaged, not sampled.** Loading the hourly file onto 3-hourly
  timesteps takes the mean of each 3 hours. Upstream takes every third hour. There is no
  choice between them.
- **The draft is kept in the browser.** A fresh browser showed no draft and no warning;
  24 imported rows were gone.
- **The series page opens on q_set** for loads, a reactive-power attribute this model does
  not use.
- **Constraint cards wrap the expression into a narrow column.** A two-line expression
  takes nine lines.
- **Constraints save versions at once**, titled "replace constraints". With three per
  stage, the history fills with them.
- **The run log says the constraint duals "were not assigned to the network"**, while the
  constraint cards show them.
- Recurring: **Create network** off screen; **Add series** disabled in the draft, so save
  first; each series import saves its own version; the import review lists names only;
  statistics units change between G and M by size; the series table prints full precision
  (-2512.595215919517).
