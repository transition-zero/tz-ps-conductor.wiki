# The expression language

**In short.** Conductor has one small formula language, used in two places. A **custom
constraint** is a linear rule the solver must keep, such as "wind supplies at least 30% of the
load". A **custom statistic** is a formula over a solved run's results, such as a capacity
factor. Both name components and attributes the same way, so what you learn for one works in
the other. 

## Examples

Every example is written for a PyPSA network. The quoted names, such as `"Kendal"` and
`"north"`, stand for the names of your own components and carriers.

### Constraints on named components

| Constraint | Expression |
| --- | --- |
| A cap on one generator's capacity | `Generator["Kendal"].p_nom <= 4000` |
| A line built to at least a given size | `Line["north-south"].s_nom >= 500` |
| A charger and a discharger sized together | `Link["charger"].p_nom == 0.95 * Link["discharger"].p_nom` |
| A battery that holds four hours of its output | `Store["battery"].e_nom == 4 * Link["discharger"].p_nom` |
| A minimum output for one generator, at each timestep | `Generator["gas-1"].p >= 0.4 * Generator["gas-1"].p_nom` |
| An energy budget for one generator over the horizon | `sum(Generator["Kendal"].p) <= 20000000` |
| An energy budget for one generator in each day | `sum(Generator["gas-1"].p, over=day) <= 1600` |
| A minimum average output for one generator in each month | `mean(Generator["gas-1"].p, over=month) >= 300` |
| An energy budget for one generator in every run of 24 timesteps | `sum(Generator["gas-1"].p, over=rolling(24)) <= 1600` |

### Constraints across the system

| Constraint | Expression |
| --- | --- |
| Wind and solar supply at least 25% of the load | `sum(Generator[carrier in ("wind", "solar")].p) >= 0.25 * sum(Load.p_set)` |
| Wind and solar supply at most 70% of the load at each timestep | `sum(Generator[carrier in ("wind", "solar")].p, over=components) <= 0.7 * sum(Load.p_set, over=components)` |
| A cap on gas energy | `sum(Generator[carrier="gas"].p) <= 1800` |
| A cap on gas energy in each day | `sum(sum(Generator[carrier="gas"].p, over=day), over=components) <= 5000` |
| Gas supplies at most half of the load in each day | `sum(sum(Generator[carrier="gas"].p, over=day), over=components) <= 0.5 * sum(sum(Load.p_set, over=day), over=components)` |
| Coal generates no more than gas | `sum(Generator[carrier="coal"].p) <= sum(Generator[carrier="gas"].p)` |
| A cap on emissions | `sum(Generator.p / Generator.efficiency * Generator.carrier.co2_emissions) <= 1000000` |
| A cap on solar capacity in one region | `sum(Generator[carrier="solar", bus="south"].p_nom) <= 5000` |
| Firm capacity 15% above the peak load | `sum(Generator[carrier not in ("wind", "solar")].p_nom) >= 1.15 * max(sum(Load.p_set, over=components))` |
| Storage power of at least 10% of the wind and solar capacity | `sum(StorageUnit.p_nom) >= 0.1 * sum(Generator[carrier in ("wind", "solar")].p_nom)` |
| Half of one region's load met by its own generators, at each timestep | `sum(Generator[bus="north"].p, over=components) >= 0.5 * sum(Load[bus="north"].p_set, over=components)` |
| A minimum output for every gas generator, at each timestep | `Generator[carrier="gas"].p >= 0.3 * Generator[carrier="gas"].p_nom` |

### Statistics for named components

| Statistic | Expression |
| --- | --- |
| The energy one generator supplied | `sum(supply(Generator["Kendal"]))` |
| One generator's capacity factor | `capacity_factor(Generator["Kendal"])` |
| The capacity the solve added to one generator | `optimal_capacity(Generator["wind-n"]) - installed_capacity(Generator["wind-n"])` |
| The peak loading of one line, as a share of its capacity | `max(abs(Line["north-south"].p0)) / Line["north-south"].s_nom_opt` |
| The hours one bus's price was above 100 | `count(Bus["south"].marginal_price > 100)` |
| The average price difference between two buses | `mean(Bus["north"].marginal_price) - mean(Bus["south"].marginal_price)` |
| The energy a battery gave back as a share of what it took | `sum(supply(Store["battery"])) / sum(withdrawal(Store["battery"]))` |

### Statistics across the system

