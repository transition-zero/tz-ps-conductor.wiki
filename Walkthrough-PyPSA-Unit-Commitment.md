# Unit commitment: coal and gas on one bus

[All walkthroughs](Walkthroughs)

## What it models

PyPSA's [Unit Commitment](https://docs.pypsa.org/latest/examples/unit-commitment/)
([notebook at v1.4.0](https://github.com/PyPSA/PyPSA/blob/v1.4.0/docs/examples/unit-commitment.ipynb)).
One bus, one load, and two generators, coal and gas. Each case adds one operating limit
and solves a mixed-integer problem: each committable generator is on or off in each
timestep. The question is what each limit does to the dispatch, the on/off pattern and
the cost.

| Case | What it shows | Timesteps |
|---|---|---|
| Minimum part load | Coal cannot run below 30%, so gas covers the 800 MW hour | 4 |
| Minimum up time | Gas, once on, stays on 3 timesteps | 4 |
| Minimum down time | Coal, once off, stays off 2 timesteps | 4 |
| Start-up and shut-down costs | 5,000 to start coal, 25 to stop gas | 4 |
| Time-varying start-up and shut-down costs | The costs are series, so the cheap unit starts early | 5 |
| Ramp limits | Coal ramps 10% up and 20% down per timestep | 6 |
| Ramp limits with expansion | The same, with coal's size optimised | 6 |
| Ramp limits at start-up and shut-down | Coal reaches only 10% in its first timestep on | 7 |
| Rolling horizon | 30 timesteps, solved upstream in six overlapping windows | 30 |

All nine cases are built in one project, as nine networks; four of them are copies of an
earlier one with a few cells changed. Every series, the demands and the time-varying
costs, is typed into the UI. Upstream's timesteps are the integers 0, 1, 2 and so on;
here they are hours from 1 January 2026, which does not change the answer.

## Steps

### 1. Create the project

Close the welcome dialog with **Go to Home**. On **Home**, click **New project**. Name: `Unit commitment`. Click **Create project**.

![New project](images/walkthroughs/pypsa-unit-commitment/01-new-project.png)

### 2. Minimum part load: create the network

On the project page, click **New network**. Name: `Minimum part load`. Under **Time axis**, choose **Define**: from 1 Jan 2026 00:00, for 4 hours, hourly. Click **Create network**.

The dialog's **Framework** is PyPSA already.

![New network](images/walkthroughs/pypsa-unit-commitment/02-new-network.png)

### 3. Add the components

Open **Components**. For each type, **More ways to add → Add in a panel…** opens a form; fill in the values in the table and click **Add to draft**. **committable** is a switch in the form's **Unit commitment** section.

The form picks the network's only bus itself. The unit commitment fields give their unit
as timesteps, and the form has no initial_status field.

Bus:

| Name |
|---|
| bus |

Load (its p_set series comes in step 5):

| Name |
|---|
| load |

Generators:

| Name | p_nom (MW) | marginal_cost (currency/MWh) | p_min_pu | committable |
|---|---|---|---|---|
| coal | 10000 | 20 | 0.3 | on |
| gas | 1000 | 70 | 0.1 | on |

![Add coal](images/walkthroughs/pypsa-unit-commitment/03-add-coal.png)

![Generators](images/walkthroughs/pypsa-unit-commitment/04-generators.png)

### 4. Save the draft

The version chip reads Draft · 4 changes. Click **Save version**, title it `Minimum part load`, and click **Save v2**.

![Draft](images/walkthroughs/pypsa-unit-commitment/05-draft.png)

### 5. Type the demand series

Open **Loads**, point at load's p_set cell and click **Add series**. In the panel, click the first value, type `4000` and press Enter, which moves down; type 6000, 5000 and 800 the same way. Save the version as `Demand`.

Add series starts the series from the static value. Typing at a person's pace into a
selected cell replaces its value, and Escape cancels an edit without closing the panel.

![Add series](images/walkthroughs/pypsa-unit-commitment/06-add-series.png)

![Typed series](images/walkthroughs/pypsa-unit-commitment/07-typed-series.png)

![Save the series](images/walkthroughs/pypsa-unit-commitment/08-save-series.png)

### 6. Solve

Click **Solve**. The Method is **Optimize**, the Solver HiGHS and the Algorithm Default. Click **Solve**: the Solve page follows the run, which succeeds with objective 356,000.

The Method list holds Optimize and Power flow; Fix optimal capacities and Fix optimal
dispatch are ticks under **After the solve**. None is a rolling horizon. The log shows
that the Default algorithm passes `solver: hipo`, which HiGHS ignores for a
mixed-integer problem with a warning.

![Solve methods](images/walkthroughs/pypsa-unit-commitment/09-solve-methods.png)

![Solve dialog](images/walkthroughs/pypsa-unit-commitment/10-solve-dialog.png)

![Solve succeeded](images/walkthroughs/pypsa-unit-commitment/11-solve-succeeded.png)

### 7. Read the commitment

Click **View results**, open **Generators**, open the columns menu (it reads **Default**) and tick status, start_up and shut_down. Click the p column's **2 series** link: the series page shows each generator's output over time, and the attribute in its breadcrumb, **p**, is a picker that switches to status and start_up.

status, start_up and shut_down are off in the default columns. Each value is read with
the series page's **Download CSV**.

![Columns](images/walkthroughs/pypsa-unit-commitment/12-columns.png)

![Status columns](images/walkthroughs/pypsa-unit-commitment/13-status-columns.png)

coal · status reads 1, 1, 1, 0: coal is off in the last hour, where the 800 MW load is
below its 3,000 MW part load. gas · status reads 0, 0, 0, 1. The chart joins the points
with sloped lines rather than steps.

![Status](images/walkthroughs/pypsa-unit-commitment/14-status.png)

coal · start_up reads 0, 1, 1, 1, though coal starts no time. With no start-up cost the
solver may set it to 1; nothing on the column or the page says so.

![Start-up](images/walkthroughs/pypsa-unit-commitment/15-start-up.png)

### 8. Minimum up time

In the **Network menu**, click **Make a copy…**, name it `Minimum up time`. In **Generators**, right-click gas, click **Edit…**, set stand_by_cost 50, up_time_before 0 and min_up_time 3, and click **Apply to draft**. In load's p_set panel, type 4000, 800, 5000, 3000. Save once and solve: objective 306,150.

The copy holds the load series. The draft holds the generator edit and the series edit
together (Draft · 2 changes), and one **Save version** saves both.

![Make a copy](images/walkthroughs/pypsa-unit-commitment/16-make-copy.png)

![Edit gas](images/walkthroughs/pypsa-unit-commitment/17-edit-gas.png)

![Edit the series](images/walkthroughs/pypsa-unit-commitment/18-edit-series.png)

![Save both](images/walkthroughs/pypsa-unit-commitment/19-save-both.png)

### 9. Minimum down time

**Make a copy…** of `Minimum part load`, named `Minimum down time`. Edit coal: min_down_time 2, down_time_before 1; gas: p_nom 4000. Type the load as 3000, 800, 3000, 8000, save and solve: objective 486,000. Coal is off for the first two timesteps.

![Minimum down time status](images/walkthroughs/pypsa-unit-commitment/20-down-time-status.png)

### 10. Start-up and shut-down costs

**Make a copy…** of `Minimum down time`, named `Start-up and shut-down costs`. Edit coal: down_time_before 0, start_up_cost 5000; gas: shut_down_cost 25. Solve: objective 491,025. Open **Statistics** and, beside **Group by**, choose **Component**.

Now start_up and shut_down are the events: coal start_up 0, 0, 1, 0; gas shut_down 0, 0,
1, 0. **start_up_opex** and **shut_down_opex** split those costs out of opex: coal's
opex, 225,000, is 220,000 of fuel plus the 5,000 start-up.

![Statistics](images/walkthroughs/pypsa-unit-commitment/21-statistics.png)

### 11. Count coal's start-ups

Under **Custom statistics**, click **Add custom statistic**. Name: `coal_start_ups`. Expression: `sum(Generator["coal"].start_up)`. The value reads 1. Click **Save**.

Saving the statistic saves a new version, `Add custom statistic coal_start_ups`, and keeps
the results.

![Add custom statistic](images/walkthroughs/pypsa-unit-commitment/22-add-custom-statistic.png)

![coal_start_ups](images/walkthroughs/pypsa-unit-commitment/23-coal-start-ups.png)

![Custom statistics](images/walkthroughs/pypsa-unit-commitment/24-custom-statistics.png)

### 12. Time-varying start-up and shut-down costs

New network `Time-varying start-up costs`, 5 hours, with a bus, a load and two committable generators. Add series for the load's p_set and for cheap-committable's start_up_cost and shut_down_cost, and type them in. Solve: objective 40. cheap-committable starts where starting is free.

Generators:

| Name | committable | p_nom (MW) | marginal_cost (currency/MWh) | p_min_pu | stand_by_cost (currency/h) | up_time_before | down_time_before | start_up_cost (currency) | shut_down_cost (currency) |
|---|---|---|---|---|---|---|---|---|---|
| cheap-committable | on | 10 | 0 | 0.01 | 10 | 0 | 0 | | |
| expensive-fallback | on | 10 | 100 | | | | | 0.1 | 0.1 |

Series:

| Timestep | load p_set (MW) | cheap-committable start_up_cost (currency) | cheap-committable shut_down_cost (currency) |
|---|---|---|---|
| 2026-01-01 00:00 | 0 | 0 | 100 |
| 2026-01-01 01:00 | 0.1 | 0 | 100 |
| 2026-01-01 02:00 | 10 | 100 | 100 |
| 2026-01-01 03:00 | 0.1 | 100 | 100 |
| 2026-01-01 04:00 | 0.1 | 100 | 0 |

The grid draws only the columns near its view; moving right from the name cell with the
arrow keys brings start_up_cost into view, where **Add series** appears.

![Start-up cost series](images/walkthroughs/pypsa-unit-commitment/25-start-up-cost-series.png)

![Save the cost series](images/walkthroughs/pypsa-unit-commitment/26-save-cost-series.png)

### 13. Ramp limits

New network `Ramp limits`, 6 hours. Neither generator is committable; coal has ramp_limit_up 0.1 and ramp_limit_down 0.2, in the form's **Operation** section. Type the load and solve: objective 950,000. Coal climbs 1,000 MW a timestep and falls 2,000 MW.

| Name | p_nom (MW) | marginal_cost (currency/MWh) | ramp_limit_up | ramp_limit_down |
|---|---|---|---|---|
| coal | 10000 | 20 | 0.1 | 0.2 |
| gas | 4000 | 70 | | |

| Timestep | load p_set (MW) |
|---|---|
| 2026-01-01 00:00 | 4000 |
| 2026-01-01 01:00 | 7000 |
| 2026-01-01 02:00 | 7000 |
| 2026-01-01 03:00 | 7000 |
| 2026-01-01 04:00 | 7000 |
| 2026-01-01 05:00 | 3000 |

![Coal dispatch with ramp limits](images/walkthroughs/pypsa-unit-commitment/27-ramp-coal-p.png)

### 14. Ramp limits with expansion

**Make a copy…** of `Ramp limits`, named `Ramp limits with expansion`. Edit coal: switch on p_nom_extendable, capital_cost 100, p_nom 0. Solve: the objective reads 1.675 × 10⁶, and coal's p_nom_opt is 5,000 MW.

Upstream gives no p_nom; 0 is PyPSA's default. With 5,000 MW, coal ramps 500 MW up and
1,000 MW down per timestep. From a million up, the Solve page shows the objective to four
significant figures only; the exact value, 1,675,000, is in the solver log.

![Coal extendable](images/walkthroughs/pypsa-unit-commitment/28-coal-extendable.png)

![p_nom_opt](images/walkthroughs/pypsa-unit-commitment/29-p-nom-opt.png)

### 15. Ramp limits at start-up and shut-down

New network `Ramp limits at start-up and shut-down`, 7 hours. Coal is committable, with ramp_limit_start_up 0.1 and ramp_limit_shut_down 0.15. Type the load and solve: the objective reads 1.149 × 10⁶. Coal starts at 1,000 MW and holds 1,500 MW before it shuts down.

| Name | committable | p_nom (MW) | marginal_cost (currency/MWh) | p_min_pu | ramp_limit_up | ramp_limit_down | ramp_limit_start_up | ramp_limit_shut_down |
|---|---|---|---|---|---|---|---|---|
| coal | on | 10000 | 20 | 0.05 | 0.2 | 0.25 | 0.1 | 0.15 |
| gas | | 10000 | 70 | | | | | |

| Timestep | load p_set (MW) |
|---|---|
| 2026-01-01 00:00 | 0 |
| 2026-01-01 01:00 | 200 |
| 2026-01-01 02:00 | 7000 |
| 2026-01-01 03:00 | 7000 |
| 2026-01-01 04:00 | 7000 |
| 2026-01-01 05:00 | 2000 |
| 2026-01-01 06:00 | 0 |

Upstream also sets `initial_status=0` on coal. PyPSA 1.4.0 has no such attribute and
ignores it, so the answer is the same without it; up_time_before and down_time_before set
the state before the first timestep.

![Coal dispatch with start-up ramps](images/walkthroughs/pypsa-unit-commitment/30-start-up-ramp-p.png)

### 16. Rolling horizon

New network `Rolling horizon`, 30 hours, with committable coal and gas as in the table. Type the load, 4000, 5000, 700, 800, 4000 six times, and solve: the objective reads 2.227 × 10⁶. The UI solves all 30 timesteps as one problem; upstream solves six overlapping windows.

| Name | committable | p_nom (MW) | marginal_cost (currency/MWh) | p_min_pu | min_up_time | min_down_time | up_time_before | ramp_limit_up | ramp_limit_down | ramp_limit_start_up | ramp_limit_shut_down | start_up_cost (currency) | shut_down_cost (currency) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| coal | on | 10000 | 20 | 0.3 | 3 | 2 | 1 | 1 | 1 | 1 | 1 | 200 | 150 |
| gas | on | 1000 | 70 | 0.1 | 3 | | 2 | | | | | 50 | 20 |

![Rolling horizon load](images/walkthroughs/pypsa-unit-commitment/31-rolling-load.png)

![Rolling horizon status](images/walkthroughs/pypsa-unit-commitment/32-rolling-status.png)

### 17. Solve again with a MIP gap

On the solved `Rolling horizon`, **Solve** says the version is already solved with these options, and its **Solve** is off. Open **Advanced**, set **MIP gap** to 0.5, and **Solve** is on again. The log shows the 50% tolerance, and the objective still reads 2.227 × 10⁶.

Under **Advanced → PyPSA** switching on **Linearised unit commitment** also turns
**Solve** on in the same version; no copy of the network is needed.

![Already solved](images/walkthroughs/pypsa-unit-commitment/33-already-solved.png)

![MIP gap](images/walkthroughs/pypsa-unit-commitment/34-mip-gap.png)

![MIP gap log](images/walkthroughs/pypsa-unit-commitment/35-mip-gap-log.png)

## Results

Each series is read from the series page's **Download CSV**. For a series, the row gives
the largest difference between the UI's value and upstream's at any timestep, so 0 is an
exact match; the series themselves are listed below the table.

| Quantity | Conductor | Upstream | Match |
|---|---|---|---|
| Minimum part load: objective | 356,000 | 356000 | yes |
| Minimum part load: coal p, largest difference (MW) | 0 | 0 | yes |
| Minimum part load: gas p, largest difference (MW) | 0 | 0 | yes |
| Minimum part load: coal status, largest difference | 0 | 0 | yes |
| Minimum part load: gas status, largest difference | 0 | 0 | yes |
| Minimum part load: coal start_up, 1 with no cost, as upstream | 1 | 1 | yes |
| Minimum up time: objective | 306,150 | 306150 | yes |
| Minimum up time: coal status, largest difference | 0 | 0 | yes |
| Minimum up time: gas status, largest difference | 0 | 0 | yes |
| Minimum up time: coal p, largest difference (MW) | 0 | 0 | yes |
| Minimum up time: gas p, largest difference (MW) | 0 | 0 | yes |
| Minimum down time: objective | 486,000 | 486000 | yes |
| Minimum down time: coal status, largest difference | 0 | 0 | yes |
| Minimum down time: gas status, largest difference | 0 | 0 | yes |
| Minimum down time: coal p, largest difference (MW) | 0 | 0 | yes |
| Minimum down time: gas p, largest difference (MW) | 0 | 0 | yes |
| Start-up and shut-down costs: objective | 491,025 | 491025 | yes |
| Start-up and shut-down costs: coal start_up, largest difference | 0 | 0 | yes |
| Start-up and shut-down costs: coal shut_down, largest difference | 0 | 0 | yes |
| Start-up and shut-down costs: gas shut_down, largest difference | 0 | 0 | yes |
| Start-up and shut-down costs: coal start_up_opex | 5,000 | 5000 | yes |
| Start-up and shut-down costs: gas shut_down_opex | 25 | 25 | yes |
| Start-up and shut-down costs: coal opex | 225,000 | 225000 | yes |
| Start-up and shut-down costs: gas opex | 266,025 | 266025 | yes |
| Start-up and shut-down costs: coal_start_ups | 1 | 1 | yes |
| Time-varying costs: objective | 40 | 40 | yes |
| Time-varying costs: cheap-committable start_up, largest difference | 0 | 0 | yes |
| Time-varying costs: cheap-committable shut_down, largest difference | 0 | 0 | yes |
| Ramp limits: objective | 950,000 | 950000 | yes |
| Ramp limits: coal p, largest difference (MW) | 0 | 0 | yes |
| Ramp limits: gas p, largest difference (MW) | 0 | 0 | yes |
| Ramp limits with expansion: objective | 1.675 × 10⁶ | 1675000 | yes |
| Ramp limits with expansion: coal p_nom_opt (MW) | 5,000 | 5000 | yes |
| Ramp limits with expansion: coal p, largest difference (MW) | 0 | 0 | yes |
| Ramp limits at start-up and shut-down: objective | 1.149 × 10⁶ | 1149000 | yes |
| Ramp limits at start-up and shut-down: coal p, largest difference (MW) | 0 | 0 | yes |
| Ramp limits at start-up and shut-down: gas p, largest difference (MW) | 0 | 0 | yes |
| Ramp limits at start-up and shut-down: coal status, largest difference | 0 | 0 | yes |
| Rolling horizon, one window: objective | 2.227 × 10⁶ | 2227450 | yes |
| Rolling horizon, one window: coal status, largest difference | 0 | 0 | yes |
| Rolling horizon, MIP gap 0.5, same version: objective | 2.227 × 10⁶ | 2227450 | yes |

The series compared:

- Minimum part load: coal p 4000, 6000, 5000, 0; gas p 0, 0, 0, 800; coal status 1, 1, 1, 0; gas status 0, 0, 0, 1.
- Minimum up time: coal p 3900, 0, 4900, 3000; gas p 100, 800, 100, 0; coal status 1, 0, 1, 1; gas status 1, 1, 1, 0.
- Minimum down time: coal p 0, 0, 3000, 8000; gas p 3000, 800, 0, 0; coal status 0, 0, 1, 1; gas status 1, 1, 0, 0.
- Start-up and shut-down costs: coal start_up 0, 0, 1, 0; coal shut_down 1, 0, 0, 0; gas shut_down 0, 0, 1, 0.
- Time-varying costs: cheap-committable start_up 1, 1, 0, 0, 0; shut_down 0, 0, 0, 0, 1.
- Ramp limits: coal p 4000, 5000, 6000, 7000, 5000, 3000; gas p 0, 2000, 1000, 0, 2000, 0.
- Ramp limits with expansion: coal p 4000, 4500, 5000, 5000, 4000, 3000.
- Ramp limits at start-up and shut-down: coal p 0, 0, 1000, 3000, 4000, 1500, 0; gas p 0, 200, 6000, 4000, 3000, 500, 0; coal status 0, 0, 1, 1, 1, 1, 0.
- Rolling horizon: coal status 1, 1, 0, 0, then 1, 1, 1, 0, 0 five times, then 1.

In the time-varying case, cheap-committable's last hour can be on or off at the same cost:
10 of stand-by cost, or 0.1 MW from expensive-fallback at 100, cost the same. The UI has it
off (status 0, 1, 1, 1, 0) where upstream has it on, so its status and p are not compared.

> **💡 Key learnings**
>
> - **A power plant is not a tap.** Unit commitment adds the on/off decision, and with it
>   the limits of real plants: a minimum output while on, minimum times on and off, the
>   cost of starting and stopping, and how fast output can change. Each limit stops the
>   cheap coal plant from following the load exactly, so dearer gas fills the gaps and the
>   cost rises.
> - **On/off decisions make the problem much harder.** Each is a yes or no, which makes a
>   mixed-integer problem. Its solve time grows fast with the number of plants and
>   timesteps, and a MIP gap trades a little accuracy for a much faster answer.
> - **Rolling horizon.** Besides accounting for imperfect forecast horizons in reality,
>   rolling horizon optimisation can also help manage computational complexity by
>   breaking up large problems into smaller chunks. The limited foresight leads to
>   suboptimal operational decisions, resulting in additional system costs compared to the
>   perfect foresight case. Here the 30 hours are solved as one window, with perfect
>   foresight; on this short, repeating load the six windows of a rolling horizon would
>   cost the same, but on a longer, less regular profile they need not.
