# Unit commitment: coal and gas on one bus

Built with [d1d8dfab9](https://github.com/transition-zero/tz-ps-composer/commit/d1d8dfab97a2b19ede286bf5b5d19b7e4e273155) on 15 Nov 2026, from the `integration/fixes-2026-11-15` branch: `main` plus open fix PRs, not `main` alone.

[All walkthroughs](Walkthroughs)

https://github.com/user-attachments/assets/96f824d7-a6c9-4b5f-a167-7d9d1c6cb342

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

**Projects → New project.** Name: `Unit commitment`. Press Enter.

![New project](images/walkthroughs/pypsa-unit-commitment/01-new-project.png)

### 2. Minimum part load: create the network

**New network.** Name: `Minimum part load`, Framework: PyPSA. Under **Time axis**, choose **Define**: from 1 Jan 2026 00:00, for 4 hours, hourly. Click **Create network**.

![New network](images/walkthroughs/pypsa-unit-commitment/02-new-network.png)

### 3. Add the components

On the network page, **Add component** adds a bus, a load and two generators, coal and gas, with the values in the table. **Committable** is a common field; ticking it shows a **Unit commitment** section with the rest.

| Type | Name | Bus | Values |
|---|---|---|---|
| Bus | bus | | |
| Load | load | bus | (series in step 5) |
| Generator | coal | bus | P Nom 10000, Marginal Cost 20, P Min Pu 0.3, Committable |
| Generator | gas | bus | P Nom 1000, Marginal Cost 70, P Min Pu 0.1, Committable |

![Committable](images/walkthroughs/pypsa-unit-commitment/03-show-all-fields.png)

![Add coal](images/walkthroughs/pypsa-unit-commitment/04-add-coal.png)

### 4. Save the draft

The draft bar reads 4 unsaved changes, and the network page lists the types in the draft. Click **Save version…** and save as `Minimum part load`.

![Draft](images/walkthroughs/pypsa-unit-commitment/05-draft.png)

### 5. Type the demand series

Open **Load** and click **Add series** in load's P Set cell: the panel now offers **Start from the static value**. To type the values, click **Edit series**, choose **p_set**, click load's first cell, press Enter, type `4000` and press Enter; move down for 6000, 5000 and 800, then **Save version…**.

![No series held](images/walkthroughs/pypsa-unit-commitment/06-no-series.png)

In the panel, typing `4000` into a selected cell at a person's pace replaces its value, and
Escape cancels the edit without closing the panel. The **Edit series** page is still the
quicker way to type a whole column.

![Typing into the panel](images/walkthroughs/pypsa-unit-commitment/07-panel-drops-keys.png)

![Typed series](images/walkthroughs/pypsa-unit-commitment/08-typed-series.png)

![Series draft](images/walkthroughs/pypsa-unit-commitment/09-series-draft.png)

### 6. Run

**Run…** in the header. The Method is **Optimize**, the Solver `highs` and the Algorithm `Default`. Click **Run**, then the **Running** link. The run succeeds with objective 356,000.

The Method list holds Optimize, Power flow, Fix optimal capacities and Fix optimal
dispatch. None is a rolling horizon. On the run's page, the run id's Copy button wraps onto
a line of its own.

![Run methods](images/walkthroughs/pypsa-unit-commitment/10-run-methods.png)

![Run dialog](images/walkthroughs/pypsa-unit-commitment/11-run-dialog.png)

![Run succeeded](images/walkthroughs/pypsa-unit-commitment/12-run-succeeded.png)

### 7. Read the commitment

From the run page, open **Components → Generator** and click **Columns → Outputs only**. Move right to coal's Status chip, click it, then **Open in grid**: the page shows the status of coal and gas over time. The **Attribute** picker switches to p and start_up.

![Status chip](images/walkthroughs/pypsa-unit-commitment/13-status-chip.png)

Status, Start Up and Shut Down are default columns for a committable generator. **Outputs
only** puts them after the other outputs, so the grid scrolls to the right; the breadcrumb
cuts the project, network and type names short.

![Status panel](images/walkthroughs/pypsa-unit-commitment/14-status-panel.png)

coal · status reads 1, 1, 1, 0: coal is off in the last hour, where the 800 MW load is
below its 3,000 MW part load. gas · status reads 0, 0, 0, 1. The charts draw each value as a
step to the end of its timestep; the last time-axis label is cut at the right edge.

![Status of coal and gas](images/walkthroughs/pypsa-unit-commitment/15-status-grid.png)

coal · start_up reads 0, 1, 1, 1, though coal starts no time. With no start-up cost the
solver may set it to 1, as PyPSA does; the Start Up column header's tooltip now says
"Not events: the start-up cost is 0."

![Start-up](images/walkthroughs/pypsa-unit-commitment/16-start-up.png)

### 8. Minimum up time

On the network page, **Network actions → Save as new network…**, name `Minimum up time`. On **Generator**, click gas's **Edit** button, set Stand By Cost 50, Up Time Before 0 and Min Up Time 3, and click **Apply to draft**. On **Edit series**, type the load as 4000, 800, 5000, 3000: the draft holds both changes. Save the version and run: objective 306,150.

![Save as new network](images/walkthroughs/pypsa-unit-commitment/17-save-as.png)

![Edit gas](images/walkthroughs/pypsa-unit-commitment/18-edit-gas.png)

The copy holds the load series, so only the two changed cells are typed. The draft holds
the generator edit and the series edit together, and one **Save version…** saves both.

![Edit the series](images/walkthroughs/pypsa-unit-commitment/19-edit-series.png)

![Save the draft](images/walkthroughs/pypsa-unit-commitment/20-save-series.png)

### 9. Minimum down time

**Save as new network…** from `Minimum part load`, name `Minimum down time`. Edit coal: Min Down Time 2, Down Time Before 1; gas: P Nom 4000. Type the load as 3000, 800, 3000, 8000 and run: objective 486,000. Coal is off for the first two timesteps.

![Minimum down time status](images/walkthroughs/pypsa-unit-commitment/21-down-time-status.png)

### 10. Start-up and shut-down costs

**Save as new network…** from `Minimum down time`, name `Start-up and shut-down costs`. Edit coal: Down Time Before 0, Start Up Cost 5000; gas: Shut Down Cost 25. Run: objective 491,025. **Open statistics**: Start Up Opex reads coal's 5,000 and Shut Down Opex gas's 25. **Add custom statistic** counts coal's start-ups: `sum(Generator["coal"].start_up)` is 1.

Now Start Up and Shut Down are the events: coal start_up 0, 0, 1, 0; gas shut_down 0, 0,
1, 0. The built-in statistics cut their headers ("Optimal Capaci…") and put Opex past the
right edge at 1440 px, so the grid scrolls. There, **Start Up Opex** and **Shut Down Opex**
split the start-up and shut-down costs out of Opex: coal's opex, 225 k, is 220,000 of fuel
plus the 5,000 start-up. Saving the custom statistic saves a new version, titled "replace
derived values".

![Statistics](images/walkthroughs/pypsa-unit-commitment/22-statistics.png)

![Start-up and shut-down costs](images/walkthroughs/pypsa-unit-commitment/23-statistics-costs.png)

![Start-ups statistic](images/walkthroughs/pypsa-unit-commitment/24-start-ups-statistic.png)

### 11. Time-varying start-up and shut-down costs

**New network** `Time-varying start-up costs`, 5 hours, with a bus, a load and two committable generators. On **Edit series**, type the load and cheap-committable's Start Up Cost and Shut Down Cost as series. Run: objective 40. cheap-committable starts where starting is free.

| Name | Values |
|---|---|
| cheap-committable | Committable, P Nom 10, Marginal Cost 0, P Min Pu 0.01, Stand By Cost 10, Up Time Before 0, Down Time Before 0 |
| expensive-fallback | Committable, P Nom 10, Marginal Cost 100, Start Up Cost 0.1, Shut Down Cost 0.1 |

| Series | Values |
|---|---|
| Load p_set | 0, 0.1, 10, 0.1, 0.1 |
| cheap-committable start_up_cost | 0, 0, 100, 100, 100 |
| cheap-committable shut_down_cost | 100, 100, 100, 100, 0 |

![Start-up cost series](images/walkthroughs/pypsa-unit-commitment/25-start-up-cost-series.png)

![Save the cost series](images/walkthroughs/pypsa-unit-commitment/26-save-cost-series.png)

### 12. Ramp limits

**New network** `Ramp limits`, 6 hours. Neither generator is committable; coal has Ramp Limit Up 0.1 and Ramp Limit Down 0.2, under **Show all 45 fields**. Type the load and run: objective 950,000. Coal climbs 1,000 MW a timestep and falls 2,000 MW.

| Name | Values |
|---|---|
| coal | P Nom 10000, Marginal Cost 20, Ramp Limit Up 0.1, Ramp Limit Down 0.2 |
| gas | P Nom 4000, Marginal Cost 70 |

Load p_set: 4000, 7000, 7000, 7000, 7000, 3000. For a generator that is not committable,
the ramp limits stay under **Show all 45 fields**; ticking **Committable** shows them in the
**Unit commitment** section.

![Coal dispatch with ramp limits](images/walkthroughs/pypsa-unit-commitment/27-ramp-coal-p.png)

### 13. Ramp limits with expansion

**Save as new network…** from `Ramp limits`, name `Ramp limits with expansion`. Edit coal: tick **P Nom Extendable**, Capital Cost 100, P Nom 0. Run: objective 1,675,000, and coal's P Nom Opt is 5,000 MW.

Upstream gives no P Nom; 0 is PyPSA's default. With 5,000 MW, coal ramps 500 MW up and
1,000 MW down per timestep.

![Coal extendable](images/walkthroughs/pypsa-unit-commitment/28-coal-extendable.png)

![P Nom Opt](images/walkthroughs/pypsa-unit-commitment/29-p-nom-opt.png)

### 14. Ramp limits at start-up and shut-down

**New network** `Ramp limits at start-up and shut-down`, 7 hours. Coal is committable, with Ramp Limit Start Up 0.1 and Ramp Limit Shut Down 0.15. Type the load and run: objective 1,149,000. Coal starts at 1,000 MW and holds 1,500 MW before it shuts down.

| Name | Values |
|---|---|
| coal | Committable, P Nom 10000, Marginal Cost 20, P Min Pu 0.05, Ramp Limit Up 0.2, Ramp Limit Down 0.25, Ramp Limit Start Up 0.1, Ramp Limit Shut Down 0.15 |
| gas | P Nom 10000, Marginal Cost 70 |

Load p_set: 0, 200, 7000, 7000, 7000, 2000, 0. Upstream also sets `initial_status=0` on
coal. PyPSA 1.4.0 has no such attribute and ignores it, so the answer is the same without
it; Up Time Before and Down Time Before are the attributes that set the state before the
first timestep.

![Coal dispatch with start-up ramps](images/walkthroughs/pypsa-unit-commitment/30-start-up-ramp-p.png)

### 15. Rolling horizon

**New network** `Rolling horizon`, 30 hours, with committable coal and gas as in the table. Type the load, 4000, 5000, 700, 800, 4000 six times, and run: objective 2,227,450. The UI solves all 30 timesteps as one problem; upstream solves six overlapping windows.

| Name | Values |
|---|---|
| coal | Committable, P Nom 10000, Marginal Cost 20, P Min Pu 0.3, Min Up Time 3, Min Down Time 2, Up Time Before 1, Ramp Limit Up 1, Ramp Limit Down 1, Ramp Limit Start Up 1, Ramp Limit Shut Down 1, Start Up Cost 200, Shut Down Cost 150 |
| gas | Committable, P Nom 1000, Marginal Cost 70, P Min Pu 0.1, Min Up Time 3, Up Time Before 2, Start Up Cost 50, Shut Down Cost 20 |

The sidebar wraps long network names rather than cutting them.

![Sidebar](images/walkthroughs/pypsa-unit-commitment/31-rail.png)

![Rolling horizon load](images/walkthroughs/pypsa-unit-commitment/32-rolling-load.png)

![Save the rolling horizon load](images/walkthroughs/pypsa-unit-commitment/33-save-rolling-load.png)

![Rolling horizon status](images/walkthroughs/pypsa-unit-commitment/34-rolling-status.png)

### 16. Run again with a MIP gap

On the solved `Rolling horizon`, **Run…** says the version is already solved with these options, and **Run** is off. Open **Advanced**, set **MIP gap** to 0.5, and **Run** is on again. The log shows the 50% tolerance, and the objective is still 2,227,450.

The network page's Latest run shows the objective as 2,227,450. Ticking **Linearised unit
commitment** also turns **Run** on, on the same version; no copy of the network is needed.

![Latest run](images/walkthroughs/pypsa-unit-commitment/35-latest-run.png)

![Already solved](images/walkthroughs/pypsa-unit-commitment/36-already-solved.png)

![MIP gap](images/walkthroughs/pypsa-unit-commitment/37-mip-gap.png)

![MIP gap log](images/walkthroughs/pypsa-unit-commitment/38-mip-gap-log.png)

## Results compared with PyPSA

PyPSA 1.4.0 with HiGHS 1.15.1, upstream's code for each case. "Status" is each committable
generator's on/off series, read from the series page's **Download CSV**. The start-up and
shut-down costs are PyPSA's `n.statistics.opex(cost_types=["start_up_cost"])` and
`["shut_down_cost"]`, which the notebook does not print.

| Case | Quantity | UI | PyPSA | Match |
|---|---|---|---|---|
| Minimum part load | Objective | 356,000 | 356,000 | Yes |
| | coal p / status | 4000, 6000, 5000, 0 / 1, 1, 1, 0 | same | Yes |
| | gas p / status | 0, 0, 0, 800 / 0, 0, 0, 1 | same | Yes |
| Minimum up time | Objective | 306,150 | 306,150 | Yes |
| | coal p / status | 3900, 0, 4900, 3000 / 1, 0, 1, 1 | same | Yes |
| | gas p / status | 100, 800, 100, 0 / 1, 1, 1, 0 | same | Yes |
| Minimum down time | Objective | 486,000 | 486,000 | Yes |
| | coal p / status | 0, 0, 3000, 8000 / 0, 0, 1, 1 | same | Yes |
| | gas p / status | 3000, 800, 0, 0 / 1, 1, 0, 0 | same | Yes |
| Start-up and shut-down costs | Objective | 491,025 | 491,025 | Yes |
| | coal start_up / shut_down | 0, 0, 1, 0 / 1, 0, 0, 0 | same | Yes |
| | gas shut_down | 0, 0, 1, 0 | same | Yes |
| | coal Start Up Opex / gas Shut Down Opex | 5 k / 25 currency | 5,000 / 25 | Yes |
| | coal / gas Opex | 225 k / 266.025 k currency | 225,000 / 266,025 | Yes |
| | coal_start_ups (custom statistic) | 1 | 1 | Yes |
| Time-varying costs | Objective | 40 | 40 | Yes |
| | cheap-committable p / status | 0, 0.1, 10, 0.1, 0.1 / 0, 1, 1, 1, 1 | same | Yes |
| | cheap-committable start_up / shut_down | 1, 1, 0, 0, 0 / 0, 0, 0, 0, 1 | same | Yes |
| Ramp limits | Objective | 950,000 | 950,000 | Yes |
| | coal p | 4000, 5000, 6000, 7000, 5000, 3000 | same | Yes |
| | gas p | 0, 2000, 1000, 0, 2000, 0 | same | Yes |
| Ramp limits with expansion | Objective | 1,675,000 | 1,675,000 | Yes |
| | coal P Nom Opt | 5,000 MW | 5,000 MW | Yes |
| | coal p | 4000, 4500, 5000, 5000, 4000, 3000 | same | Yes |
| Ramp limits at start-up and shut-down | Objective | 1,149,000 | 1,149,000 | Yes |
| | coal p / status | 0, 0, 1000, 3000, 4000, 1500, 0 / 0, 0, 1, 1, 1, 1, 0 | same | Yes |
| | gas p | 0, 200, 6000, 4000, 3000, 500, 0 | same | Yes |
| Rolling horizon, one window | Objective | 2,227,450 | 2,227,450 | Yes |
| | coal status | 1, 1, 0, 0, then 1, 1, 1, 0, 0 five times, then 1 | same | Yes |
| | Objective with MIP gap 0.5, same version | 2,227,450 | 2,227,450 | Yes |
| Rolling horizon, upstream's six windows | Total cost of the joined result | 2,227,450 | 2,225,000 fuel + 1,450 start-up + 1,000 shut-down = 2,227,450 | Same cost |

The UI reproduces every one of the nine answers, on/off series included. The rolling
horizon is solved as one 30-timestep problem, which here costs the same as upstream's six
windows; with a longer load profile it need not.
## Bugs

- [#2105](https://github.com/transition-zero/tz-ps-composer/issues/2105) On a run's page, the run id's Copy button wraps onto a line of its own (open)
- [#2106](https://github.com/transition-zero/tz-ps-composer/issues/2106) Saving a custom statistic adds a version titled "replace derived values" (open)
- [#2108](https://github.com/transition-zero/tz-ps-composer/issues/2108) On a type's page after a run, the breadcrumb cuts the network and type names to a few letters (open)
- [#2109](https://github.com/transition-zero/tz-ps-composer/issues/2109) A series chart clips its last time-axis label at the right edge (open)
- [#1783](https://github.com/transition-zero/tz-ps-composer/issues/1783) Typing into a selected cell of the series panel drops the keys (closed)
- [#1779](https://github.com/transition-zero/tz-ps-composer/issues/1779) Escape inside an editor closes the whole sheet or panel, not just the editor (closed)
- [#1781](https://github.com/transition-zero/tz-ps-composer/issues/1781) Series charts end at the last timestep, so its value shows only as a vertical line at the right edge (closed)
- [#1773](https://github.com/transition-zero/tz-ps-composer/issues/1773) After a run succeeds, the network page and header can still show it as Running or Run queued (closed)
- [#1787](https://github.com/transition-zero/tz-ps-composer/issues/1787) The History card cuts its All runs button at the right edge (closed)
- [#1784](https://github.com/transition-zero/tz-ps-composer/issues/1784) An edited series cell reads 3000 while the saved cells beside it read 4,000 (closed)
- [#1711](https://github.com/transition-zero/tz-ps-composer/issues/1711) A long unit is cut off in the Add sheet: Marginal Cost Quadratic reads currency/MW… (closed)
- [#1712](https://github.com/transition-zero/tz-ps-composer/issues/1712) History shows a raw request id (request urn:uuid:…) under a version with no description (closed)
- [#1780](https://github.com/transition-zero/tz-ps-composer/issues/1780) Series charts label the time axis with US dates and a 12-hour clock (closed)

## Missing features

- [#1413](https://github.com/transition-zero/tz-ps-composer/issues/1413) Support PyPSA's other optimisation methods (rolling horizon, SCLOPF, MGA, AC power-flow check, …) (open)
- [#1804](https://github.com/transition-zero/tz-ps-composer/issues/1804) Built-in opex mixes start-up and shut-down costs with fuel cost (open)
- [#1806](https://github.com/transition-zero/tz-ps-composer/issues/1806) No Initial Status field for a committable generator (closed)

## Hard to do

- [#2118](https://github.com/transition-zero/tz-ps-composer/issues/2118) With Columns → Outputs only, a committable generator's Status comes after every other output (open)
- [#2104](https://github.com/transition-zero/tz-ps-composer/issues/2104) Built-in statistics cut off their headers and put Opex past the right edge at 1440 px (open)
- [#1798](https://github.com/transition-zero/tz-ps-composer/issues/1798) Committable, the unit commitment fields and the ramp limits are only under Show all fields (closed)
- [#1713](https://github.com/transition-zero/tz-ps-composer/issues/1713) Dispatch and flow (P, P0, P1) are off screen even with Columns → Outputs only (closed)
- [#1799](https://github.com/transition-zero/tz-ps-composer/issues/1799) Start Up and Shut Down read 1 when they carry no cost, with no note (closed)
- [#1792](https://github.com/transition-zero/tz-ps-composer/issues/1792) The network page's Latest run shows the objective only in scientific notation (closed)
- [#1095](https://github.com/transition-zero/tz-ps-composer/issues/1095) Hold series edits locally with the component draft and save them together (closed)