| Statistic | Expression |
| --- | --- |
| Total system cost | `sum(capex()) + sum(opex())` |
| The average cost of each MWh of load | `(sum(capex()) + sum(opex())) / sum(withdrawal(Load))` |
| The wind and solar share of generation | `sum(supply(Generator[carrier in ("wind", "solar")])) / sum(supply(Generator))` |
| The wind and solar share of the load at each timestep | `sum(supply(Generator[carrier in ("wind", "solar")]), over=components) / sum(withdrawal(Load), over=components)` |
| The share of the horizon with wind and solar above 25% of the load | `mean(sum(supply(Generator[carrier in ("wind", "solar")]), over=components) > 0.25 * sum(withdrawal(Load), over=components))` |
| The share of wind and solar energy curtailed | `sum(curtailment(Generator[carrier in ("wind", "solar")])) / (sum(curtailment(Generator[carrier in ("wind", "solar")])) + sum(supply(Generator[carrier in ("wind", "solar")])))` |
| Total emissions | `sum(supply(Generator) / Generator.efficiency * Generator.carrier.co2_emissions)` |
| Emissions for each MWh generated | `sum(supply(Generator) / Generator.efficiency * Generator.carrier.co2_emissions) / sum(supply(Generator))` |
| The peak load | `max(sum(withdrawal(Load), over=components))` |
| Energy by generator | `sum(supply(Generator), over=time)` |
| The capacity the solve added, by generator | `optimal_capacity(Generator) - installed_capacity(Generator)` |
| Each generator's profit | `sum(revenue(Generator), over=time) - sum(opex(Generator), over=time) - capex(Generator)` |
| The peak loading of each line, as a share of its capacity | `max(abs(Line.p0), over=time) / Line.s_nom_opt` |
| The price range at each bus | `max(Bus.marginal_price, over=time) - min(Bus.marginal_price, over=time)` |
| The hours with a price above 100, by bus | `count(Bus.marginal_price > 100, over=time)` |
| System operating cost at each timestep | `sum(opex(), over=components)` |
| Total congestion rent | `sum(congestion_rent(Line))` |
| Market value of wind | `market_value(Generator[carrier like "wind*"])` |
| Objective for each weighted timestep | `objective() / total_timestep_weight()` |

## Where you write one

| | Custom constraint | Custom statistic |
| --- | --- | --- |
| Where | **Custom constraints** on the network's Components tab | **Custom statistics** on the network's Statistics tab |
| What it is | Two sides joined by `==`, `<=` or `>=` | One formula, with no comparison at the top |
| When it is used | At each solve, as extra rows of the optimisation | On request, against the results of the run you choose |
| What it gives back | A dual, and whether it was binding | A number, or a table by component, by timestep or both |
| Editing it | Makes a new version and clears results | Makes a new version and keeps results, so the change shows on past runs |
| Saved with | A name and an optional description | A name, an optional unit label and an optional description |

A workflow can also add, change and remove a network's constraints, with the **Add
constraint**, **Update constraint** and **Remove constraint** steps.

Both are saved on the network, so they are versioned, compared and restored with it. A constraint
that does not check is refused when it is saved. A filter that matches no component is a warning,
not an error, because a later component may match it.

## Naming values

A value is a component type, an optional selection in square brackets, and an attribute.

| You write | It means |
| --- | --- |
| `Generator.p` | `p` of every generator, at every timestep |
| `Generator[carrier="wind"].p_nom` | `p_nom` of the generators whose carrier is wind |
| `Link["charger"].p_nom` | `p_nom` of the one link named charger |
| `Link["a", "b"].p_nom` | `p_nom` of the links named a and b |
| `Generator.bus.marginal_price` | For each generator, the price at its bus |
| `Generator[bus.carrier="AC"].p` | `p` of the generators whose bus has the carrier AC |

The names are the framework's own. On a PyPSA network they are PyPSA's types and attributes.
On a Calliope network they are `Node`, `Tech` and `TechNode`, filtered by `techs`, `nodes`
and `carriers`, as in `TechNode[techs="ccgt", carriers="electricity"].flow_out`.

A step through a reference, such as `.bus.`, goes one step only. `Generator.bus.carrier` is
allowed; a chain of two steps is not.

### Filters

Several filters separated by commas must all hold. A filter reads input values only.

