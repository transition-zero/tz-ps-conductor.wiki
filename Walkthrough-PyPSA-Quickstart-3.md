# Quickstart 3: sizing solar and a battery for a data centre

Built with dmg/20261108 (455f4f3f6): #1586, #1587, #1617, #1642–#1649

[All walkthroughs](Walkthroughs)

## What it models

PyPSA's [Quickstart 3 - Investments & Storage](https://github.com/PyPSA/PyPSA/blob/v1.2.4/docs/examples/example-3.ipynb).
A data centre in Seville has a constant 100 MW demand. Grid power costs 120 EUR/MWh. The
operator can build solar PV and a 4-hour battery. Find the least-cost sizes over a year
of hourly timesteps.

| Part | Overnight cost | Lifetime | Discount rate |
|---|---|---|---|
| Solar PV | 400 EUR/kW | 25 years | 5% |
| Battery storage | 150 EUR/kWh | 25 years | 5% |
| Battery inverter | 170 EUR/kW | 10 years in the problem table, 25 in PyPSA's code | 5% |

Round-trip efficiency is 90%, so each direction is √0.9 = 0.9486832980505138.

**Solar data.** Upstream downloads a model.energy series. This walkthrough uses the
committed series `backend/tests/fixtures/example_3_solar.csv` (8,760 hours of 2011, mean
capacity factor 0.2215), as the Python version does. The sizes therefore differ from
PyPSA's published answer; the reference below is PyPSA run on the same file.

The Python version is `docs/examples/pypsa/example-3/build_the_data_centre_network.ipynb`.

## Steps

### 1. Create the network with the time axis from the CSV

**New project**: `Quickstart 3`. **New network**: `Seville data centre`, framework `PyPSA`.
Under **Time axis**, choose **Upload CSV** and pick `example_3_solar.csv`. Column 1 is read
as the timestep. The form reports "8,760 timesteps · header "snapshot" skipped · no
repeats".

The dialog is now taller than a 900 px window and does not scroll, so **Create network**
is off screen. Click in **Name** and press **Enter**.

![Time axis from CSV](images/walkthroughs/quickstart-3/01-time-axis-from-csv.png)

The network page shows 8,760 hourly timesteps from 2011-01-01 00:00 to 2011-12-31 23:00.

![Network with time axis](images/walkthroughs/quickstart-3/02-network.png)

### 2. Add the carriers

**Add component → Carrier**. Names `grid`, `solar`, `battery` in one sheet (**Add another
name**). Click **Add 3 carriers to draft**.

![Three carriers](images/walkthroughs/quickstart-3/03-add-carriers.png)

### 3. Add the bus, the load and the grid supply

| Type | Name | Bus | Carrier | Values |
|---|---|---|---|---|
| Bus | seville | | | |
| Load | demand | seville | | P Set 100 |
| Generator | grid | seville | grid | P Nom 100, Marginal Cost 120 |

### 4. Add solar with the cost calculator

**Add component → Generator**. Name `solar`, Bus `seville`, Carrier `solar`. Tick
**P Nom Extendable**. Click the calculator button in **Capital Cost**:

| Field | Value |
|---|---|
| Overnight cost | 400 (Units, per kW) |
| Discount rate | 5 % |
| Lifetime | 25 years |

Click **Use**. Capital Cost becomes 28381 currency/MW.

![Cost calculator](images/walkthroughs/quickstart-3/04-solar-cost-calculator.png)

### 5. Add the battery

**Add component → StorageUnit**. Name `battery`, Bus `seville`, Carrier `battery`.

| Field | Value |
|---|---|
| P Nom Extendable | ticked |
| Max Hours | 4 |
| Efficiency Store | 0.9486832980505138 |
| Efficiency Dispatch | 0.9486832980505138 |
| Capital Cost | calculator: overnight cost 770 per kW, 5 %, 25 years |

770 per kW is the inverter plus four hours of storage: 170 + 4 × 150. The calculator takes
one overnight cost, so add them up first. Capital Cost becomes 54633.4.

![Add battery](images/walkthroughs/quickstart-3/05-add-battery.png)

### 6. Save the components

The draft holds 8 changes. **Save version…** with the title `Components`.

Save now: **Add series** stays disabled for a component that is only in the draft.

![Draft before save](images/walkthroughs/quickstart-3/06-draft.png)

### 7. Load the solar availability series

Open **Generator**. Scroll the grid right to **P Max Pu**. On the `solar` row, click
**Add series**, then **Load from CSV**.

![Add series](images/walkthroughs/quickstart-3/07-add-series.png)

Choose `example_3_solar.csv`. The Value column is `solar`. Click **Load 8,760 values**.

