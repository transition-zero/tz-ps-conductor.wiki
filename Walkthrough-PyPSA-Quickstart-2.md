# Quickstart 2: a three-zone market with linear and AC power flow

[All walkthroughs](Walkthroughs)

> **💡 Key learnings**
>
> **About the model**
>
> - **Power on a meshed network goes where physics sends it, not where it is sold.** In a
>   triangle of lines, power from zone 1 to zone 3 flows partly the direct way and partly
>   through zone 2, split by the lines' reactances. Once line_1 is full, sending more to
>   zone 3 also pushes more onto that line, so the dispatch must work round it.
> - **A price can sit between the generators' costs.** Zone 2's price, 11.25, is no
>   generator's cost: it is the cost of a mix of more gen_D and less gen_A that serves one
>   more MWh at zone 2 without overloading line_1.
> - **The optimisation uses a linear power flow; an AC power flow checks it.** The linear
>   model ignores losses and voltages, which keeps the problem fast. Fixing the dispatch
>   and running an AC power flow shows what it left out: 3.86 MW of losses, about 1% of the
>   load, covered by the slack generator, reactive power, and voltages that sag towards
>   the zone with the most load.
>
> **Using Conductor**
>
> - **Add another name fills in the next name for you** (`zone_2`, `zone_3`), and a value
>   typed once applies to every row until you click **Separate values**.
> - **Import CSV… adds many rows of one type at once.** It lists the rows for review
>   before they reach the draft.
> - **Fix optimal dispatch is a tick under After the solve.** The solve then writes the
>   fixed dispatch as a new version, ready for a power flow.
> - **Method → Power flow runs an AC power flow** on that version. Its extra outputs,
>   such as q and v_mag_pu, are added to a grid from **Columns**.

## What it models

PyPSA's [Quickstart 2 - Power Flow](https://github.com/PyPSA/PyPSA/blob/v1.4.0/docs/examples/example-2.ipynb).
Three zones on 11 kV, joined in a triangle by three lines. Zone 1 has two cheap
generators; zones 2 and 3 have one each.

Loads:

| Name | Bus | p_set (MW) |
|---|---|---|
| load_1 | zone_1 | 50 |
| load_2 | zone_2 | 60 |
| load_3 | zone_3 | 300 |

Generators:

| Name | Bus | p_nom (MW) | marginal_cost |
|---|---|---|---|
| gen_A | zone_1 | 140 | 7.5 |
| gen_B | zone_1 | 285 | 6 |
| gen_C | zone_2 | 90 | 14 |
| gen_D | zone_3 | 85 | 10 |

The question has two halves. First, the least-cost dispatch with the linear power flow
(reactance only): the price in each zone and the flow on each line. Then, with that
dispatch fixed, a non-linear AC power flow: the losses on the lines, the reactive power,
and the voltage at each bus. The slack generator, gen_A, covers the losses.

**Files to download**

- [`generators.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-quickstart-2/inputs/generators.csv): the four generators, for step 4.

## Steps

### 1. Create the project and the network

On **Home**, click **New project**, name it `Quickstart 2` and click **Create project**. Then click **New network**: Name `Three-zone market`, and under **Time axis → Define** start at 1 Jan 2026 00:00 for 1 hour. Click **Create network**.

![New network with one hourly timestep](images/walkthroughs/pypsa-quickstart-2/01-new-network.png)

### 2. Add the three buses in one panel

Open **Components → Buses**, then **▾ → Add in a panel…**. Name: `zone_1`. Click **Add another name** twice; it fills in `zone_2` and `zone_3`. v_nom: `11`, which applies to all three. Click **Add 3 buses to draft**.

![The Add bus menu](images/walkthroughs/pypsa-quickstart-2/02-add-menu.png)

![Three buses in one panel](images/walkthroughs/pypsa-quickstart-2/03-add-three-buses.png)

### 3. Add the three loads in one panel

Open **Loads**, then **▾ → Add in a panel…**. Name `load_1`, and **Add another name** twice. Click **Separate values** beside Bus and beside p_set, and fill in each load's bus and demand. Click **Add 3 loads to draft**.

| Name | Bus | p_set (MW) |
|---|---|---|
| load_1 | zone_1 | 50 |
| load_2 | zone_2 | 60 |
| load_3 | zone_3 | 300 |

![Three loads with separate values](images/walkthroughs/pypsa-quickstart-2/04-add-loads.png)

### 4. Import the generators from a CSV file

Four generators with different buses and costs are quicker as a file. Download [`generators.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-quickstart-2/inputs/generators.csv). Open **Generators**, then **▾ → Import CSV…**, and choose it. The review lists 4 new rows. Click **Import**.

`generators.csv`:

| name | bus | p_nom | marginal_cost |
|---|---|---|---|
| gen_A | zone_1 | 140 | 7.5 |
| gen_B | zone_1 | 285 | 6 |
| gen_C | zone_2 | 90 | 14 |
| gen_D | zone_3 | 85 | 10 |