| Filter | Holds when |
| --- | --- |
| `carrier="wind"` | The value is exactly `wind` |
| `carrier!="wind"` | The value is anything else |
| `carrier in ("wind", "solar")` | The value is one of the list |
| `carrier not in ("wind", "solar")` | The value is none of the list |
| `carrier like "wind*"` | The value matches the pattern. `*` is any text, `?` is one character, and case is ignored |
| `p_nom > 100` | A numeric input compares so. `<`, `<=`, `>` and `>=` take a number |

A text value takes either kind of quote. Inside one, `\"`, `\'` and `\\` are the only escapes.
A quoted name on its own, `Link["charger"]`, is short for `Link[name="charger"]`, and is not
mixed with other filters.

On a PyPSA type with two ends, such as a line or a link, `bus` reads `bus0`, and `bus0` and
`bus1` are filter keys too.

### The three kinds of attribute

Each attribute is an input, a variable or a result, and the kind decides where it may stand.

| Kind | Examples (PyPSA) | In a constraint | In a statistic |
| --- | --- | --- | --- |
| Input | `p_max_pu`, `marginal_cost`, `efficiency`, `p_set` | A known number | Its input value |
| Variable | `p`, `p0`, `e`, `p_nom`, `s_nom`, `e_nom` | What the solver decides | Its solved value |
| Result | `marginal_price`, `p_nom_opt`, every measure | Refused | Its solved value |

A constraint that names `Generator.p_nom_opt` is refused with "write `p_nom`", because in a
constraint the capacity is the variable `p_nom`.

## Shapes: components and time

Every value is a grid of **component × timestep**. `Generator.p` has both dimensions;
`Generator.p_nom` has components only. Three things change a shape.

- **`sum` and `mean` collapse.** With nothing more they collapse both dimensions to one
  number. `over=components` collapses the components and keeps time; `over=time` collapses
  time and keeps the components.
