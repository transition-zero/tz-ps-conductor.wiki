# Quickstart 3: sizing solar and a battery for a data centre

[All walkthroughs](Walkthroughs)

> **💡 Key learnings**
>
> **About the model**
>
> - **Solar is built far beyond the demand.** A 100 MW load gets 710 MW of solar, because
>   solar produces only part of the day and less in winter. The surplus at noon is either
>   stored or curtailed.
> - **Storage turns daytime solar into night-time supply.** The 4-hour battery, 343 MW,
>   charges at midday and discharges at night, so the grid supplies only about 2% of the
>   energy, mostly in winter.
> - **Building beats buying.** Grid power costs 120 per MWh; with solar and the battery the
>   average cost falls to about 47.
> - **Investment and running costs are compared over the same year.** An overnight cost
>   is spread over the lifetime at the discount rate, an annuity, so one year of capacity
>   can be weighed against one year of grid purchases.
>
> **Using Conductor**
>
> - **A time axis can come straight from a CSV.** **Upload CSV** reads its timestamp
>   column, here 8,760 hours.
> - **A series can be loaded while a component is added.** **Load CSV** beside a field
>   fills it from one column of a file.
> - **A capital cost can be given as overnight_cost, discount_rate and lifetime** in the
>   form's **Costs** section, in place of an annualised capital_cost.
> - **The Solve page rounds the objective;** the **Solver log** below it has the full
>   value.
> - **Add custom statistic writes your own result as a formula.** It shows the value with
>   its unit as you type, and **Save** keeps it with the network.

## What it models

PyPSA's [Quickstart 3 - Investments & Storage](https://github.com/PyPSA/PyPSA/blob/v1.2.4/docs/examples/example-3.ipynb).
A data centre in Seville has a constant 100 MW demand. Grid power costs 120 EUR/MWh. The
operator can build solar PV and a 4-hour battery. The question is the least-cost size of
each over a year of hourly timesteps.

| Part | Overnight cost | Lifetime | Discount rate |
|---|---|---|---|
| Solar PV | 400 EUR/kW | 25 years | 5% |
| Battery storage | 150 EUR/kWh | 25 years | 5% |
| Battery inverter | 170 EUR/kW | 25 years, as in PyPSA's code | 5% |

The round-trip efficiency is 90%, so each direction is √0.9 = 0.9486832980505138.

The costs are entered as PyPSA's own overnight_cost, discount_rate and lifetime, and PyPSA
annualises them when it solves. The battery's overnight_cost is its two parts summed per
MW of power: 170,000 for the inverter plus 4 × 150,000 for the storage, 770,000 in all.

Upstream downloads its solar series from model.energy. This walkthrough uses a fixed copy
of it, 8,760 hours of 2011, as the Python version
`docs/examples/pypsa/example-3/build_the_data_centre_network.ipynb` does.

**Files to download**

