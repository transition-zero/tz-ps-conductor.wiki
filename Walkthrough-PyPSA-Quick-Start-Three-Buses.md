# Quick start, three buses: a ring of three buses with one generator and one load

Built with [43286d787](https://github.com/transition-zero/tz-ps-conductor/commit/43286d787b6a8c5880f718ba18ab95899da0931f) on 14 Dec 2026.

[All walkthroughs](Walkthroughs)

https://github.com/user-attachments/assets/8e5bfeba-06b7-467a-b826-bb0fb49f9bf1

## What it models

PyPSA's [Quick Start](https://docs.pypsa.org/v0.33.1/getting-started/quick-start.html) at v0.33.1 ([source](https://github.com/PyPSA/PyPSA/blob/v0.33.1/doc/getting-started/quick-start.rst)). Three buses on 20 kV are joined in a ring by three equal lines. A generator at bus 0 is set to 100 MW, and a load at bus 1 takes 100 MW and 100 MVar.

The question is what a non-linear AC power flow gives: how the power splits round the ring, what the lines lose, and the voltage at each bus. The quick start prints no results, so the values to match come from running its code with `network.pf()` in PyPSA 0.33.1, as the [minimal three node example](https://docs.pypsa.org/v0.33.1/examples/minimal_example_pf.html) it links to does. With no slack generator named, PyPSA makes My gen the slack, so it also covers the losses.

## Steps

### 1. Create the project and the network

On **Home**, click **New project**, name it `Quick start` and click **Create project**. Then click **New network**: Name `Three-bus ring`, and under **Time axis → Define** start at 1 Jan 2026 00:00 for 1 hour. Click **Create network**.

![New network with one hourly timestep](images/walkthroughs/pypsa-quick-start-three-buses/01-new-network.png)

### 2. Add the three buses in one panel

Open **Components → Buses**, then **▾ → Add in a panel…**. Name: `My bus 0`. Click **Add another name** twice; it fills in `My bus 1` and `My bus 2`. v_nom: `20`, which applies to all three. Click **Add 3 buses to draft**.

![The Add bus menu](images/walkthroughs/pypsa-quick-start-three-buses/02-add-menu.png)

![Three buses in one panel](images/walkthroughs/pypsa-quick-start-three-buses/03-add-three-buses.png)

### 3. Add the three lines in a ring

Open **Lines**, then **▾ → Add in a panel…**. Name `My line 0`, and **Add another name** twice. x: `0.1` and r: `0.01` Ohm for all three. Click **Separate values** beside bus0 and bus1, and join each bus to the next, with the last line back to `My bus 0`. Click **Add 3 lines to draft**.

| Name | bus0 | bus1 | x (Ohm) | r (Ohm) |
|---|---|---|---|---|
| My line 0 | My bus 0 | My bus 1 | 0.1 | 0.01 |
| My line 1 | My bus 1 | My bus 2 | 0.1 | 0.01 |
| My line 2 | My bus 2 | My bus 0 | 0.1 | 0.01 |

![Three lines with a bus0 and bus1 each](images/walkthroughs/pypsa-quick-start-three-buses/04-add-lines.png)

### 4. Add the generator at bus 0

Open **Generators**, then **▾ → Add in a panel…**. Name `My gen`, bus `My bus 0`. The panel does not list p_set or control: type each name in **Add a field**, then give p_set `100` and control `PQ`. Click **Add to draft**.

![p_set found with Add a field](images/walkthroughs/pypsa-quick-start-three-buses/05-generator-p-set.png)

![control as a text box holding PQ](images/walkthroughs/pypsa-quick-start-three-buses/06-generator-control.png)

![The generator ready to add](images/walkthroughs/pypsa-quick-start-three-buses/07-add-generator.png)

### 5. Add the load at bus 1

Open **Loads**, then **▾ → Add in a panel…**. Name `My load`, bus `My bus 1`, p_set `100`. Type `q_set` in **Add a field** and give it `100`. Click **Add to draft**.

![The load with p_set and q_set](images/walkthroughs/pypsa-quick-start-three-buses/08-add-load.png)

### 6. Save the version

The version chip reads **V1 · Draft · 8 changes**. Click **Save version**, give it the title `Quick start: three-bus ring`, and click **Save v2**.

![Draft with 8 changes](images/walkthroughs/pypsa-quick-start-three-buses/09-draft.png)

### 7. Run the power flow

Click **Solve** in the header. Choose **Method → Power flow** and click **Solve**. The Solve page follows the run until it succeeds, and the run writes v3.

![Method menu](images/walkthroughs/pypsa-quick-start-three-buses/10-method-menu.png)

![Power flow options](images/walkthroughs/pypsa-quick-start-three-buses/11-power-flow.png)

![Power flow succeeded](images/walkthroughs/pypsa-quick-start-three-buses/12-pf-succeeded.png)

### 8. Read the generator, the flows and the voltages

The header now shows **V3**, the version the run wrote. Open **Components**. Generators: My gen makes 100.346 MW, the load and the lines' losses; **Columns** adds q. Lines: **Columns** adds q0 and q1 beside p0 and p1. Buses: **Columns** adds v_mag_pu and v_ang.

![The generator after the power flow](images/walkthroughs/pypsa-quick-start-three-buses/13-pf-generator.png)

![Line flows after the power flow](images/walkthroughs/pypsa-quick-start-three-buses/14-pf-lines.png)

![Bus voltages after the power flow](images/walkthroughs/pypsa-quick-start-three-buses/15-pf-buses.png)

## Results compared with PyPSA

| Quantity | UI | PyPSA | Match |
|---|---|---|---|
| My gen q (MVar) | 103.462302 | 103.462302 | yes |
| My gen p (MW) | 100.34623 | 100.34623 | yes |
| My line 0 p0 (MW) | 66.897487 | 66.8974868 | yes |
| My line 0 p1 (MW) | -66.666667 | -66.6666667 | yes |
| My line 0 q0 (MVar) | 68.974868 | 68.9748682 | yes |
| My line 0 q1 (MVar) | -66.666667 | -66.6666667 | yes |
| My line 1 p0 (MW) | -33.333333 | -33.3333333 | yes |
| My line 1 p1 (MW) | 33.391038 | 33.3910384 | yes |
| My line 1 q0 (MVar) | -33.333333 | -33.3333333 | yes |
| My line 1 q1 (MVar) | 33.910384 | 33.9103837 | yes |
| My line 2 p0 (MW) | -33.391038 | -33.3910384 | yes |
| My line 2 p1 (MW) | 33.448743 | 33.4487434 | yes |
| My line 2 q0 (MVar) | -33.910384 | -33.9103837 | yes |
| My line 2 q1 (MVar) | 34.487434 | 34.4874341 | yes |
| My bus 0 v_mag_pu | 1 | 1 | yes |
| My bus 0 v_ang (radians) | 0 | 0 | yes |
| My bus 1 v_mag_pu | 0.981199 | 0.981198508 | yes |
| My bus 1 v_ang (radians) | -0.015288 | -0.015288022 | yes |
| My bus 2 v_mag_pu | 0.99057 | 0.990570316 | yes |
| My bus 2 v_ang (radians) | -0.007571 | -0.007571468 | yes |

The UI reproduces PyPSA's power flow: all 20 values match to the six decimal places the grid shows.

## Bugs

- [#2745](https://github.com/transition-zero/tz-ps-conductor/issues/2745) Power flow and Fix runs record no solve time, so the Outcome reads "None for this method" (open)

## Missing features

- [#3471](https://github.com/transition-zero/tz-ps-conductor/issues/3471) A generator's control is free text, not a choice of PQ, PV and Slack (open)
