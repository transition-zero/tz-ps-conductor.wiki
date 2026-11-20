**In short**

- Each walkthrough builds one of PyPSA's examples in Conductor's UI, starting from an empty project.
- It then runs the network and checks the answer against PyPSA's.
- All six match PyPSA.
- What got in the way is filed as an issue: 9 are open and 14 are closed. See [Findings](#findings).

## The walkthroughs

| Walkthrough | Models | Matches PyPSA | Built with |
|---|---|---|---|
| [Quickstart 1](Walkthrough-PyPSA-Quickstart-1) | Two-zone market with a congested line and quadratic costs | **Yes**<ul><li>Objective 39,450</li><li>Prices 19.00009 / 35.00011</li><li>Congestion rent 6,400.008</li></ul> | [d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f445d71d133b303a9f5f5d819d010e5a3d), 19 Nov 2026 |
| [Quickstart 2](Walkthrough-PyPSA-Quickstart-2) | Three-zone market with linear and AC power flow | **Yes**<ul><li>Objective 2,835</li><li>AC power flow losses 3.860704 MW</li><li>V Mag Pu 1 / 0.9902 / 0.985278</li></ul> | [d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f445d71d133b303a9f5f5d819d010e5a3d), 19 Nov 2026 |
| [Quickstart 3](Walkthrough-PyPSA-Quickstart-3) | Solar and battery sizing for a data centre over 8,760 hours | **Yes**<ul><li>Objective 41,292,841.86</li><li>Solar 709.685014 MW</li><li>Battery 342.58008 MW</li><li>Solar energy is not unique, so it is not compared</li></ul> | [d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f445d71d133b303a9f5f5d819d010e5a3d), 19 Nov 2026 |
| [Capacity expansion, single node](Walkthrough-PyPSA-Capacity-Expansion-Single-Node) | Wind, solar, battery and hydrogen for one node over 2,920 3-hour timesteps | **Yes**, with weightings of 3 set from the spacing<ul><li>Objective 10,132,586,933.38</li><li>Price 139.501934</li><li>Every capacity and cost, to the digit</li></ul> | [d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f445d71d133b303a9f5f5d819d010e5a3d), 19 Nov 2026 |
| [Capacity expansion, three nodes](Walkthrough-PyPSA-Capacity-Expansion-Three-Nodes) | Three Australian regions in three stages: renewables, storage, HVDC | **Yes**, with weightings of 3 set from the spacing<ul><li>Objectives 31,635,086,948.61 / 14,034,045,471.28 / 12,984,993,665.65</li><li>Every capacity, store size, price and dual</li></ul> | [d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f445d71d133b303a9f5f5d819d010e5a3d), 19 Nov 2026 |
| [Unit commitment](Walkthrough-PyPSA-Unit-Commitment) | Coal and gas on one bus in 9 cases: part load, up and down times, start-up and shut-down costs, ramp limits | **Yes**, all 9 cases<ul><li>Objectives 356,000 / 306,150 / 486,000 / 491,025 / 40 / 950,000 / 1,675,000 / 1,149,000 / 2,227,450</li><li>Every status series but one tie</li><li>The rolling horizon is solved as one window</li></ul> | [d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f445d71d133b303a9f5f5d819d010e5a3d), 19 Nov 2026 |

## How they were built

- **Every step was done in the UI.** Nothing was imported as a `.nc` file, and no API call was used.
- **Capacity expansion:** a scratch script cut the upstream series files to every third row before upload, and merged the two header rows of one file. The pages say why.
- **Unit commitment:** every series was typed into the UI.

## Findings

Each finding is a GitHub issue labelled `walkthrough`. Within each table, those hit in more walkthroughs come first.

### Open

| Issue | Finding | Kind | Hit in |
|---|---|---|---|
| [#2370](https://github.com/transition-zero/tz-ps-composer/issues/2370) | Built-in statistics cut off their values (709.68…), and still scroll sideways with storage, at 1440 px | Hard to do | <ul><li>Capacity expansion, single node</li><li>Capacity expansion, three nodes</li><li>Quickstart 1</li><li>Quickstart 3</li></ul> |
| [#1801](https://github.com/transition-zero/tz-ps-composer/issues/1801) | No energy balance chart, and no sum of one attribute across components over time | Missing feature | <ul><li>Capacity expansion, single node</li><li>Capacity expansion, three nodes</li><li>Quickstart 3</li></ul> |
| [#1526](https://github.com/transition-zero/tz-ps-composer/issues/1526) | Epic: Keep snapshot weightings, show them and solve with them | Missing feature | <ul><li>Capacity expansion, single node</li><li>Capacity expansion, three nodes</li></ul> |
| [#2369](https://github.com/transition-zero/tz-ps-composer/issues/2369) | A run can give another optimum than PyPSA where the answer is not unique, with nothing to say so | Hard to do | <ul><li>Quickstart 3</li><li>Unit commitment</li></ul> |
| [#1413](https://github.com/transition-zero/tz-ps-composer/issues/1413) | Support PyPSA's other optimisation methods (rolling horizon, SCLOPF, MGA, AC power-flow check, …) | Missing feature | Unit commitment |
| [#1796](https://github.com/transition-zero/tz-ps-composer/issues/1796) | A constraint covers one pair of components, so one is needed per region | Missing feature | Capacity expansion, three nodes |
| [#1797](https://github.com/transition-zero/tz-ps-composer/issues/1797) | Rows with different values need one Add component sheet each | Hard to do | Capacity expansion, single node |
| [#1802](https://github.com/transition-zero/tz-ps-composer/issues/1802) | No rolling mean or resampling in series charts | Missing feature | Capacity expansion, three nodes |
| [#1803](https://github.com/transition-zero/tz-ps-composer/issues/1803) | No view of the optimisation model | Missing feature | Quickstart 2 |

### Closed

| Issue | Finding | Kind | Hit in |
|---|---|---|---|
| [#2104](https://github.com/transition-zero/tz-ps-composer/issues/2104) | Built-in statistics cut off their headers and put Opex past the right edge at 1440 px | Hard to do | <ul><li>Capacity expansion, single node</li><li>Capacity expansion, three nodes</li><li>Quickstart 1</li><li>Quickstart 3</li><li>Unit commitment</li></ul> |
| [#2106](https://github.com/transition-zero/tz-ps-composer/issues/2106) | Saving a custom statistic adds a version titled "replace derived values" | Bug | <ul><li>Capacity expansion, single node</li><li>Capacity expansion, three nodes</li><li>Quickstart 3</li><li>Unit commitment</li></ul> |
| [#2105](https://github.com/transition-zero/tz-ps-composer/issues/2105) | On a run's page, the run id's Copy button wraps onto a line of its own | Bug | <ul><li>Capacity expansion, three nodes</li><li>Quickstart 2</li><li>Unit commitment</li></ul> |
| [#1795](https://github.com/transition-zero/tz-ps-composer/issues/1795) | A capital cost with several parts cannot be entered in the cost calculator | Missing feature | <ul><li>Capacity expansion, single node</li><li>Quickstart 3</li></ul> |
| [#2108](https://github.com/transition-zero/tz-ps-composer/issues/2108) | On a type's page after a run, the breadcrumb cuts the network and type names to a few letters | Bug | <ul><li>Capacity expansion, three nodes</li><li>Unit commitment</li></ul> |
| [#2109](https://github.com/transition-zero/tz-ps-composer/issues/2109) | A series chart clips its last time-axis label at the right edge | Bug | <ul><li>Capacity expansion, three nodes</li><li>Unit commitment</li></ul> |
| [#1659](https://github.com/transition-zero/tz-ps-composer/issues/1659) | Export a whole network to one file | Missing feature | Quickstart 3 |
| [#1714](https://github.com/transition-zero/tz-ps-composer/issues/1714) | No built-in congestion rent or line loading statistic | Missing feature | Quickstart 1 |
| [#1793](https://github.com/transition-zero/tz-ps-composer/issues/1793) | A power flow run's solver output shows only "Running pf()" | Missing feature | Quickstart 2 |
| [#1804](https://github.com/transition-zero/tz-ps-composer/issues/1804) | Built-in opex mixes start-up and shut-down costs with fuel cost | Missing feature | Unit commitment |
| [#2107](https://github.com/transition-zero/tz-ps-composer/issues/2107) | The cost calculator ignores snapshot weightings: it scales to 2,920 / 8,760 on a network weighted 3 | Bug | Capacity expansion, single node |
| [#2116](https://github.com/transition-zero/tz-ps-composer/issues/2116) | A toast covers the text at the foot of a dialog, such as the series count in Import a sheet | Bug | Capacity expansion, three nodes |
| [#2117](https://github.com/transition-zero/tz-ps-composer/issues/2117) | Built-in statistics show Optimal Energy Capacity in TWh and Installed Energy Capacity in MWh | Hard to do | Capacity expansion, three nodes |
| [#2118](https://github.com/transition-zero/tz-ps-composer/issues/2118) | With Columns → Outputs only, a committable generator's Status comes after every other output | Hard to do | Unit commitment |

## What worked well

**Building a network**

- **Add another name** adds several components of one type in one sheet.
- Component import adds 12 links or 9 generators with different values in one step, and carriers with their colours.
- **Save as new network…** copies components and series, so a case that differs in a few cells is a copy and three edits.

**Series**

- The time axis can be read straight from the series CSV.
- **Import a sheet** matches CSV columns to components by name, loads 6 series at once, and joins a file's two header rows.
- A series can be typed in, cell by cell, on the **Edit series** page.

**Costs, constraints and statistics**

- The cost calculator turns overnight cost, rate and lifetime into an annuity, as PyPSA's `annuity()` does.
- The constraint editor shows what each side matches ("1 component") as you type, and each constraint card shows its dual after the run.
- The custom statistic editor previews the value for the latest run as you type.

**Running**

- The run dialog's **Method** runs a power flow: **Fix optimal dispatch**, then **Power flow**, gives PyPSA's AC power flow to 1e-6, losses and voltages included.
- A solved version can be run again with other options, such as a MIP gap, without a copy of the network.
- The run dialog sets HiGHS's MIP gap, and the log shows it reached the solver ("tolerance: 50%").

**Matching PyPSA**

- With weightings set from the spacing, three solves on a growing network match PyPSA to 1e-15, duals included, with every value typed as upstream writes it.
- All nine unit commitment cases match PyPSA's objective to the digit, and every on/off series but one tie.