![Import review with each row's values](images/walkthroughs/pypsa-quickstart-2/05-import-generators.png)

![Generators in the draft](images/walkthroughs/pypsa-quickstart-2/06-generators-imported.png)

### 5. Add the three lines in one panel

Open **Lines**, then **▾ → Add in a panel…**. Name `line_1`, and **Add another name** twice. r: `0.01` Ohm for all three. Click **Separate values** beside bus0, bus1, x and s_nom, and fill them in from the table. Click **Add 3 lines to draft**.

| Name | bus0 | bus1 | x (Ohm) | r (Ohm) | s_nom (MVA) |
|---|---|---|---|---|---|
| line_1 | zone_1 | zone_2 | 0.02 | 0.01 | 126 |
| line_2 | zone_1 | zone_3 | 0.02 | 0.01 | 250 |
| line_3 | zone_2 | zone_3 | 0.01 | 0.01 | 130 |

![Three lines with separate values](images/walkthroughs/pypsa-quickstart-2/07-add-lines.png)

### 6. Save the version

The version chip reads **V1 · Draft · 13 changes**. Click **Save version**, give it the title `Quickstart 2: three-zone market`, and click **Save v2**.

![Draft with 13 changes](images/walkthroughs/pypsa-quickstart-2/08-draft.png)

### 7. Optimise

Click **Solve** in the header. Keep **Method: Optimize**, and under **After the solve** tick **Fix optimal dispatch**, so the run also fixes the dispatch it finds. Click **Solve**. The run writes v3. The Solve page follows the run until it succeeds, with objective 2,835.

![Solve dialog with Fix optimal dispatch ticked](images/walkthroughs/pypsa-quickstart-2/09-solve-dialog.png)

![Solve succeeded](images/walkthroughs/pypsa-quickstart-2/10-solve-succeeded.png)

### 8. Read the prices, dispatch and flows

Click **View results**: the Components tab opens on v3, the version the solve wrote, with a **Results** group of columns. On Buses, **Columns**, search `v_ang` and tick it. Generators show p, and Lines p0 and p1. line_1 is at its 126 MW limit.

![Bus prices and angles](images/walkthroughs/pypsa-quickstart-2/11-bus-prices.png)

![Generator dispatch](images/walkthroughs/pypsa-quickstart-2/12-generator-dispatch.png)

![Line flows](images/walkthroughs/pypsa-quickstart-2/13-line-flows.png)

### 9. Run the AC power flow

Click **Solve** again. The run starts from v3, the version the first run wrote with the dispatch fixed. Choose **Method → Power flow** and click **Solve**.

![Method menu](images/walkthroughs/pypsa-quickstart-2/14-method-menu.png)

![Power flow options](images/walkthroughs/pypsa-quickstart-2/15-power-flow.png)

![Power flow succeeded](images/walkthroughs/pypsa-quickstart-2/16-pf-succeeded.png)

### 10. Read the losses, reactive power and voltages

Click **View results**. Generators: gen_A, the slack, now makes 53.861 MW, covering the losses; **Columns** adds q. Lines: p0 + p1 is no longer 0, and **Columns** adds q0 and q1. Buses: **Columns** adds v_mag_pu beside v_ang.

![Generators after the power flow](images/walkthroughs/pypsa-quickstart-2/17-pf-generators.png)

![Lines after the power flow](images/walkthroughs/pypsa-quickstart-2/18-pf-lines.png)

![Buses after the power flow](images/walkthroughs/pypsa-quickstart-2/19-pf-buses.png)

## Results

These are the values Conductor shows, and they match PyPSA's own results.

| Quantity | Value |
|---|---|
| Objective | 2,835 |
| zone_1 marginal_price | 7.5 |
| zone_2 marginal_price | 11.25 |
| zone_3 marginal_price | 10 |
| zone_1 v_ang after optimising (radians) | 0.015702 |
| zone_2 v_ang after optimising (radians) | -0.005124 |
| zone_3 v_ang after optimising (radians) | -0.010579 |
| gen_A p after optimising | 50 |
| gen_B p after optimising | 285 |
| gen_C p after optimising | 0 |
| gen_D p after optimising | 75 |
| line_1 p0 after optimising | 126 |
| line_1 p1 after optimising | -126 |
| line_2 p0 after optimising | 159 |
| line_2 p1 after optimising | -159 |
| line_3 p0 after optimising | 66 |
| line_3 p1 after optimising | -66 |
| gen_A p after power flow | 53.860705 |
| gen_A q after power flow | 7.379326 |
| gen_B p after power flow | 285 |
| gen_D p after power flow | 75 |
| line_1 p0 after power flow | 124.843189 |
| line_1 p1 after power flow | -123.554834 |
| line_1 q0 after power flow | -1.811567 |
| line_1 q1 after power flow | 4.388279 |
| line_2 p0 after power flow | 164.017515 |
| line_2 p1 after power flow | -161.787249 |
| line_2 q0 after power flow | 9.190894 |
| line_2 q1 after power flow | -4.730362 |
| line_3 p0 after power flow | 63.554834 |
| line_3 p1 after power flow | -63.212751 |
| line_3 q0 after power flow | -4.388279 |
| line_3 q1 after power flow | 4.730362 |
| Losses, sum of p0 + p1 (MW) | 3.860704 |
| zone_1 v_mag_pu after power flow | 1 |
| zone_1 v_ang after power flow (radians) | 0 |
| zone_2 v_mag_pu after power flow | 0.9902 |
| zone_2 v_ang after power flow (radians) | -0.020992 |
| zone_3 v_mag_pu after power flow | 0.985278 |
| zone_3 v_ang after power flow (radians) | -0.026748 |