![Load series from CSV](images/walkthroughs/quickstart-3/08-load-series-csv.png)

The series shows 8,760 values, min 0, max 1, mean 0.221542. This saves a new version at
once ("Load p_max_pu for solar"); it does not go through the draft. Click **Done**.

![Series loaded](images/walkthroughs/quickstart-3/09-series-loaded.png)

### 8. Run

On the network page click **Run…**, keep the defaults, and click **Run**. It finishes in
about 5 s (solve time 1.4 s) with objective 4.129 × 10⁷, in full 41,292,856.68.

![Run succeeded](images/walkthroughs/quickstart-3/10-run-succeeded.png)

### 9. Read the sizes

**Generator**: P Nom Opt for solar is 709.685014 MW.

![Solar capacity](images/walkthroughs/quickstart-3/11-solar-capacity.png)

**StorageUnit**: P Nom Opt for battery is 342.58008 MW (4 h, so 1,370 MWh).

![Battery capacity](images/walkthroughs/quickstart-3/12-battery-capacity.png)

### 10. Average cost, grid use and the battery

Open **Statistics**. Add a custom statistic:

| Field | Value |
|---|---|
| Name | average_cost |
| Unit | currency/MWh |
| Expression | `objective() / sum(withdrawal(Load))` |

It gives 47.137964 currency/MWh. The built-in table gives supply, withdrawal, capex, opex
and revenue for each component.

![Statistics](images/walkthroughs/quickstart-3/13-statistics.png)

When is the grid used? In **Generator**, click the **Series · 8,760** chip in the grid row's
P column. Grid supply is in winter: mean 2.316 MW, so 20,291 MWh over the year.

![Grid dispatch](images/walkthroughs/quickstart-3/14-grid-dispatch.png)

How is the battery run? In **StorageUnit**, tick State Of Charge in **Columns** and click
its chip. It fills each day and empties each night, up to 1,370 MWh.

![Battery state of charge](images/walkthroughs/quickstart-3/15-battery-state-of-charge.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, on the same solar file, with `capital_cost` from
`annuity(0.05, 25)` for both parts as in PyPSA's code.

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| Objective | 41,292,856.68 | 41,292,841.86 | Within 15 EUR (3.6e-7) |
| Solar P Nom Opt | 709.685014 MW | 709.685014 MW | Yes |
| Battery P Nom Opt | 342.58008 MW | 342.58008 MW | Yes |
| Grid energy | 20.291431 GWh | 20,291.43 MWh | Yes |
| Solar energy | 906.635797 GWh | 906,635.80 MWh | Yes |
| Solar capex | 20.14157 M | 20.14 M | Yes |
| Battery capex | 18.716315 M | 18.72 M | Yes |
| Grid opex | 2.434972 M | 2.43 M | Yes |
| Average cost | 47.137964 /MWh | 47.137947 /MWh | Within rounding |

The 15 EUR gap comes from the cost calculator. It writes 28381 and 54633.4, where the
exact annuities are 28,380.98 and 54,633.39. Capacities match to every digit shown.

## Missing features

- **A capital cost with several parts.** The battery's inverter (per kW, 10 years) and
  storage (per kWh × Max Hours, 25 years) cannot be entered separately. The calculator takes
  one overnight cost and one lifetime, so the 10-year inverter life cannot be kept.
- **An energy balance chart.** Upstream plots dispatch for all components stacked over
  time. The UI shows one attribute at a time.
- **Export of the whole network** to a file (upstream writes `.xlsx` and `.nc`). The UI
  exports one component type at a time as CSV.

## Hard to do

- **Create network is off screen** after a CSV time axis is read (dialog 1,007 px tall in a
  900 px window, no scroll). Only Enter in Name gets past it.
- **Add series is disabled in the draft**, with no reason given. You must save a version
  before you can load the solar series.
- **A series load saves its own version.** Components go through the draft; a CSV series
  is saved at once as "Load p_max_pu for solar". The history mixes the two models.
- **The cost calculator rounds what it writes** (28381, 54633.4). Type the exact value if
  the objective must match to the euro.
- **The calculator's discount rate is in %**, but the Discount Rate field is per unit. The
  sheet's Overnight Cost and Discount Rate fields show "default NaN".
- **Output series are hard to find.** The Series page's Attribute list shows input
  attributes only. Dispatch and state of charge open from a chip in the grid, after
  ticking the column in **Columns**.
- **The series table prints full float precision** (25.483073507895668), while the grid
  rounds.
- **The built-in statistics table is wider than the page.** Capex, opex and revenue are
  past the right edge at 1440 px.
- **The network page and sidebar ignore the draft.** With 8 unsaved changes, every type
  count reads 0.
