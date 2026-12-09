# Glossary

The power system and PyPSA terms used in the [walkthroughs](Walkthroughs). A name in
`code` is the attribute's name in PyPSA and in Conductor's grids.

## The network and its parts

**Network**: A model of a power system including its components, the time axis it runs over and, after a
solve, its results. In Conductor, you can keep every version of a network. A network belongs to a project.

**Component**: One named item in a network, such as the generator `wind` or the bus `zone_1`. Each
belongs to a component type: Bus, Carrier, Generator, Load, Line, Link, Storage unit or
Store.

**Bus**: A node of the network where energy balances. In every snapshot, what flows in equals
what flows out. A bus can stand for a region, a substation or an energy carrier such as
hydrogen.

**Carrier**: The kind of energy or technology a component works with, such as wind, solar, gas or
hydrogen. 

**Generator**: Something that supplies power to a bus such as a power plant, a wind farm, or an import from the
grid. Load shedding is modelled as a generator too.

**Load**: A demand for power at a bus, given by `p_set` in MW.

**Line**: An AC transmission line between two buses. Its flow follows the laws of physics, set by
its reactance `x` and resistance `r`, and is capped by its rating `s_nom`.

**Link**: An element with a controllable power flow between two buses `bus0` to `bus1`, with an
`efficiency` and `marginal_cost`. It models an HVDC line, but also any conversion between carriers: an 
electrolyser (electricity to hydrogen), a heat pump (electricity to heat), a battery
charger.

**Storage unit**: A store of energy with a fixed ratio of energy to power, `max_hours`, such as a 4-hour
battery. It has an efficiency to store and an efficiency to dispatch.

**Store**: A store holds energy on a bus. Size how much energy it can hold in MWh, `e_nom`. It has no 
power rating of its own and is paired with links for charging and discharging. It inherits its energy 
carrier from the bus to which it is attached. 

## Time

**Time axis**: The ordered list of points in time a network is solved over, for example every hour of
one year.

**Snapshot**: One point on the time axis, such as `2030-01-01 00:00`. Every series holds one value per
snapshot.

**Snapshot weightings**: How many hours each snapshot stands for. A model that keeps every third hour of the
year weights each snapshot 3, so energy, costs and emissions still add up to a full
year. **Weight by spacing** sets them from the gaps between snapshots.

**Series**: An attribute that holds one value per snapshot, such as a demand profile or the hourly
availability of wind.

**Rolling horizon**: Solving a long time axis as a sequence of shorter, overlapping windows, each fixing
its decisions before the next is solved. It mimics an operator who can see only a few
days ahead, and it breaks a large problem into smaller ones. See
[Unit commitment](Walkthrough-PyPSA-Unit-Commitment).

**Perfect foresight**: Solving the whole time axis in one problem, so that every decision knows the whole
future, such as next month's wind. It gives the lowest possible cost.

**Scenario**: One set of assumptions about the future, such as a demand level, a cost of technology,
or a policy, under which a model is solved. Comparing scenarios shows how the answer
depends on them. In Conductor, a scenario is usually its own network, or a copy of
one with a few values changed. (PyPSA also uses the word for stochastic optimisation,
where one plan is solved against several possible futures at once.)

## Sizes, costs and prices

**Dispatch**: How much each generator produces, and each store charges or discharges, in each
snapshot: `p`.

**Nominal capacity (`p_nom`, `s_nom`, `e_nom`)**: Determine the size of a component. `p_nom` is the nominal power 
in MW for generators. `s_nom` is the limit of power in MVA that can pass through a branch. `e_nom` is the nominal energy 
capacity in MWh for a store. 

**Extendable (`p_nom_extendable`)**: When on, the solve chooses the component's size. The size it chooses is `p_nom_opt`
(`e_nom_opt` for a store).

**Availability (`p_max_pu`)**: The share of its capacity a generator can produce in each snapshot, from 0 to 1. For
wind and solar it is the weather.

**Marginal cost**: The cost of producing one more MWh, mostly fuel. A **quadratic** marginal cost makes
each extra MWh dearer than the last.

