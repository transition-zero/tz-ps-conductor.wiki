import type { Locator } from "@playwright/test";
import type { Walk } from "./runner.ts";

const PROJECT = "Quickstart 3";
const NETWORK = "Seville data centre";
const SOLAR_CSV = new URL("./example_3_solar.csv", import.meta.url).pathname;
const EFFICIENCY = "0.9486832980505138";

// PyPSA's annuity(0.05, 25), per MW: 400 EUR/kW for solar; 170 EUR/kW for the inverter
// plus 4 h × 150 EUR/kWh for the storage.
const ANNUITY = 0.05 / (1 - 1.05 ** -25);
const SOLAR_COST = 400 * 1000 * ANNUITY;
const BATTERY_COST = 770 * 1000 * ANNUITY;

export default async function (w: Walk) {
	const { page, expect } = w;
	page.setDefaultTimeout(30_000);
	// The runner waits for every finite animation before a shot, and a scroll-driven one
	// (the app's scroll fades) never finishes, so they are left out of what it waits for.
	const skipScrollDriven = () => {
		const all = Document.prototype.getAnimations;
		Document.prototype.getAnimations = function () {
			return all.call(this).filter((a) => a.timeline instanceof DocumentTimeline);
		};
	};
	await page.addInitScript(skipScrollDriven);
	await page.evaluate(skipScrollDriven);
	const main = page.getByRole("main");
	const banner = page.getByRole("banner");

	const typeLink = (label: string) =>
		main
			.getByRole("navigation", { name: "Component types" })
			.getByRole("link", { name: new RegExp(`^${label} \\d+`) });

	async function openType(label: string) {
		await typeLink(label).click();
		await expect(main.getByRole("heading", { name: label, level: 1 })).toBeVisible();
	}

	async function openPanel(label: string, many: string, shot?: string) {
		await openType(label);
		const more = main.getByRole("button", { name: `More ways to add ${many}` });
		await expect(more).toBeEnabled({ timeout: 30_000 });
		await more.click();
		const item = page.getByRole("menuitem", { name: "Add in a panel…" });
		if (shot !== undefined) {
			await w.shot(shot, item);
		}
		await item.click();
		const form = page.getByRole("form", { name: `Add ${many}` });
		await expect(form).toBeVisible();
		return form;
	}

	async function gridCell(name: string, col: string) {
		const nameCell = main.locator('[row-id] [col-id="name"]').filter({ hasText: new RegExp(`^${name}$`) }).first();
		await expect(nameCell).toBeVisible({ timeout: 60_000 });
		const id = await nameCell.locator("xpath=ancestor::*[@row-id][1]").getAttribute("row-id");
		return main.locator(`[row-id="${id}"] [col-id="${col}"]`).first();
	}

	const field = (form: Locator, name: string) =>
		form.getByRole("textbox", { name, exact: true });

	async function pick(form: Locator, name: string, value: string) {
		const box = form.getByRole("combobox", { name: new RegExp(`^${name}\\b`) });
		// The form picks the only choice itself.
		if (((await box.innerText()) || (await box.inputValue().catch(() => ""))).trim() === value) {
			return;
		}
		await box.fill(value);
		await page.getByRole("option", { name: value, exact: true }).click();
	}

	async function addToDraft(form: Locator, name: string | RegExp = "Add to draft") {
		await form.getByRole("button", { name }).click();
		await expect(form).toBeHidden();
	}

	// Opens a group of the form for all its fields; a click on an open one closes it.
	async function expand(form: Locator, group: string) {
		const header = form.getByRole("button", { name: new RegExp(`^${group} \\d+ of \\d+ set`) });
		if ((await header.getAttribute("aria-expanded")) !== "true") {
			await header.click();
		}
		await expect(header).toHaveAttribute("aria-expanded", "true");
	}

	async function costs(form: Locator, overnight: string, shot?: string) {
		await expand(form, "Costs");
		await field(form, "overnight_cost").fill(overnight);
		await field(form, "discount_rate").fill("0.05");
		await expand(form, "Capacity");
		await field(form, "lifetime").fill("25");
		if (shot !== undefined) {
			await field(form, "overnight_cost").scrollIntoViewIfNeeded();
			await w.shot("09-solar-costs", field(form, "overnight_cost"));
		}
	}

	// 1. Create the project
	w.step(
		"Create the project",
		"On **Home**, click **New project**. Name: `Quickstart 3`. Click **Create project**.",
	);
	await page.getByRole("button", { name: "Go to Home" }).click();
	const newProject = main.getByRole("button", { name: "New project" });
	await expect(newProject).toBeVisible();
	await w.shot("01-home", newProject);
	await newProject.click();
	const projectDialog = page.getByRole("dialog", { name: "New project" });
	await projectDialog.getByLabel("Name").fill(PROJECT);
	const createProject = projectDialog.getByRole("button", { name: "Create project" });
	await w.shot("02-new-project", createProject);
	await createProject.click();
	await expect(main.getByRole("heading", { name: PROJECT, level: 1 })).toBeVisible();

	// 2. Create the network
	w.step(
		"Create the network with the time axis from the CSV",
		"Click **New network**. Name: `Seville data centre`. Under **Time axis**, click **Upload CSV**, choose `example_3_solar.csv` and keep the `snapshot` column: it reads 8,760 steps. Click **Create network**.",
	);
	await main.getByRole("button", { name: "New network", exact: true }).click();
	const networkDialog = page.getByRole("dialog", { name: "New network" });
	await networkDialog.getByRole("textbox", { name: "Name" }).fill(NETWORK);
	const axis = networkDialog.getByRole("group", { name: "Time axis" });
	await axis.getByRole("button", { name: "Upload CSV" }).click();
	const chooser = page.waitForEvent("filechooser");
	await axis.getByRole("button", { name: "Choose CSV" }).click();
	await (await chooser).setFiles(SOLAR_CSV);
	await expect(axis.getByRole("status")).toContainText("8,760 steps");
	await expect(axis.getByRole("combobox", { name: "Column" })).toHaveText(/snapshot/);
	const create = networkDialog.getByRole("button", { name: "Create network" });
	await w.shot("03-time-axis-from-csv", axis.getByRole("status"));
	await w.finding(
		"#2761",
		"Create network is below the bottom of the screen once a CSV time axis is read",
		async () => {
			const box = await create.boundingBox();
			return box !== null && box.y + box.height > page.viewportSize()!.height;
		},
	);
	await create.click();
	await expect(main.getByRole("heading", { name: NETWORK, level: 1 })).toBeVisible();
	const snapshots = main.getByRole("button", { name: /^Snapshots 8,760 snapshots/ });
	await expect(snapshots).toBeVisible();
	await w.shot("04-network", snapshots);

	// 3. Add the carriers
	w.step(
		"Add the carriers",
		"Open **Components → Carriers**, then **More ways to add carriers → Add in a panel…**. Names `grid`, `solar` and `battery`, using **Add another name**. Click **Add 3 carriers to draft**.",
	);
	await main.getByRole("navigation", { name: "Network" }).getByRole("link", { name: "Components" }).click();
	let form = await openPanel("Carriers", "carriers", "05-add-in-a-panel");
	await field(form, "Name").fill("grid");
	await form.getByRole("button", { name: "Add another name" }).click();
	await field(form, "Name 2").fill("solar");
	await form.getByRole("button", { name: "Add another name" }).click();
	await field(form, "Name 3").fill("battery");
	const addCarriers = form.getByRole("button", { name: /^Add 3 .* to draft$/ });
	await w.shot("06-add-carriers", addCarriers);
	await addToDraft(form, /^Add 3 .* to draft$/);

	// 4. Add the bus, the load and the grid supply
	w.step(
		"Add the bus, the load and the grid supply",
		"In the same way, add a Bus `seville`; a Load `demand` on `seville` with p_set 100 MW; and a Generator `grid` on `seville`, carrier `grid`, with p_nom 100 MW and marginal_cost 120.",
	);
	form = await openPanel("Buses", "buses");
	await field(form, "Name").fill("seville");
	await addToDraft(form);
	form = await openPanel("Loads", "loads");
	await field(form, "Name").fill("demand");
	await pick(form, "bus", "seville");
	await field(form, "p_set").fill("100");
	await w.shot("07-add-load", field(form, "p_set"));
	await addToDraft(form);
	form = await openPanel("Generators", "generators");
	await field(form, "Name").fill("grid");
	await pick(form, "bus", "seville");
	await pick(form, "carrier", "grid");
	await field(form, "p_nom").fill("100");
	await field(form, "marginal_cost").fill("120");
	await field(form, "marginal_cost").evaluate((el) => el.scrollIntoView({ block: "center" }));
	await w.shot("08-add-grid", field(form, "marginal_cost"));
	await addToDraft(form);

	// 5. Add solar with its availability series
	w.step(
		"Add solar with its availability",
		"Add a Generator `solar` on `seville`, carrier `solar`, with the values in the table. Open **Costs** and **Capacity** for all their fields. Next to **Availability**, click **Load CSV**, choose `example_3_solar.csv`, and click **Load into the form**.",
	);
	form = await openPanel("Generators", "generators");
	await field(form, "Name").fill("solar");
	await pick(form, "bus", "seville");
	await pick(form, "carrier", "solar");
	await form.getByRole("switch", { name: "p_nom_extendable" }).click();
	await expect(form.getByRole("switch", { name: "p_nom_extendable" })).toBeChecked();
	await w.finding(
		"#2749",
		"No capital cost calculator: the parts of an overnight cost must be summed by hand",
		async () => (await form.getByRole("button", { name: /calculat/i }).count()) === 0,
	);
	await w.finding(
		"#1795",
		"A capital cost with several parts cannot be entered",
		async () => (await page.getByRole("button", { name: "Add a part" }).count()) === 0,
	);
	await costs(form, "400000", "solar-costs");
	await form.getByRole("button", { name: "Load CSV for Availability" }).click();
	const loadDialog = page.getByRole("dialog", { name: /^Load p_max_pu for / });
	const fileChooser = page.waitForEvent("filechooser");
	await loadDialog.getByRole("button", { name: "Choose a file" }).click();
	await (await fileChooser).setFiles(SOLAR_CSV);
	await expect(loadDialog.getByRole("img", { name: "The loaded series" })).toBeVisible({
		timeout: 30_000,
	});
	const loadInto = loadDialog.getByRole("button", { name: "Load into the form" });
	await expect(loadInto).toBeEnabled();
	await w.shot("10-load-series-csv", loadInto);
	await loadInto.click();
	await expect(loadDialog).toBeHidden();
	const loaded = form.getByText(/Series · 8,760 steps/);
	await expect(loaded).toBeVisible();
	await loaded.scrollIntoViewIfNeeded();
	await w.shot("11-add-solar", loaded);
	await addToDraft(form);

	// 6. Add the battery
	w.step(
		"Add the battery",
		"Add a StorageUnit `battery` on `seville`, carrier `battery`, with the values in the table. Its overnight_cost is the inverter's 170 EUR/kW plus 4 hours of storage at 150 EUR/kWh.",
	);
	form = await openPanel("Storage units", "storage units");
	await field(form, "Name").fill("battery");
	await pick(form, "bus", "seville");
	await pick(form, "carrier", "battery");
	await form.getByRole("switch", { name: "p_nom_extendable" }).click();
	await field(form, "max_hours").fill("4");
	await field(form, "efficiency_store").fill(EFFICIENCY);
	await field(form, "efficiency_dispatch").fill(EFFICIENCY);
	await costs(form, String((170 + 4 * 150) * 1000));
	await w.shot("12-add-battery", form.getByRole("button", { name: "Add to draft" }));
	await addToDraft(form);

	// 7. Save the components
	w.step(
		"Save the components",
		"The header reads **Draft · 9 changes**: eight components and the solar series. Click **Save version**, then **Save v2**.",
	);
	const draftChip = banner.getByRole("button", { name: /Draft · 9 changes/ });
	await expect(draftChip).toBeVisible();
	const saveButton = page.getByRole("button", { name: "Save version" });
	await w.shot("13-draft", saveButton);
	await saveButton.click();
	const saveDialog = page.getByRole("dialog", { name: "Save a new version" });
	const saveV2 = saveDialog.getByRole("button", { name: "Save v2" });
	await w.shot("14-save-version", saveV2);
	await saveV2.click();
	await expect(saveDialog).toBeHidden();
	await expect(banner.getByRole("button", { name: /^V2 · / })).toBeVisible();

	// 8. Solve
	w.step(
		"Solve",
		"Click **Solve**. Keep the defaults: Method **Optimize**, Solver **HiGHS** and Algorithm **Default**. Click **Solve** in the dialog and wait until the header reads **Succeeded**.",
		{ clip: true },
	);
	const solve = main.getByRole("button", { name: "Solve", exact: true });
	await w.shot("15-solve-button", solve);
	await solve.click();
	const solveDialog = page.getByRole("dialog", { name: `Solve ${NETWORK}?` });
	const go = solveDialog.getByRole("button", { name: "Solve", exact: true });
	await expect(solveDialog.getByRole("combobox", { name: "Solver" })).toHaveText(/HiGHS/);
	await expect(go).toBeEnabled();
	await w.shot("16-solve-dialog", go);
	await go.click();
	await expect(solveDialog).toBeHidden();
	const status = main.getByRole("button", { name: /^(Succeeded|Failed)/ });
	await expect(status).toBeVisible({ timeout: 600_000 });
	await expect(status).toHaveAccessibleName(/^Succeeded/);
	await w.shot("17-solve-succeeded", status);

	// 9. The objective
	w.step(
		"Read the objective",
		"The page moves to **Solve**. **Outcome** shows the objective to four figures; the **Solver log** below gives it in full.",
	);
	await expect(main.getByRole("heading", { name: "Solve", level: 1 })).toBeVisible();
	const outcome = main.getByRole("region", { name: "Outcome" });
	await expect(outcome).toContainText("Objective");
	const shownObjective = (await outcome.innerText()).match(/([\d.]+)\s*×\s*10([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/);
	const supers = "⁰¹²³⁴⁵⁶⁷⁸⁹";
	const exponent = [...(shownObjective?.[2] ?? "")].map((c) => supers.indexOf(c)).join("");
	await w.shot("18-outcome", outcome);
	// The runner reads plain numbers, so "4.129 × 10⁷" is passed as 4.129e7.
	w.result("Objective (Outcome)", `${shownObjective?.[1]}e${exponent}`, 41292841.86, 5e-4);
	await w.finding(
		"#2754",
		"The objective is shown to four figures only (4.129 × 10⁷); the full value is only in the solver log",
		async () => shownObjective !== null && shownObjective[1].replace(".", "").length <= 4,
	);
	const log = main.getByRole("log", { name: "Solver log" });
	const objectiveLine = log.getByRole("listitem").filter({ hasText: /Objective value\s*:/ }).first();
	await expect(objectiveLine).toBeVisible({ timeout: 30_000 });
	await objectiveLine.scrollIntoViewIfNeeded();
	await w.shot("19-solver-log-objective", objectiveLine);
	const logged = (await objectiveLine.innerText()).split(":").at(-1)?.trim() ?? "";
	w.result("Objective (solver log)", logged, 41292841.86, 1e-9);

	// 10. Read the sizes
	w.step(
		"Read the sizes",
		"Click **View results**. In **Generators**, p_nom_opt for `solar` is the solar size; in **Storage units**, p_nom_opt for `battery` is the battery's power.",
	);
	const viewResults = main.getByRole("link", { name: "View results" });
	await w.shot("20-view-results", viewResults);
	await viewResults.click();
	await openType("Generators");
	const solarSize = await gridCell("solar", "p_nom_opt");
	await expect(solarSize).toContainText(/\d/);
	await w.shot("21-solar-capacity", solarSize);
	w.result("Solar p_nom_opt (MW)", await solarSize.innerText(), 709.685014, 1e-6);
	await w.finding(
		"#2757",
		"A component costed by overnight_cost reads capital_cost 0, in the grid and in Capital cost by carrier",
		async () => {
			const cell = await gridCell("solar", "capital_cost");
			await cell.scrollIntoViewIfNeeded();
			return (await cell.innerText()).trim() === "0";
		},
	);
	await openType("Storage units");
	const batterySize = await gridCell("battery", "p_nom_opt");
	await expect(batterySize).toContainText(/\d/);
	await w.shot("22-battery-capacity", batterySize);
	w.result("Battery p_nom_opt (MW)", await batterySize.innerText(), 342.58008, 1e-6);

	// 11. Costs and energy
	w.step(
		"Read the costs and the energy",
		"Open **Statistics**, grouped by **Carrier**. The `capex` column gives the solar and battery capex, `opex` the grid's running cost and `supply` the energy each carrier delivers.",
	);
	await main.getByRole("navigation", { name: "Network" }).getByRole("link", { name: "Statistics" }).click();
	const statistics = main.getByRole("grid");
	const statCell = async (carrier: string, measure: string) => {
		const key = statistics.locator('[col-id="key:carrier"]').filter({ hasText: new RegExp(`^${carrier}$`) }).first();
		await expect(key).toBeVisible({ timeout: 60_000 });
		const id = await key.locator("xpath=ancestor::*[@row-id][1]").getAttribute("row-id");
		const found = statistics.locator(`[row-id='${id}'] [col-id="measure:${measure}"]`).first();
		await expect(found).toContainText(/\d/, { timeout: 60_000 });
		return found;
	};
	const solarCapex = await statCell("solar", "capex");
	await solarCapex.scrollIntoViewIfNeeded();
	await w.shot("23-statistics", solarCapex);
	w.result("Solar capex (currency)", await solarCapex.innerText(), 20141558.26, 1e-6);
	const batteryCapexCell = await statCell("battery", "capex");
	w.result("Battery capex (currency)", await batteryCapexCell.innerText(), 18716311.84, 1e-6);
	await w.finding(
		"#2760",
		"Investment cost by carrier counts generators only: the battery's capex is not in it",
		async () => !/\d/.test(await batteryCapexCell.innerText()),
	);
	const gridOpex = await statCell("grid", "opex");
	await gridOpex.scrollIntoViewIfNeeded();
	await w.shot("24-grid-opex", gridOpex);
	w.result("Grid opex (currency)", await gridOpex.innerText(), 2434971.72, 1e-6);
	const gridSupply = await statCell("grid", "supply");
	w.result("Grid energy (MWh)", await gridSupply.innerText(), 20291.43, 5e-5);
	const solarEnergy = await (await statCell("solar", "supply")).innerText();
	await w.finding(
		"#2369",
		"Solar energy differs from PyPSA's 906,635.8 MWh at the same objective, with nothing to say so",
		async () => Math.abs(Number(solarEnergy.replaceAll(",", "")) - 906635.8) > 1,
	);

	// 12. The average cost
	w.step(
		"Add the average cost as a custom statistic",
		"Under **Custom statistics**, click **Add custom statistic**. Name `average_cost`, unit `currency/MWh`, expression `objective() / sum(withdrawal(Load))`. The panel shows the value. Click **Save**.",
	);
	const addStatistic = main.getByRole("button", { name: "Add custom statistic" });
	await addStatistic.scrollIntoViewIfNeeded();
	await addStatistic.click();
	const statisticPanel = page.getByRole("dialog", { name: "Add custom statistic" });
	await statisticPanel.getByRole("textbox", { name: "name" }).fill("average_cost");
	await statisticPanel.getByRole("textbox", { name: "unit" }).fill("currency/MWh");
	await statisticPanel.getByRole("textbox", { name: "expression" }).fill("objective() / sum(withdrawal(Load))");
	await expect(statisticPanel.getByText("Checks out")).toBeVisible({ timeout: 30_000 });
	const preview = statisticPanel.getByText(/^47\.\d+$/);
	await expect(preview).toBeVisible({ timeout: 30_000 });
	const save = statisticPanel.getByRole("button", { name: "Save", exact: true });
	await w.shot("25-add-custom-statistic", save);
	w.result("Average cost (currency/MWh)", await preview.innerText(), 47.137947, 1e-6);
	await w.finding(
		"#2751",
		"A written formula takes no unit, so average_cost is charted without currency/MWh",
		async () => (await statisticPanel.getByRole("textbox", { name: "unit" }).count()) === 0,
	);
	await save.click();
	await expect(statisticPanel).toBeHidden();
	const custom = main.getByText(/^47\.137947/).first();
	await expect(custom).toBeVisible({ timeout: 30_000 });
	await custom.scrollIntoViewIfNeeded();
	await w.shot("26-custom-statistic", custom);

	// 13. Grid use and the battery
	w.step(
		"See when the grid is used and how the battery runs",
		"Open **Visualisation → Results**: **Dispatch over time by carrier** shows grid supply in winter. In the results' **Generators**, click the series in the `grid` row's p column for its mean; in **Storage units**, open the `battery` row's state_of_charge for its most.",
	);
	await main.getByRole("navigation", { name: "Network" }).getByRole("link", { name: "Visualisation" }).click();
	await page.getByRole("tab", { name: "Results", exact: true }).click();
	await w.finding(
		"#2758",
		"With no lines, Peak line loading says \"The two sides share no component…\"",
		async () => (await main.getByText(/The two sides share no component/).count()) > 0,
	);
	const dispatch = main.getByRole("region", { name: "Dispatch over time by carrier", exact: true });
	await dispatch.scrollIntoViewIfNeeded();
	await w.shot("27-dispatch-over-time", dispatch.getByRole("img", { name: "Dispatch over time by carrier" }));
	await w.finding(
		"#2759",
		"Dispatch over time runs its axis down to -200 MW though no value is below zero",
		async () => /[-−]200/.test(await dispatch.getByRole("img", { name: "Dispatch over time by carrier" }).textContent() ?? ""),
	);
	await w.finding(
		"#1801",
		"No energy balance chart: dispatch over time covers generators only, not storage and load",
		async () =>
			(await main.getByRole("heading", { name: /energy balance/i }).count()) === 0 &&
			/^Generators/.test((await dispatch.innerText()).trim()),
	);
	await main.getByRole("navigation", { name: "Network" }).getByRole("link", { name: "Components" }).click();
	await openType("Generators");
	const gridP = (await gridCell("grid", "p")).getByRole("button");
	await expect(async () => gridP.scrollIntoViewIfNeeded({ timeout: 5_000 })).toPass();
	await w.shot("28-grid-dispatch-chip", gridP);
	await gridP.click();
	const gridPanel = main.getByRole("region", { name: "grid", exact: true });
	const stat = (panel: Locator, term: string) =>
		panel.getByRole("term").filter({ hasText: new RegExp(`^${term}$`) }).locator("xpath=following-sibling::*[1]");
	await expect(stat(gridPanel, "Mean")).toContainText(/\d/, { timeout: 30_000 });
	await w.shot("29-grid-dispatch", gridPanel);
	w.result("Grid mean dispatch (MW)", await stat(gridPanel, "Mean").innerText(), 20291.43 / 8760, 5e-4);
	await w.finding(
		"#2752",
		"The series panel prints float noise at full precision: grid p Min reads -0.000000000000156",
		async () => /0\.0{8,}\d/.test(await stat(gridPanel, "Min").innerText()),
	);
	await gridPanel.getByRole("button", { name: "Close" }).click();
	await openType("Storage units");
	const soc = (await gridCell("battery", "state_of_charge")).getByRole("button");
	await soc.click();
	const batteryPanel = main.getByRole("region", { name: "battery", exact: true });
	await expect(stat(batteryPanel, "Max")).toContainText(/\d/, { timeout: 30_000 });
	await w.shot("30-battery-state-of-charge", batteryPanel);
	w.result("Battery state of charge, most (MWh)", await stat(batteryPanel, "Max").innerText(), 342.58008 * 4, 5e-4);
	await batteryPanel.getByRole("button", { name: "Close" }).click();

	await w.finding(
		"#2106",
		"Saving a custom statistic adds a version titled replace derived values",
		async () => {
			await main.getByRole("navigation", { name: "Network" }).getByRole("link", { name: "History" }).click();
			await expect(main.getByText(/create network/).first()).toBeVisible({ timeout: 30_000 });
			return /replace derived values/.test(await main.innerText());
		},
	);
	await w.finding("#1659", "No export of the whole network to a file", async () => {
		await main.getByRole("button", { name: "Network menu" }).click();
		const exportItem = page.getByRole("menuitem", { name: /^Export as PyPSA NetCDF/ });
		await expect(page.getByRole("menuitem").first()).toBeVisible();
		const found = (await exportItem.count()) > 0;
		await w.shot("31-network-menu", found ? exportItem : undefined);
		await page.keyboard.press("Escape");
		return !found;
	});
}
