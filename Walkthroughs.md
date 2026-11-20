**In short**

- Each walkthrough builds one of PyPSA's examples in Conductor's UI, starting from an empty project.
- It then runs the network and checks the answer against PyPSA's.
- All six match PyPSA.
- What got in the way is filed as an issue labelled `walkthrough`. See [Findings](#findings).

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

Each finding is a GitHub issue labelled `walkthrough`:

- [Open findings](https://github.com/transition-zero/tz-ps-composer/issues?q=is%3Aissue+label%3Awalkthrough+is%3Aopen)
- [Closed findings](https://github.com/transition-zero/tz-ps-composer/issues?q=is%3Aissue+label%3Awalkthrough+is%3Aclosed)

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