- **A window collapses time into periods.** In a constraint, `over=day`, `over=month` and
  `over=rolling(N)` give one value for each window and keep the components. See
  [Windows of timesteps](#windows-of-timesteps-constraints-only).
- **One written name drops the component dimension.** `Link["charger"].p_nom` is one number.
  A filter that happens to match one component keeps the dimension, so a shape never depends
  on the data.
- **Two sides align by component name and timestep.** A dimension only one side has is
  repeated across the other. Where the two sides select different components, the ones they
  share are used, and sides that share none are refused.

So a constraint is one row for each cell its two sides line up on:

| Constraint | Rows |
| --- | --- |
| `sum(Generator[carrier="solar"].p_nom) <= 5000` | One |
| `Link["charger"].p_nom == 0.95 * Link["discharger"].p_nom` | One |
| `sum(Generator[carrier="wind"].p, over=components) >= 0.3 * sum(Load.p_set, over=components)` | One for each timestep |
| `Generator.p <= 0.9 * Generator.p_max_pu * Generator.p_nom` | One for each generator at each timestep |
| `sum(Generator["gas-1"].p, over=day) <= 1600` | One for each day |
| `sum(Generator.p, over=day) <= 1600` | One for each generator in each day |
| `sum(Generator["gas-1"].p, over=rolling(24)) <= 1600` | One for each run of 24 timesteps |

A constraint with many rows reports a dual and a binding flag for each row, summarised on the
run page (for example, binding in 37 of 8,760 timesteps).

### Time is weighted

When `sum`, `mean` or `count` collapses time, each timestep counts for its weighting, the
hours it stands for. So `sum(Generator.p)` over time is an energy in MWh, not a sum of MW
readings, `mean` is a weighted average, and `count` gives weighted timesteps.

A window weights each timestep the same way. So `sum(Generator["gas-1"].p, over=day) <= 1600`
limits each day to 1,600 MWh, on hourly timesteps and on 3-hourly timesteps with a weighting
of 3.

A measure over time, such as `supply`, is already an energy and is not weighted again. The
check keeps the two apart: adding or comparing an energy and a power is refused
(`supply(Generator) - Generator.p`), and so is a value that would count the hours twice
(`supply(Generator) * supply(Generator)`).

### Windows of timesteps (constraints only)

In a custom constraint on a PyPSA network, a function can work over a window of timesteps.
The constraint then has one row for each window.

| Value of `over=` | The constraint has a row for |
| --- | --- |
| `day` | Each calendar day |
| `month` | Each calendar month |
| `rolling(N)` | Each run of N timesteps in a row |

`sum`, `mean`, `count`, `min` and `max` take a window. `min`, `max` and `count` work over
inputs only, as they do with `over=time`. `week` and `year` are not windows.

A windowed side can stand against a number, a value with no time, or a side with the same
window:

```
sum(Generator["gas-1"].p, over=day) <= 1600
mean(Generator["gas-1"].p, over=month) >= 300
sum(Generator["gas-1"].p, over=day) <= 0.5 * sum(Load["demand"].p_set, over=day)
```

**Days and months**

- Each timestep label must be a date, or a date and a time, and the labels must be in order
  of time. The check refuses any other label: "`over=day` needs a date for each timestep,
  and `t0` is not one."
- A month belongs to one year, so January 2030 and January 2031 are two periods.
- The results hold a period's value, slack, dual and binding at the period's first timestep.
- Where the timesteps start or end part-way through a day or month, that period's limit
  covers only part of it. The check gives a warning, and the solve continues.
- On a sampled network, where a timestep's weighting stands for many days, a `sum` over a
  day multiplies by that weighting. The check gives a warning that says how many days of
  dispatch each limit covers.

**Rolling windows**

- The size is a count of timesteps, not a duration. On 3-hourly timesteps, `rolling(8)`
  covers 24 hours. The labels do not have to be dates.
- The row at a timestep holds the window that starts there. The last N-1 timesteps start no
  whole window, so they have no row.
- A rolling constraint has no total, because a timestep counts in up to N windows.
- The size must be at most the count of timesteps. Conductor refuses a larger size. It also
  refuses a slice or a new time axis that leaves fewer timesteps than the size.

**What a window cannot do**

| Form | Why Conductor refuses it |
| --- | --- |
| A windowed side against a side for each timestep, such as `sum(Generator["gas-1"].p, over=day) <= Generator["gas-1"].p` | The two sides have different rows. Reduce the other side with the same window, or over all of time. |
| Two different windows, such as `over=day` against `over=rolling(24)` | Both sides must use the same window. |
| A second reduction over time, such as `sum(sum(Generator.p, over=day))` | The outer sum would weight each window again. A reduction over components is allowed. |
| A window on a value with no time, such as `Generator.p_nom` | A window needs a value over time. |
| A window in a custom statistic | A window works only in a constraint. |
| A window on a Calliope network | The check accepts it, and the run fails as invalid, because Calliope cannot build a window yet. |

The full rules, with each message and each warning, are in
[`backend/README.md`](https://github.com/transition-zero/tz-ps-conductor/blob/main/backend/README.md#windows-of-timesteps-in-a-custom-constraint).

## Functions

| Function | Gives | In a constraint |
| --- | --- | --- |
| `sum(value, over=…)` | The total | Yes, and over a window |
| `mean(value, over=…)` | The average. Also takes a condition: the share of cells it holds for | Yes, over values, and over a window |
| `min(value, over=…)`, `max(value, over=…)` | The smallest or largest | Over inputs only, and over a window |
| `abs(value)` | Each value without its sign | Over inputs only |
| `count(value, over=…)` | How many values, or how many cells a condition holds for | Over inputs only, and over a window. Not with a condition |
| `where(condition, value, otherwise)` | The value where the condition holds, else `otherwise` | No |
| `total_timestep_weight()` | The sum of the timestep weightings. `hours()` is its old name and still works | No |
| `objective()` | The objective value of the solve | No |

### What a constraint may hold

A constraint must be linear, so:

- A variable may be multiplied or divided only by an input or a number. Two variables
  multiplied are refused. A division by an input that is zero fails the run, naming the
  constraint.
- `>` and `<` are refused: an optimiser cannot hold a strict inequality, so write `>=` or
  `<=`. A single `=` is refused; write `==`.
- A result, a measure and a condition are refused.

### Conditions (statistics only)

A comparison is a condition, and it stands only inside `count`, `mean` or `where`. Conditions
join with `and`, `or` and `not`, and compare with `==`, `!=`, `<`, `<=`, `>` and `>=`.

```
count(Bus.marginal_price > 100, over=time)
mean(where(Bus.marginal_price < 0, Bus.marginal_price), over=time)
sum(where(Generator.p > 0, Generator.p_nom))
```

A `where` with no `otherwise` leaves the other cells out: `sum` adds only the cells kept,
`mean` averages over them, and a `mean` of none is a gap, not zero. Write
`where(condition, value, 0)` to fill them. A division by zero is an error, except in a cell
that `where` leaves out.

## Measures (statistics only)

A measure is a result the solve works out and stores for each component, with the framework's
own calculation. It is written as a function over a selection: `supply(Generator[carrier="wind"])`,
or `capex()` for every component. A measure takes no `over=`; wrap it in `sum` or `mean`.

| Measure | Gives | Unit (PyPSA) | Over time | Calliope |
| --- | --- | --- | --- | --- |
| `optimal_capacity` | The capacity the solve chose | MW | No | Yes |
| `installed_capacity` | The capacity before the solve | MW | No | No |
| `optimal_energy_capacity` | The energy capacity chosen, for stores and storage units | MWh | No | No |
| `installed_energy_capacity` | The energy capacity before the solve, for stores and storage units | MWh | No | No |
| `supply` | The energy put into the system | MWh | Yes | Yes |
| `withdrawal` | The energy taken out of the system | MWh | Yes | Yes |
| `capex` | The capital cost of the capacity | currency | No | Yes |
| `opex` | The operating cost | currency | Yes | Yes |
| `start_up_opex`, `shut_down_opex` | The start-up or shut-down cost, which `opex` includes | currency | Yes | No |
| `revenue` | What the component earned at the market price | currency | Yes | No |
| `congestion_rent` | What a line earned from the price difference between its buses | currency | Yes | No |
| `load_weighted_price` | A bus's price over the horizon, weighted by what it withdraws | currency/MWh | No | No |

Three more are built in and worked out from the measures on request:

| Built-in | Gives | Unit (PyPSA) | Calliope |
| --- | --- | --- | --- |
| `capacity_factor` | Supply over the horizon as a share of what the optimal capacity could supply | p.u. | Yes |
| `curtailment` | The energy a component could have supplied but did not, at each timestep | MWh | No |
| `market_value` | The average price the supply earned: revenue over supply | currency/MWh | No |

Calliope reports no prices, so the priced measures are refused on a Calliope network, and its
units are the words `power`, `energy` and `cost`, because a Calliope model fixes none. Values
are never converted; the app scales a column for display, and the unit label of a custom
statistic is free text.

A statistic cannot name another statistic.

## The editor

The expression field checks as you type, in the browser, and the server checks again on save.

- **Completion.** Ctrl+Space or Alt+Space opens the list of types, attributes (with units),
  filter keys, values and functions that fit at the cursor. Enter or Tab takes one, and Escape
  closes the list. After `over=` in a constraint, the list offers `components`, `time`, `day`,
  `month` and `rolling`. In a custom statistic it offers `components` and `time` only.
- **Colour.** Types, functions, attributes, values and keywords each have a colour.
- **Problems.** Each error or warning is underlined over its whole range, and the message of
  the one at the cursor shows under the field.
- **At the cursor.** Under the field the app reads the reference at the cursor in words, shows
  the signature of the function you are inside, and previews the first few values or matched
  components. With the cursor inside the brackets of `rolling(24)` in a constraint, it shows
  the size of the window: "24 timesteps (24 hours)." It gives the hours where the network's
  timestep labels are dates that are evenly apart. It also says that a window starts at each
  timestep, and that a window the last timestep cuts short has no row.
- **Windows.** The browser checks a window as you type, with the same messages as the server.
  It underlines:
  - a size on a name that takes none, such as `day(3)`;
  - a size that is not a whole number;
  - two sides with different windows, or a windowed side against a side for each timestep;
  - a window on a value with no time;
  - a window in a custom statistic.

## Limits today

- **PostgreSQL warehouse.** It does not yet store measures or the duals of a many-row
  constraint, so the app reports them as unavailable there. A solve still succeeds.
- **No conditions in constraints,** and no new variables or quadratic terms.
- **A window covers every timestep.** A constraint cannot cover only chosen timesteps, such
  as the winter months.
- **No windows on a Calliope network,** and no `week` or `year` window.
- **No reference chains** and no statistic that names another.
- **Units are labels.** Nothing checks or converts them beyond the energy and power check above.

## For contributors

The grammar is `contracts/grammar/Expression.g4`, with the function table, the messages and
the shared cases beside it. [The HTTP API and the contracts](Architecture-HTTP-API-and-Contracts#the-expression-grammar)
explains how the Python and TypeScript parsers are generated from it and kept in step. The
designs are in `docs/specs/`: `2026-10-16-custom-constraints-design.md`,
`2026-10-27-expressions-and-results-design.md`, `2026-11-07-expression-editor-design.md` and
`2026-12-11-timestep-windows-in-constraints-design.md`.
