**In short**

- Each walkthrough builds one of PyPSA's examples in Conductor's UI, starting from an empty project, and solves it.
- Each lists the files it uses, ready to download, and ends with its key learnings.
- New to the terms? See the [Glossary](Glossary).

## The walkthroughs

| Walkthrough | Models | What you learn |
|---|---|---|
| [Quickstart 1](Walkthrough-PyPSA-Quickstart-1) | Two-zone market with a congested line and quadratic costs | Why prices differ between zones, and what congestion rent is |
| [Quickstart 2](Walkthrough-PyPSA-Quickstart-2) | Three-zone market with linear and AC power flow | How power splits over lines, and what losses and voltages an AC power flow adds |
| [Quickstart 3](Walkthrough-PyPSA-Quickstart-3) | Solar and battery sizing for a data centre over 8,760 hours | How a model sizes solar and storage against buying from the grid |
| [Quick start, three buses](Walkthrough-PyPSA-Quick-Start-Three-Buses) | Three buses in a ring with one generator and one load, solved as an AC power flow | How power splits round a ring, and what losses and voltages a power flow gives |
| [Capacity expansion, single node](Walkthrough-PyPSA-Capacity-Expansion-Single-Node) | Wind, solar, battery and hydrogen for one node over 2,920 3-hour timesteps | Why a renewable system needs both daily and seasonal storage, and how snapshot weightings shrink a model |
| [Capacity expansion, three nodes](Walkthrough-PyPSA-Capacity-Expansion-Three-Nodes) | Three Australian regions in three stages: renewables, storage, HVDC | What storage and transmission each save, and how to read a constraint's dual |
| [Unit commitment](Walkthrough-PyPSA-Unit-Commitment) | Coal and gas on one bus in 9 cases: part load, up and down times, start-up and shut-down costs, ramp limits, rolling horizon | How on/off limits on power plants raise the cost, and what a rolling horizon is |

## How they were built

- **Every step was done in the UI.** Nothing was imported as a `.nc` file, and no API call was used.
- **Capacity expansion:** a scratch script cut the upstream series files to every third row before upload, and merged the two header rows of one file. The pages say why.
- **Unit commitment:** every series was typed into the UI.
- **Costs:** with no cost calculator, a capital cost of several parts is summed by hand, or entered as PyPSA's `overnight_cost`, `discount_rate` and `lifetime`.
- **Custom statistics** are added on the **Statistics** tab with **Add custom statistic**, and saved with the network.
