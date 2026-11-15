# Walkthroughs

Each walkthrough builds one of PyPSA's examples in the Composer UI from an empty project,
runs it, and checks the answer against PyPSA.

| Walkthrough | Models | Matches PyPSA | Built with |
|---|---|---|---|
| [Quickstart 1](Walkthrough-PyPSA-Quickstart-1) | Two-zone market with a congested line and quadratic costs | Yes: objective 39,450, prices 19.00009 / 35.00011, rent 6,400.008 | [d1d8dfab9](https://github.com/transition-zero/tz-ps-composer/commit/d1d8dfab97a2b19ede286bf5b5d19b7e4e273155), 15 Nov 2026, on the `integration/fixes-2026-11-15` branch (`main` plus open fix PRs) |
| [Quickstart 2](Walkthrough-PyPSA-Quickstart-2) | Three-zone market with linear and AC power flow | Yes: objective 2,835; AC power flow losses 3.860704 MW, V Mag Pu 1 / 0.9902 / 0.985278 | [d1d8dfab9](https://github.com/transition-zero/tz-ps-composer/commit/d1d8dfab97a2b19ede286bf5b5d19b7e4e273155), 15 Nov 2026, on the `integration/fixes-2026-11-15` branch (`main` plus open fix PRs) |
| [Quickstart 3](Walkthrough-PyPSA-Quickstart-3) | Solar and battery sizing for a data centre over 8,760 hours | Yes: objective 41,292,841.86, solar 709.685014 MW, battery 342.58008 MW | [d1d8dfab9](https://github.com/transition-zero/tz-ps-composer/commit/d1d8dfab97a2b19ede286bf5b5d19b7e4e273155), 15 Nov 2026, on the `integration/fixes-2026-11-15` branch (`main` plus open fix PRs) |
| [Capacity expansion, single node](Walkthrough-PyPSA-Capacity-Expansion-Single-Node) | Wind, solar, battery and hydrogen for one node over 2,920 3-hour timesteps | Yes, with weightings of 3 set from the spacing: objective 10,132,586,933.38, every capacity, cost and the price 139.501934 to the digit | [d1d8dfab9](https://github.com/transition-zero/tz-ps-composer/commit/d1d8dfab97a2b19ede286bf5b5d19b7e4e273155), 15 Nov 2026, on the `integration/fixes-2026-11-15` branch (`main` plus open fix PRs) |
| [Capacity expansion, three nodes](Walkthrough-PyPSA-Capacity-Expansion-Three-Nodes) | Three Australian regions in three stages: renewables, storage, HVDC | Yes, with weightings of 3 set from the spacing: objectives 31,635,086,948.61 / 14,034,045,471.28 / 12,984,993,665.65, every capacity, store size, price and dual | [d1d8dfab9](https://github.com/transition-zero/tz-ps-composer/commit/d1d8dfab97a2b19ede286bf5b5d19b7e4e273155), 15 Nov 2026, on the `integration/fixes-2026-11-15` branch (`main` plus open fix PRs) |
| [Unit commitment](Walkthrough-PyPSA-Unit-Commitment) | Coal and gas on one bus under part load, up and down times, start-up and shut-down costs and ramp limits, in 9 cases | Yes, all 9: objectives 356,000 / 306,150 / 486,000 / 491,025 / 40 / 950,000 / 1,675,000 / 1,149,000 / 2,227,450, every status series. The rolling horizon is solved as one window | [d1d8dfab9](https://github.com/transition-zero/tz-ps-composer/commit/d1d8dfab97a2b19ede286bf5b5d19b7e4e273155), 15 Nov 2026, on the `integration/fixes-2026-11-15` branch (`main` plus open fix PRs) |

Every step was done in the UI. Nothing was imported as a `.nc` file and no API call was
used. For the capacity expansion pages, the upstream series files were cut to every third
row (and one had its two header rows merged) in a scratch script before upload; the pages
say why. For unit commitment, every series is typed into the UI.

## Findings

Each finding is a GitHub issue labelled `walkthrough`. Open issues come first, then those
hit in more walkthroughs.

| Issue | Finding | Kind | State | Hit in |
|---|---|---|---|---|
| [#2104](https://github.com/transition-zero/tz-ps-composer/issues/2104) | Built-in statistics cut off their headers and put Opex past the right edge at 1440 px | Hard to do | open | Capacity expansion, single node, Capacity expansion, three nodes, Quickstart 1, Quickstart 3, Unit commitment |
| [#2106](https://github.com/transition-zero/tz-ps-composer/issues/2106) | Saving a custom statistic adds a version titled "replace derived values" | Bug | open | Capacity expansion, single node, Capacity expansion, three nodes, Quickstart 3, Unit commitment |
| [#1801](https://github.com/transition-zero/tz-ps-composer/issues/1801) | No energy balance chart, and no sum of one attribute across components over time | Missing feature | open | Capacity expansion, single node, Capacity expansion, three nodes, Quickstart 3 |
| [#2105](https://github.com/transition-zero/tz-ps-composer/issues/2105) | On a run's page, the run id's Copy button wraps onto a line of its own | Bug | open | Capacity expansion, three nodes, Quickstart 2, Unit commitment |
| [#1526](https://github.com/transition-zero/tz-ps-composer/issues/1526) | Epic: Keep snapshot weightings, show them and solve with them | Missing feature | open | Capacity expansion, single node, Capacity expansion, three nodes |
| [#1795](https://github.com/transition-zero/tz-ps-composer/issues/1795) | A capital cost with several parts cannot be entered in the cost calculator | Missing feature | open | Capacity expansion, single node, Quickstart 3 |
| [#2108](https://github.com/transition-zero/tz-ps-composer/issues/2108) | On a type's page after a run, the breadcrumb cuts the network and type names to a few letters | Bug | open | Capacity expansion, three nodes, Unit commitment |
| [#2109](https://github.com/transition-zero/tz-ps-composer/issues/2109) | A series chart clips its last time-axis label at the right edge | Bug | open | Capacity expansion, three nodes, Unit commitment |
| [#1413](https://github.com/transition-zero/tz-ps-composer/issues/1413) | Support PyPSA's other optimisation methods (rolling horizon, SCLOPF, MGA, AC power-flow check, …) | Missing feature | open | Unit commitment |
| [#1659](https://github.com/transition-zero/tz-ps-composer/issues/1659) | Export a whole network to one file | Missing feature | open | Quickstart 3 |
| [#1714](https://github.com/transition-zero/tz-ps-composer/issues/1714) | No built-in congestion rent or line loading statistic | Missing feature | open | Quickstart 1 |
| [#1793](https://github.com/transition-zero/tz-ps-composer/issues/1793) | A power flow run's solver output shows only "Running pf()" | Missing feature | open | Quickstart 2 |
| [#1796](https://github.com/transition-zero/tz-ps-composer/issues/1796) | A constraint covers one pair of components, so one is needed per region | Missing feature | open | Capacity expansion, three nodes |
| [#1797](https://github.com/transition-zero/tz-ps-composer/issues/1797) | Rows with different values need one Add component sheet each | Hard to do | open | Capacity expansion, single node |
| [#1802](https://github.com/transition-zero/tz-ps-composer/issues/1802) | No rolling mean or resampling in series charts | Missing feature | open | Capacity expansion, three nodes |
| [#1803](https://github.com/transition-zero/tz-ps-composer/issues/1803) | No view of the optimisation model | Missing feature | open | Quickstart 2 |
| [#1804](https://github.com/transition-zero/tz-ps-composer/issues/1804) | Built-in opex mixes start-up and shut-down costs with fuel cost | Missing feature | open | Unit commitment |
| [#2107](https://github.com/transition-zero/tz-ps-composer/issues/2107) | The cost calculator ignores snapshot weightings: it scales to 2,920 / 8,760 on a network weighted 3 | Bug | open | Capacity expansion, single node |
| [#2116](https://github.com/transition-zero/tz-ps-composer/issues/2116) | A toast covers the text at the foot of a dialog, such as the series count in Import a sheet | Bug | open | Capacity expansion, three nodes |
| [#2117](https://github.com/transition-zero/tz-ps-composer/issues/2117) | Built-in statistics show Optimal Energy Capacity in TWh and Installed Energy Capacity in MWh | Hard to do | open | Capacity expansion, three nodes |
| [#2118](https://github.com/transition-zero/tz-ps-composer/issues/2118) | With Columns → Outputs only, a committable generator's Status comes after every other output | Hard to do | open | Unit commitment |
| [#1712](https://github.com/transition-zero/tz-ps-composer/issues/1712) | History shows a raw request id (request urn:uuid:…) under a version with no description | Bug | closed | Capacity expansion, single node, Capacity expansion, three nodes, Quickstart 1, Quickstart 2, Quickstart 3, Unit commitment |
| [#1095](https://github.com/transition-zero/tz-ps-composer/issues/1095) | Hold series edits locally with the component draft and save them together | Hard to do | closed | Capacity expansion, single node, Capacity expansion, three nodes, Quickstart 3, Unit commitment |
| [#1711](https://github.com/transition-zero/tz-ps-composer/issues/1711) | A long unit is cut off in the Add sheet: Marginal Cost Quadratic reads currency/MW… | Bug | closed | Capacity expansion, single node, Quickstart 1, Quickstart 3, Unit commitment |
| [#1713](https://github.com/transition-zero/tz-ps-composer/issues/1713) | Dispatch and flow (P, P0, P1) are off screen even with Columns → Outputs only | Hard to do | closed | Quickstart 1, Quickstart 2, Quickstart 3, Unit commitment |
| [#1773](https://github.com/transition-zero/tz-ps-composer/issues/1773) | After a run succeeds, the network page and header can still show it as Running or Run queued | Bug | closed | Capacity expansion, single node, Capacity expansion, three nodes, Unit commitment |
| [#1779](https://github.com/transition-zero/tz-ps-composer/issues/1779) | Escape inside an editor closes the whole sheet or panel, not just the editor | Bug | closed | Quickstart 3, Unit commitment |
| [#1780](https://github.com/transition-zero/tz-ps-composer/issues/1780) | Series charts label the time axis with US dates and a 12-hour clock | Bug | closed | Quickstart 3, Unit commitment |
| [#1782](https://github.com/transition-zero/tz-ps-composer/issues/1782) | Timestep labels read from a CSV show :00 seconds | Bug | closed | Capacity expansion, single node, Capacity expansion, three nodes |
| [#1789](https://github.com/transition-zero/tz-ps-composer/issues/1789) | There is no route to an empty type's grid, and so to its Import | Hard to do | closed | Capacity expansion, single node, Capacity expansion, three nodes |
| [#1539](https://github.com/transition-zero/tz-ps-composer/issues/1539) | Add a storage energy capacity measure in MWh | Missing feature | closed | Capacity expansion, single node |
| [#1774](https://github.com/transition-zero/tz-ps-composer/issues/1774) | Opening the network right after a long solve shows "Something went wrong" | Bug | closed | Capacity expansion, three nodes |
| [#1775](https://github.com/transition-zero/tz-ps-composer/issues/1775) | After a second run, a grid opened before it shows the first run's outputs under the new run's name | Bug | closed | Capacity expansion, single node |
| [#1776](https://github.com/transition-zero/tz-ps-composer/issues/1776) | After a custom statistic is saved, History shows Unknown version until the page is reloaded | Bug | closed | Capacity expansion, single node |
| [#1777](https://github.com/transition-zero/tz-ps-composer/issues/1777) | After a Fix optimal dispatch run, the network page and the Run dialog still name the version before it | Bug | closed | Quickstart 2 |
| [#1778](https://github.com/transition-zero/tz-ps-composer/issues/1778) | A run's page is titled with its raw 32-character id | Bug | closed | Quickstart 1 |
| [#1781](https://github.com/transition-zero/tz-ps-composer/issues/1781) | Series charts end at the last timestep, so its value shows only as a vertical line at the right edge | Bug | closed | Unit commitment |
| [#1783](https://github.com/transition-zero/tz-ps-composer/issues/1783) | Typing into a selected cell of the series panel drops the keys | Bug | closed | Unit commitment |
| [#1784](https://github.com/transition-zero/tz-ps-composer/issues/1784) | An edited series cell reads 3000 while the saved cells beside it read 4,000 | Bug | closed | Unit commitment |
| [#1785](https://github.com/transition-zero/tz-ps-composer/issues/1785) | A toast covers the buttons at the foot of a dialog or sheet | Bug | closed | Quickstart 3 |
| [#1786](https://github.com/transition-zero/tz-ps-composer/issues/1786) | On a type's page after a run, the breadcrumb wraps onto a second line | Bug | closed | Capacity expansion, three nodes |
| [#1787](https://github.com/transition-zero/tz-ps-composer/issues/1787) | The History card cuts its All runs button at the right edge | Bug | closed | Unit commitment |
| [#1788](https://github.com/transition-zero/tz-ps-composer/issues/1788) | With unsaved changes, the sidebar breaks the network's name mid-word | Bug | closed | Capacity expansion, single node |
| [#1791](https://github.com/transition-zero/tz-ps-composer/issues/1791) | Import a sheet counts a column pointed at a component by hand as not matched | Bug | closed | Capacity expansion, three nodes |
| [#1792](https://github.com/transition-zero/tz-ps-composer/issues/1792) | The network page's Latest run shows the objective only in scientific notation | Hard to do | closed | Unit commitment |
| [#1794](https://github.com/transition-zero/tz-ps-composer/issues/1794) | A series finer than the time axis is averaged, with no option to take the value at the timestep | Hard to do | closed | Capacity expansion, three nodes |
| [#1798](https://github.com/transition-zero/tz-ps-composer/issues/1798) | Committable, the unit commitment fields and the ramp limits are only under Show all fields | Hard to do | closed | Unit commitment |
| [#1799](https://github.com/transition-zero/tz-ps-composer/issues/1799) | Start Up and Shut Down read 1 when they carry no cost, with no note | Hard to do | closed | Unit commitment |
| [#1805](https://github.com/transition-zero/tz-ps-composer/issues/1805) | V Ang is shown in radians only | Missing feature | closed | Quickstart 2 |
| [#1806](https://github.com/transition-zero/tz-ps-composer/issues/1806) | No Initial Status field for a committable generator | Missing feature | closed | Unit commitment |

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
- All nine unit commitment cases match PyPSA to the digit, on/off series included.