**Capital cost**: The cost of one MW (or MWh) of capacity for one year. It is the build cost spread over
the asset's lifetime with an annuity, plus fixed operation and maintenance.

**Overnight cost and annuity**: The overnight cost is the cost to build, as if it were paid at once. The annuity
turns it into an equal yearly payment over the lifetime at a discount rate. Conductor
takes `overnight_cost`, `discount_rate` and `lifetime` and works out the capital cost
itself.

**Capex and opex**: Capital expenditure, the yearly cost of the capacity built, and operating
expenditure; the cost of running it.

**Objective**: The total cost the solve minimises, calculated as capex plus opex over the time axis.

**Capacity expansion**: A solve that chooses what to build as well as how to run it, by making components
extendable.

**Load shedding**: Demand that is not met. It is modelled as a very expensive generator, priced at the
value of lost load, so the model stays solvable and sheds load only as a last resort.

**Curtailment**: Wind or solar output that is available but not used, because there is no demand or
storage for it at that moment.

## Results

**Marginal price**: The cost of serving one more unit of MWh at a bus in a snapshot, `marginal_price`. It is the
electricity price of that zone.

**Shadow price, dual**: How much the objective would fall if a constraint were loosened by one unit. A dual of
0 means the constraint does not bind; a large dual means it is costly.

**Congestion**: When the flow limit of a line or link is binding in the optimisation such that it's hitting its limit 
(s_nom × s_max_pu for lines, p_nom × p_max_pu for links). The optimiser can't send more cheap power through, so it 
runs more expensive generation elsewhere, and nodal prices diverge.

**Congestion rent**: The flow on a congested line times the price difference across it: what the line
earns by moving power from the cheap side to the dear side.

## Power flow

**Linear power flow**: An approximation of how AC power splits over the lines, from their reactances alone,
with no losses or voltages. It is what an optimisation uses.

**AC power flow**: The full, non-linear calculation for a fixed dispatch. It gives the losses, the
reactive power (`q`, in MVAr) and the voltage at each bus: its magnitude `v_mag_pu`,
per unit of the nominal voltage, and its angle `v_ang`, in radians.

**Slack generator**: The generator whose output is left free in a power flow, so that it covers the
losses, which are not known in advance.

## Unit commitment

**Unit commitment**: Deciding when each power plant is on or off, as well as how much it produces. Each
on/off decision is a yes or no, which makes the problem a mixed-integer linear program.

**Committable**: A generator that is turned on or off. Its `status` is 1 when on and 0 when off, and
`start_up` and `shut_down` mark the snapshots where it changes.

**Minimum part load (`p_min_pu`)**: The lowest share of its capacity a committable generator can run at while on.

**Minimum up and down times**: How many snapshots a generator must stay on once started (`min_up_time`), or off once
stopped (`min_down_time`).

**Start-up and shut-down costs**: The cost of each start and each stop. **Stand-by cost** is the cost of each snapshot
the generator is on, whatever it produces.

**Ramp limits**: How fast a generator can increase (`ramp_limit_up`) or decrease (`ramp_limit_down`) its output from one snapshot to the next, and at start-up and shut-down, as a share of its capacity, .

**MILP and MIP gap**: A mixed-integer linear program is an optimisation with yes-or-no decisions. It is much
harder to solve than a linear one. The MIP gap is how far from the best possible answer the solver may stop: 
0.5 accepts an answer within 50%.

## In Conductor

**Project**: A named group of networks.

**Version**: One saved state of a network. Saving a draft and every solve each write a new version.

**Draft**: The changes made in the app and not yet saved as a version.

**Solve and run**: A solve optimises one version of a network. A run is the record of one solve, with its
options and its results.

**Framework**: The energy modelling tool that defines the component types and solves the network.
Today that is PyPSA.

The words Conductor's own code uses are defined in the repository's
[`GLOSSARY.md`](https://github.com/transition-zero/tz-ps-conductor/blob/main/GLOSSARY.md).