- [`example_3_solar.csv`](https://raw.githubusercontent.com/wiki/transition-zero/tz-ps-conductor/walkthroughs/pypsa-quickstart-3/inputs/example_3_solar.csv): the
  time axis and the hourly solar availability, for steps 2 and 5.

## Steps

### 1. Create the project

On **Home**, click **New project**. Name: `Quickstart 3`. Click **Create project**.

![Home](images/walkthroughs/pypsa-quickstart-3/01-home.png)
![New project](images/walkthroughs/pypsa-quickstart-3/02-new-project.png)

### 2. Create the network with the time axis from the CSV

Click **New network**. Name: `Seville data centre`. Under **Time axis**, click **Upload CSV**, choose `example_3_solar.csv` and keep the `snapshot` column: it reads 8,760 steps. Click **Create network**.

The dialog's Framework is PyPSA. **Create network** is below
the bottom of the screen once the CSV is read; scroll the dialog to reach it.

![Time axis from the CSV](images/walkthroughs/pypsa-quickstart-3/03-time-axis-from-csv.png)
![The network](images/walkthroughs/pypsa-quickstart-3/04-network.png)

### 3. Add the carriers

Open **Components → Carriers**, then **More ways to add carriers → Add in a panel…**. Names `grid`, `solar` and `battery`, using **Add another name**. Click **Add 3 carriers to draft**.

![Add in a panel](images/walkthroughs/pypsa-quickstart-3/05-add-in-a-panel.png)
![Three carriers](images/walkthroughs/pypsa-quickstart-3/06-add-carriers.png)

### 4. Add the bus, the load and the grid supply

In the same way, add a Bus `seville`; a Load `demand` on `seville` with p_set 100 MW; and a Generator `grid` on `seville`, carrier `grid`, with p_nom 100 MW and marginal_cost 120.

Bus:

| name |
|---|
| seville |

Load:

| name | bus | p_set (MW) |
|---|---|---|
| demand | seville | 100 |

Generator:

| name | bus | carrier | p_nom (MW) | marginal_cost (currency/MWh) |
|---|---|---|---|---|
| grid | seville | grid | 100 | 120 |

![Add the load](images/walkthroughs/pypsa-quickstart-3/07-add-load.png)
![Add the grid supply](images/walkthroughs/pypsa-quickstart-3/08-add-grid.png)

### 5. Add solar with its availability

Add a Generator `solar` on `seville`, carrier `solar`, with the values in the table. Open **Costs** and **Capacity** for all their fields. Next to **Availability**, click **Load CSV**, choose `example_3_solar.csv`, and click **Load into the form**.

| name | bus | carrier | p_nom_extendable | overnight_cost (currency/MW) | discount_rate | lifetime (years) |
|---|---|---|---|---|---|---|
| solar | seville | solar | on | 400000 | 0.05 | 25 |

For p_max_pu, load the value column `solar` of the CSV. There is no cost calculator any
more; overnight_cost, discount_rate and lifetime take its place.

![Solar costs](images/walkthroughs/pypsa-quickstart-3/09-solar-costs.png)
![Load from CSV](images/walkthroughs/pypsa-quickstart-3/10-load-series-csv.png)
![Series in the form](images/walkthroughs/pypsa-quickstart-3/11-add-solar.png)

### 6. Add the battery

Add a StorageUnit `battery` on `seville`, carrier `battery`, with the values in the table. Its overnight_cost is the inverter's 170 EUR/kW plus 4 hours of storage at 150 EUR/kWh.

| name | bus | carrier | p_nom_extendable | max_hours (hours) | efficiency_store | efficiency_dispatch | overnight_cost (currency/MW) | discount_rate | lifetime (years) |
|---|---|---|---|---|---|---|---|---|---|
| battery | seville | battery | on | 4 | 0.9486832980505138 | 0.9486832980505138 | 770000 | 0.05 | 25 |

![Add the battery](images/walkthroughs/pypsa-quickstart-3/12-add-battery.png)

### 7. Save the components

The header reads **Draft · 9 changes**: eight components and the solar series. Click **Save version**, then **Save v2**.

![The draft](images/walkthroughs/pypsa-quickstart-3/13-draft.png)
![Save a new version](images/walkthroughs/pypsa-quickstart-3/14-save-version.png)

### 8. Solve

Click **Solve**. Keep the defaults: Method **Optimize**, Solver **HiGHS** and Algorithm **Default**. Click **Solve** in the dialog and wait until the header reads **Succeeded**.

![Solve button](images/walkthroughs/pypsa-quickstart-3/15-solve-button.png)
![Solve dialog](images/walkthroughs/pypsa-quickstart-3/16-solve-dialog.png)
![Solve succeeded](images/walkthroughs/pypsa-quickstart-3/17-solve-succeeded.png)

### 9. Read the objective

The page moves to **Solve**. **Outcome** shows the objective to four figures; the **Solver log** below gives it in full.

![Outcome](images/walkthroughs/pypsa-quickstart-3/18-outcome.png)
![Objective in the solver log](images/walkthroughs/pypsa-quickstart-3/19-solver-log-objective.png)

### 10. Read the sizes

Click **View results**. In **Generators**, p_nom_opt for `solar` is the solar size; in **Storage units**, p_nom_opt for `battery` is the battery's power.

![View results](images/walkthroughs/pypsa-quickstart-3/20-view-results.png)
![Solar capacity](images/walkthroughs/pypsa-quickstart-3/21-solar-capacity.png)
![Battery capacity](images/walkthroughs/pypsa-quickstart-3/22-battery-capacity.png)

### 11. Read the costs and the energy

Open **Statistics**, grouped by **Carrier**. The `capex` column gives the solar and battery capex, `opex` the grid's running cost and `supply` the energy each carrier delivers.

Statistics counts the battery too, so its capex is in the same table as the solar's.

![Statistics](images/walkthroughs/pypsa-quickstart-3/23-statistics.png)
![Grid opex](images/walkthroughs/pypsa-quickstart-3/24-grid-opex.png)

### 12. Add the average cost as a custom statistic

Under **Custom statistics**, click **Add custom statistic**. Name `average_cost`, unit `currency/MWh`, expression `objective() / sum(withdrawal(Load))`. The panel shows the value. Click **Save**.

| name | expression | unit |
|---|---|---|
| average_cost | objective() / sum(withdrawal(Load)) | currency/MWh |

The panel shows the value with its unit before you save.

![Add custom statistic](images/walkthroughs/pypsa-quickstart-3/25-add-custom-statistic.png)
![Average cost](images/walkthroughs/pypsa-quickstart-3/26-custom-statistic.png)

### 13. See when the grid is used and how the battery runs

Open **Visualisation → Results**: **Dispatch over time by carrier** shows grid supply in winter. In the results' **Generators**, click the series in the `grid` row's p column for its mean; in **Storage units**, open the `battery` row's state_of_charge for its most.

![Dispatch over time](images/walkthroughs/pypsa-quickstart-3/27-dispatch-over-time.png)
![Grid dispatch series](images/walkthroughs/pypsa-quickstart-3/28-grid-dispatch-chip.png)
![Grid dispatch](images/walkthroughs/pypsa-quickstart-3/29-grid-dispatch.png)
![Battery state of charge](images/walkthroughs/pypsa-quickstart-3/30-battery-state-of-charge.png)
![Network menu](images/walkthroughs/pypsa-quickstart-3/31-network-menu.png)

## Results

These are the values Conductor shows, and they match PyPSA's own results.

| Quantity | Value |
|---|---|
| Objective (Outcome) | 4.129 × 10⁷ |
| Objective (solver log) | 4.1292841859e+07 |
| Solar p_nom_opt (MW) | 709.685014 |
| Battery p_nom_opt (MW) | 342.58008 |
| Solar capex (currency) | 20,141,558 |
| Battery capex (currency) | 18,716,312 |
| Grid opex (currency) | 2,434,972 |
| Grid energy (MWh) | 20,291 |
| Average cost (currency/MWh) | 47.137947 |
| Grid mean dispatch (MW) | 2.316 |
| Battery state of charge, most (MWh) | 1,370 |

Curtailed solar costs nothing, so more than one dispatch reaches the same cost, and the
solar energy can differ from one solve to another.
