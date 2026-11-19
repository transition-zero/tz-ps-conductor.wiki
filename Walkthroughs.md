# Walkthroughs

Each walkthrough builds one of PyPSA's examples in the Composer UI from an empty project,
runs it, and checks the answer against PyPSA.

| Walkthrough | Models | Matches PyPSA | Built with |
|---|---|---|---|
| [Quickstart 1](Walkthrough-PyPSA-Quickstart-1) | Two-zone market with a congested line and quadratic costs | Yes: objective 39,450, prices 19.00009 / 35.00011, rent 6,400.008 | [d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f445d71d133b303a9f5f5d819d010e5a3d), 19 Nov 2026 |
| [Quickstart 2](Walkthrough-PyPSA-Quickstart-2) | Three-zone market with linear and AC power flow | Yes: objective 2,835; AC power flow losses 3.860704 MW, V Mag Pu 1 / 0.9902 / 0.985278 | [d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f445d71d133b303a9f5f5d819d010e5a3d), 19 Nov 2026 |
| [Quickstart 3](Walkthrough-PyPSA-Quickstart-3) | Solar and battery sizing for a data centre over 8,760 hours | Yes: objective 41,292,841.86, solar 709.685014 MW, battery 342.58008 MW. Solar energy is not unique and not compared | [d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f445d71d133b303a9f5f5d819d010e5a3d), 19 Nov 2026 |
| [Capacity expansion, single node](Walkthrough-PyPSA-Capacity-Expansion-Single-Node) | Wind, solar, battery and hydrogen for one node over 2,920 3-hour timesteps | Yes, with weightings of 3 set from the spacing: objective 10,132,586,933.38, every capacity, cost and the price 139.501934 to the digit | [d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f445d71d133b303a9f5f5d819d010e5a3d), 19 Nov 2026 |
| [Capacity expansion, three nodes](Walkthrough-PyPSA-Capacity-Expansion-Three-Nodes) | Three Australian regions in three stages: renewables, storage, HVDC | Yes, with weightings of 3 set from the spacing: objectives 31,635,086,948.61 / 14,034,045,471.28 / 12,984,993,665.65, every capacity, store size, price and dual | [d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f445d71d133b303a9f5f5d819d010e5a3d), 19 Nov 2026 |
| [Unit commitment](Walkthrough-PyPSA-Unit-Commitment) | Coal and gas on one bus under part load, up and down times, start-up and shut-down costs and ramp limits, in 9 cases | Yes, all 9: objectives 356,000 / 306,150 / 486,000 / 491,025 / 40 / 950,000 / 1,675,000 / 1,149,000 / 2,227,450, every status series but one tie. The rolling horizon is solved as one window | [d5aad1f44](https://github.com/transition-zero/tz-ps-composer/commit/d5aad1f445d71d133b303a9f5f5d819d010e5a3d), 19 Nov 2026 |

Every step was done in the UI. Nothing was imported as a `.nc` file and no API call was
used. For the capacity expansion pages, the upstream series files were cut to every third
row (and one had its two header rows merged) in a scratch script before upload; the pages
say why. For unit commitment, every series is typed into the UI.

## Findings

Each finding is a GitHub issue labelled `walkthrough`. Open issues come first, then those
hit in more walkthroughs.

| Issue | Finding | Kind | State | Hit in |
|---|---|---|---|---|
| [#2370](https://github.com/transition-zero/tz-ps-composer/issues/2370) | Built-in statistics cut off their values (709.68…), and still scroll sideways with storage, at 1440 px | Hard to do | open | Capacity expansion, single node; Capacity expansion, three nodes; Quickstart 1; Quickstart 3 |
| [#1801](https://github.com/transition-zero/tz-ps-composer/issues/1801) | No energy balance chart, and no sum of one attribute across components over time | Missing feature | open | Capacity expansion, single node; Capacity expansion, three nodes; Quickstart 3 |
| [#1526](https://github.com/transition-zero/tz-ps-composer/issues/1526) | Epic: Keep snapshot weightings, show them and solve with them | Missing feature | open | Capacity expansion, single node; Capacity expansion, three nodes |
| [#2369](https://github.com/transition-zero/tz-ps-composer/issues/2369) | A run can give another optimum than PyPSA where the answer is not unique, with nothing to say so | Hard to do | open | Quickstart 3, Unit commitment |
| [#1413](https://github.com/transition-zero/tz-ps-composer/issues/1413) | Support PyPSA's other optimisation methods (rolling horizon, SCLOPF, MGA, AC power-flow check, …) | Missing feature | open | Unit commitment |
| [#1796](https://github.com/transition-zero/tz-ps-composer/issues/1796) | A constraint covers one pair of components, so one is needed per region | Missing feature | open | Capacity expansion, three nodes |
| [#1797](https://github.com/transition-zero/tz-ps-composer/issues/1797) | Rows with different values need one Add component sheet each | Hard to do | open | Capacity expansion, single node |
| [#1802](https://github.com/transition-zero/tz-ps-composer/issues/1802) | No rolling mean or resampling in series charts | Missing feature | open | Capacity expansion, three nodes |
| [#1803](https://github.com/transition-zero/tz-ps-composer/issues/1803) | No view of the optimisation model | Missing feature | open | Quickstart 2 |
| [#2104](https://github.com/transition-zero/tz-ps-composer/issues/2104) | Built-in statistics cut off their headers and put Opex past the right edge at 1440 px | Hard to do | closed | Capacity expansion, single node; Capacity expansion, three nodes; Quickstart 1; Quickstart 3; Unit commitment |
| [#2106](https://github.com/transition-zero/tz-ps-composer/issues/2106) | Saving a custom statistic adds a version titled "replace derived values" | Bug | closed | Capacity expansion, single node; Capacity expansion, three nodes; Quickstart 3; Unit commitment |
| [#2105](https://github.com/transition-zero/tz-ps-composer/issues/2105) | On a run's page, the run id's Copy button wraps onto a line of its own | Bug | closed | Capacity expansion, three nodes; Quickstart 2; Unit commitment |
| [#1795](https://github.com/transition-zero/tz-ps-composer/issues/1795) | A capital cost with several parts cannot be entered in the cost calculator | Missing feature | closed | Capacity expansion, single node; Quickstart 3 |
| [#2108](https://github.com/transition-zero/tz-ps-composer/issues/2108) | On a type's page after a run, the breadcrumb cuts the network and type names to a few letters | Bug | closed | Capacity expansion, three nodes; Unit commitment |
| [#2109](https://github.com/transition-zero/tz-ps-composer/issues/2109) | A series chart clips its last time-axis label at the right edge | Bug | closed | Capacity expansion, three nodes; Unit commitment |
| [#1659](https://github.com/transition-zero/tz-ps-composer/issues/1659) | Export a whole network to one file | Missing feature | closed | Quickstart 3 |
| [#1714](https://github.com/transition-zero/tz-ps-composer/issues/1714) | No built-in congestion rent or line loading statistic | Missing feature | closed | Quickstart 1 |
| [#1793](https://github.com/transition-zero/tz-ps-composer/issues/1793) | A power flow run's solver output shows only "Running pf()" | Missing feature | closed | Quickstart 2 |
| [#1804](https://github.com/transition-zero/tz-ps-composer/issues/1804) | Built-in opex mixes start-up and shut-down costs with fuel cost | Missing feature | closed | Unit commitment |
| [#2107](https://github.com/transition-zero/tz-ps-composer/issues/2107) | The cost calculator ignores snapshot weightings: it scales to 2,920 / 8,760 on a network weighted 3 | Bug | closed | Capacity expansion, single node |
| [#2116](https://github.com/transition-zero/tz-ps-composer/issues/2116) | A toast covers the text at the foot of a dialog, such as the series count in Import a sheet | Bug | closed | Capacity expansion, three nodes |
| [#2117](https://github.com/transition-zero/tz-ps-composer/issues/2117) | Built-in statistics show Optimal Energy Capacity in TWh and Installed Energy Capacity in MWh | Hard to do | closed | Capacity expansion, three nodes |
| [#2118](https://github.com/transition-zero/tz-ps-composer/issues/2118) | With Columns → Outputs only, a committable generator's Status comes after every other output | Hard to do | closed | Unit commitment |

## What worked well

- The custom statistic editor previews the value for the latest run as you type.
- **Add another name** adds several components of one type in one sheet.
- The time axis can be read straight from the series CSV.
- The cost calculator turns overnight cost, rate and lifetime into an annuity, as
  PyPSA's `annuity()` does.
- Component import adds 12 links or 9 generators with different values in one step, and
  carriers with their colours.
- **Import a sheet** matches CSV columns to components by name and loads 6 series at once,
  and joins a file's two header rows.
- The constraint editor shows what each side matches ("1 component") as you type, and
  each constraint card shows its dual after the run.
- With weightings set from the spacing, three solves on a growing network match PyPSA to
  1e-15, duals included, with every value typed as upstream writes it.
- **Save as new network…** copies components and series, so a case that differs in a few
  cells is a copy and three edits.
- A series can be typed in, cell by cell, on the **Edit series** page.
- The run dialog's **Method** runs a power flow: **Fix optimal dispatch**, then **Power
  flow**, gives PyPSA's AC power flow, losses and voltages included, to 1e-6.
- A solved version can be run again with other options, such as a MIP gap, without a copy
  of the network. The run dialog sets HiGHS's MIP gap, and the log shows it reached the
  solver ("tolerance: 50%").
- All nine unit commitment cases match PyPSA's objective to the digit, and every on/off
  series but one tie.
