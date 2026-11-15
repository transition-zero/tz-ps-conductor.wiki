# Capacity expansion: three regions of Australia

Built with [d1d8dfab9](https://github.com/transition-zero/tz-ps-composer/commit/d1d8dfab97a2b19ede286bf5b5d19b7e4e273155) on 15 Nov 2026, from the `integration/fixes-2026-11-15` branch: `main` plus open fix PRs, not `main` alone.

[All walkthroughs](Walkthroughs)

https://github.com/user-attachments/assets/5c98f558-2746-4367-aa67-a4b7a37d7c96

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

| Cost | Upstream | Capital Cost in the UI |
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

**Projects → New project.** Name: `Capacity expansion, three nodes`. Press Enter.

![New project](images/walkthroughs/pypsa-capacity-expansion-three-nodes/01-new-project.png)

### 2. Create the network with the time axis from the load file

**New network.** Name: `Australia`, Framework: PyPSA. Under **Time axis**, choose **Upload CSV** and pick `australia-p_set-3h.csv`: 2,920 timesteps, every 3 hours. Click **Create network**.

![New network](images/walkthroughs/pypsa-capacity-expansion-three-nodes/02-new-network.png)

### 3. Weight each timestep 3 hours

Under **Snapshot weightings** on the time axis, click **Set from spacing**. Objective, Generators and Stores now read 3 on 2,920 snapshots, as upstream sets them.

![Set from spacing](images/walkthroughs/pypsa-capacity-expansion-three-nodes/03-set-from-spacing.png)

![Weightings of 3](images/walkthroughs/pypsa-capacity-expansion-three-nodes/04-weightings.png)

### 4. Import the stage 1 components

On each type's grid, click **Import**, choose the file and click **Add N**: 14 carriers, 3 buses, 3 loads and 9 generators. For the first, **Add component → Carrier**, then close the sheet: the empty Carrier grid stays open. From a type's grid, the type in the breadcrumb switches to any other.

| Grid | File | Rows |
|---|---|---|
| Carrier | `cem3-carriers.csv`: name, color, as upstream's 14 carriers | 14 |
| Bus | `cem3-buses-1.csv`: VIC 145.01 / -37.81, SA 138.63 / -34.93, NSW 151.2 / -33.87 (x / y) | 3 |
| Load | `cem3-loads.csv`: `VIC load`, `SA load`, `NSW load`, on their buses, carrier `load` | 3 |
| Generator | `cem3-generators.csv` | 9 |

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

Load shedding P Nom is each region's hourly peak, as upstream takes it before cutting to
3-hourly. The import review lists each row's values before they are added.

![Import generators](images/walkthroughs/pypsa-capacity-expansion-three-nodes/05-import-generators.png)

![Generators in the draft](images/walkthroughs/pypsa-capacity-expansion-three-nodes/06-generators-draft.png)

The loads' series page already offers **Add series** while they are only in the draft.

![Series page with the loads in the draft](images/walkthroughs/pypsa-capacity-expansion-three-nodes/07-series-in-draft.png)

### 5. Save stage 1

Click **Save version…**, title it `Stage 1: wind, solar and load shedding`, and click **Save version**.

![Save stage 1](images/walkthroughs/pypsa-capacity-expansion-three-nodes/08-save-stage-1.png)

### 6. Import the series as sheets

Open **Load**, then **Edit series**, and set **Attribute** to **p_set**. Click **Import a sheet** and choose `australia-p_set-3h.csv`: its three columns match the loads by name. Click **Import 3 series**. Do the same on **Generator**, Attribute **p_max_pu**, with `australia-p_max_pu-3h.csv`, and click **Import 6 series**.

![Series page](images/walkthroughs/pypsa-capacity-expansion-three-nodes/09-series-page.png)

Upstream's hourly p_set file, with one column pointed at a load by hand: the count reads
"1 of 3 columns matched", and the fit offers **Mean within the timestep** or **Value at
the timestep**, which is upstream's `[::3]`.

![Hourly file fitted to 3-hourly timesteps](images/walkthroughs/pypsa-capacity-expansion-three-nodes/10-hourly-file-fit.png)

![Import p_set](images/walkthroughs/pypsa-capacity-expansion-three-nodes/11-import-p-set.png)

Upstream's p_max_pu file, two header rows as published: the import joins them
(`VIC onwind`, `VIC solar`), so the solar columns match and the `onwind` ones need
pointing at the wind generators.

![Two header rows](images/walkthroughs/pypsa-capacity-expansion-three-nodes/12-two-header-file.png)

![Import p_max_pu](images/walkthroughs/pypsa-capacity-expansion-three-nodes/13-import-p-max-pu.png)

### 7. Run stage 1

Click **Run…**, keep the defaults (Method **Optimize**), and click **Run**. Follow the run until it succeeds.

![Run dialog](images/walkthroughs/pypsa-capacity-expansion-three-nodes/14-run-dialog.png)

![Stage 1 objective](images/walkthroughs/pypsa-capacity-expansion-three-nodes/15-stage-1-objective.png)

### 8. Read the stage 1 capacities

Open **Generator** and click **Columns → Outputs only**. P Nom Opt holds each generator's size.

![Stage 1 generators](images/walkthroughs/pypsa-capacity-expansion-three-nodes/16-stage-1-generators.png)

### 9. Add the average cost and the VIC price

On the network page, click **Open statistics**, then **Add custom statistic** twice: `average_cost`, unit `currency/MWh`, `objective() / sum(withdrawal(Load))`; and `VIC_price`, unit `currency/MWh`, `mean(Bus[name="VIC"].marginal_price)`.

Upstream's average cost sums the 3-hourly load unweighted and divides by 3 again; the
withdrawal here is weighted, so neither statistic divides by 3.

![Average cost](images/walkthroughs/pypsa-capacity-expansion-three-nodes/17-average-cost.png)

![Stage 1 statistics](images/walkthroughs/pypsa-capacity-expansion-three-nodes/18-stage-1-statistics.png)

### 10. Add the storage

Import `cem3-buses-2.csv` on **Bus** (6 buses), `cem3-links-2.csv` on **Link** (12 links: electrolysis, turbine, battery charger and discharger in each region) and `cem3-stores.csv` on **Store** (6 stores). Then **Save version…** as `Stage 2: hydrogen and battery storage`.

Links per region (VIC shown; SA and NSW the same):

| Name | Bus0 | Bus1 | Efficiency | Capital Cost |
|---|---|---|---|---|
| VIC electrolysis | VIC | VIC hydrogen | 0.7 | 177381.143248074 |
| VIC turbine | VIC hydrogen | VIC | 0.4 | 141904.9145984592 |
| VIC battery charger | VIC | VIC battery | 0.95 | 38851.37248963698 |
| VIC battery discharger | VIC battery | VIC | 0.95 | |

All with P Nom Extendable. Stores: `VIC hydrogen storage` on `VIC hydrogen`, Capital Cost
5.204114806422125; `VIC battery storage` on `VIC battery`, 17738.1143248074; both E Nom
Extendable and E Cyclic.

![Import links](images/walkthroughs/pypsa-capacity-expansion-three-nodes/19-import-links.png)

### 11. Tie each charger to its discharger

Upstream adds one constraint for all chargers; here it takes one per region. On the network page, click **Add constraint**: `VIC charger ratio`, `sum(Link[name="VIC battery charger"].p_nom) - 0.95 * sum(Link[name="VIC battery discharger"].p_nom) == 0`, and **Save**. Do the same for `SA` and `NSW`.

Written once over every charger, the expression is refused: each side matches three
links.

![One constraint for all chargers](images/walkthroughs/pypsa-capacity-expansion-three-nodes/20-one-constraint-for-all.png)

![Add constraint](images/walkthroughs/pypsa-capacity-expansion-three-nodes/21-add-constraint.png)

![Constraints](images/walkthroughs/pypsa-capacity-expansion-three-nodes/22-constraints.png)

### 12. Run stage 2

Click **Run…** and **Run**, and follow the run until it succeeds.

![Run stage 2](images/walkthroughs/pypsa-capacity-expansion-three-nodes/23-run-stage-2.png)

![Stage 2 objective](images/walkthroughs/pypsa-capacity-expansion-three-nodes/24-stage-2-objective.png)

### 13. Read the stage 2 sizes and duals

On **Store**, E Nom Opt holds each store's size: VIC hydrogen storage holds 3,022,369.7 MWh. On the network page, each constraint shows its dual.

![Stage 2 stores](images/walkthroughs/pypsa-capacity-expansion-three-nodes/25-stage-2-stores.png)

![Stage 2 duals](images/walkthroughs/pypsa-capacity-expansion-three-nodes/26-stage-2-duals.png)

### 14. Add the HVDC links

Import `cem3-links-3.csv` on **Link**: VIC-NSW, VIC-SA and NSW-SA, carrier HVDC, extendable, P Min Pu -1 so they run both ways. **Save version…** as `Stage 3: HVDC links`.

```csv
name,bus0,bus1,carrier,p_nom_extendable,p_min_pu,capital_cost
VIC-NSW,VIC,NSW,HVDC,true,-1,40794.712816224484
VIC-SA,VIC,SA,HVDC,true,-1,37880.804757922735
NSW-SA,NSW,SA,HVDC,true,-1,67019.88534094022
```

![Import HVDC](images/walkthroughs/pypsa-capacity-expansion-three-nodes/27-import-hvdc.png)

### 15. Run stage 3

Click **Run…** and **Run**. This solve takes a few minutes.

![Run stage 3](images/walkthroughs/pypsa-capacity-expansion-three-nodes/28-run-stage-3.png)

![Stage 3 objective](images/walkthroughs/pypsa-capacity-expansion-three-nodes/29-stage-3-objective.png)

### 16. Read the HVDC sizes and the duals

On **Link**, with **Columns → Outputs only**, P Nom Opt holds each HVDC link's size. The constraint duals and the statistics are on the network and statistics pages.

![Stage 3 links](images/walkthroughs/pypsa-capacity-expansion-three-nodes/30-stage-3-links.png)

![Stage 3 duals](images/walkthroughs/pypsa-capacity-expansion-three-nodes/31-stage-3-duals.png)

![Stage 3 statistics](images/walkthroughs/pypsa-capacity-expansion-three-nodes/32-stage-3-statistics.png)

### 17. Flows between regions

On **Link**, open the VIC-NSW row's P0 series. A negative P0 is flow from NSW to VIC. Upstream shows the season with a 7-day rolling mean; the chart here draws all 2,920 values.

![VIC-NSW P0](images/walkthroughs/pypsa-capacity-expansion-three-nodes/33-vic-nsw-p0.png)

![VIC-NSW flow](images/walkthroughs/pypsa-capacity-expansion-three-nodes/34-vic-nsw-flow.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, upstream's code on the full files cut to 3-hourly, snapshot
weight 3, the charger constraint through `extra_functionality`. Its objectives, average
costs and HVDC sizes equal the published ones (3.16e10, 1.40e10, 1.30e10; 226.57, 100.51,
93.00 AUD/MWh; 2,512.60, 2,349.64, 434.72 MW).

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| Stage 1 objective | 31,635,086,948.60535 | 31,635,086,948.60535 | Yes |
| Stage 1 wind VIC / SA / NSW | 55,072.771739 / 12,037.052632 / 84,753.221154 MW | 55,072.772 / 12,037.053 / 84,753.221 | Yes |
| Stage 1 average cost | 226.572105 | 226.572105 | Yes |
| Stage 1 VIC mean price | 250.439589 | 250.439589 | Yes |
| Stage 2 objective | 14,034,045,471.28482 | 14,034,045,471.284824 | Yes (3e-16) |
| Stage 2 NSW battery charger / discharger | 11,425.153082 / 12,026.476928 MW | 11,425.153 / 12,026.477 | Yes |
| Stage 2 VIC hydrogen store | 3,022,369.74385 MWh | 3,022,369.743849 MWh | Yes |
| Stage 2 charger duals VIC / SA / NSW | 0 / 2,939.550557 / 0 | 0 / 2,939.550557 / 0 | Yes |
| Stage 2 average cost | 100.512549 | 100.512549 | Yes |
| Stage 2 VIC mean price | 97.886648 | 97.886648 | Yes |
| Stage 3 objective | 12,984,993,665.649216 | 12,984,993,665.649216 | Yes |
| Stage 3 HVDC VIC-NSW / VIC-SA / NSW-SA | 2,512.595216 / 2,349.643925 / 434.719022 MW | 2,512.595216 / 2,349.643925 / 434.719022 | Yes |
| Stage 3 charger duals VIC / SA / NSW | 1,896.184199 / 849.89539 / 0 | 1,896.184199 / 849.895390 / 0 | Yes |
| Stage 3 average cost | 92.999186 | 92.999186 | Yes |
| Stage 3 VIC mean price | 89.725646 | 89.725646 | Yes |

With weightings of 3 set from the spacing, the UI reproduces every objective, capacity,
store size, price and dual of all three stages as upstream writes the model, with no
hand rescaling. The VIC-NSW mean flow (-680.72 MW here, -684.58 MW in PyPSA) is not
compared: the links are lossless and free to run, so many flow patterns reach the same
cost.

## Bugs

- [#2116](https://github.com/transition-zero/tz-ps-composer/issues/2116) A toast covers the text at the foot of a dialog, such as the series count in Import a sheet (open)
- [#2108](https://github.com/transition-zero/tz-ps-composer/issues/2108) On a type's page after a run, the breadcrumb cuts the network and type names to a few letters (open)
- [#2109](https://github.com/transition-zero/tz-ps-composer/issues/2109) A series chart clips its last time-axis label at the right edge (open)
- [#2106](https://github.com/transition-zero/tz-ps-composer/issues/2106) Saving a custom statistic adds a version titled "replace derived values" (open)
- [#2105](https://github.com/transition-zero/tz-ps-composer/issues/2105) On a run's page, the run id's Copy button wraps onto a line of its own (open)
- [#1774](https://github.com/transition-zero/tz-ps-composer/issues/1774) Opening the network right after a long solve shows "Something went wrong" (closed)
- [#1773](https://github.com/transition-zero/tz-ps-composer/issues/1773) After a run succeeds, the network page and header can still show it as Running or Run queued (closed)
- [#1791](https://github.com/transition-zero/tz-ps-composer/issues/1791) Import a sheet counts a column pointed at a component by hand as not matched (closed)
- [#1786](https://github.com/transition-zero/tz-ps-composer/issues/1786) On a type's page after a run, the breadcrumb wraps onto a second line (closed)
- [#1782](https://github.com/transition-zero/tz-ps-composer/issues/1782) Timestep labels read from a CSV show :00 seconds (closed)
- [#1712](https://github.com/transition-zero/tz-ps-composer/issues/1712) History shows a raw request id (request urn:uuid:…) under a version with no description (closed)

## Missing features

- [#1796](https://github.com/transition-zero/tz-ps-composer/issues/1796) A constraint covers one pair of components, so one is needed per region (open)
- [#1801](https://github.com/transition-zero/tz-ps-composer/issues/1801) No energy balance chart, and no sum of one attribute across components over time (open)
- [#1802](https://github.com/transition-zero/tz-ps-composer/issues/1802) No rolling mean or resampling in series charts (open)
- [#1526](https://github.com/transition-zero/tz-ps-composer/issues/1526) Epic: Keep snapshot weightings, show them and solve with them (open)

## Hard to do

- [#2117](https://github.com/transition-zero/tz-ps-composer/issues/2117) Built-in statistics show Optimal Energy Capacity in TWh and Installed Energy Capacity in MWh (open)
- [#2104](https://github.com/transition-zero/tz-ps-composer/issues/2104) Built-in statistics cut off their headers and put Opex past the right edge at 1440 px (open)
- [#1794](https://github.com/transition-zero/tz-ps-composer/issues/1794) A series finer than the time axis is averaged, with no option to take the value at the timestep (closed)
- [#1095](https://github.com/transition-zero/tz-ps-composer/issues/1095) Hold series edits locally with the component draft and save them together (closed)
- [#1789](https://github.com/transition-zero/tz-ps-composer/issues/1789) There is no route to an empty type's grid, and so to its Import (closed)
