import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Locator } from "@playwright/test";
import type { Walk } from "./runner.ts";

const PROJECT = "Capacity expansion, single node";
const NETWORK = "Electricity and hydrogen";
const HERE = dirname(fileURLToPath(import.meta.url));
const INPUTS = join(HERE, "pypsa-capacity-expansion-single-node", "inputs");
const SERIES_FILE = join(INPUTS, "time-series-3h.csv");
const CARRIERS_FILE = join(INPUTS, "carriers.csv");

export default async function (w: Walk) {
	const { page, expect } = w;
	page.setDefaultTimeout(45_000);
	const main = page.getByRole("main");
	const types = main.getByRole("navigation", { name: "Component types" });
	const tabs = main.getByRole("navigation", { name: "Network" });
	// The runner waits for every finite animation to finish before a shot, and a
	// scroll-driven one (the scroll areas' fades) never does: cancel those first.
	const shot = async (name: string, control?: Locator) => {
		await page.evaluate(() => {
			for (const a of document.getAnimations()) {
				if (a.timeline !== null && !(a.timeline instanceof DocumentTimeline)) a.cancel();
			}
		});
		await w.shot(name, control);
	};
	const dump = async (name: string) =>
		writeFile(join(HERE, `aria-${name}.txt`), await page.locator("body").ariaSnapshot());

	// A row added in the draft has a generated grid id until it is saved, so a row is found by its name.
	const rowIds = new Map<string, string>();

	try {
		await walk();
	} catch (error) {
		await dump("failed").catch(() => {});
		throw error;
	}

	async function choose(file: string, button: Locator) {
		const chooser = page.waitForEvent("filechooser");
		await button.click();
		await (await chooser).setFiles(file);
	}

	async function pick(scope: Locator, control: string, name: string) {
		const box = scope.getByRole("combobox", { name: control, exact: true });
		await box.click();
		await box.fill(name);
		await page.getByRole("option", { name, exact: true }).click();
		await expect(box).toHaveValue(name);
	}

	async function toType(label: string) {
		await tabs.getByRole("link", { name: "Components" }).click();
		await types.getByRole("link", { name: new RegExp(`^${label}\\b`) }).click();
		await expect(main.getByRole("heading", { name: label, level: 1 })).toBeVisible();
	}

	async function openPanel(label: string, plural: string) {
		await toType(label);
		await main.getByRole("button", { name: `More ways to add ${plural}` }).click();
		await page.getByRole("menuitem", { name: "Add in a panel…" }).click();
		const form = page.getByRole("form", { name: `Add ${plural}` });
		await expect(form).toBeVisible();
		return form;
	}

	function fill(form: Locator, field: string, value: string) {
		return form.getByRole("textbox", { name: field, exact: true }).fill(value);
	}

	async function on(form: Locator, field: string) {
		const toggle = form.getByRole("switch", { name: field, exact: true });
		await toggle.click();
		await expect(toggle).toBeChecked();
	}

	function addButton(form: Locator) {
		return form.getByRole("button", { name: /^Add .*to draft$/ });
	}

	async function addToDraft(form: Locator) {
		await addButton(form).click();
		await expect(form).toBeHidden();
	}

	async function resolve(row: string) {
		const name = main
			.locator('[col-id="name"]')
			.and(main.getByRole("gridcell", { name: new RegExp(`^(Added in your draft )?${row}$`) }))
			.first();
		await expect(name).toBeVisible();
		rowIds.set(row, (await name.evaluate((el) => el.closest("[row-id]")?.getAttribute("row-id"))) ?? row);
	}

	function cell(row: string, column: string) {
		return main.locator(`[row-id="${rowIds.get(row) ?? row}"] [col-id="${column}"]`).first();
	}

	// Walking right from the name with the keyboard scrolls the grid as a user's arrow keys do.
	async function reveal(row: string, column: string) {
		await resolve(row);
		const target = cell(row, column);
		await expect(cell(row, "name")).toBeVisible();
		const inView = async () =>
			(await target.count()) > 0 &&
			target.evaluate((el) => {
				const r = el.getBoundingClientRect();
				const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
				return top !== null && el.contains(top);
			});
		if (!(await inView())) {
			await cell(row, "name").click();
			for (let i = 0; i < 80 && !(await inView()); i++) {
				await page.keyboard.press("ArrowRight");
			}
		}
		return target;
	}

	async function read(row: string, column: string) {
		const target = await reveal(row, column);
		await expect(target).toContainText(/\d/, { timeout: 60_000 });
		return (await target.innerText()).trim();
	}

	async function statCell(component: string, column: string) {
		const grid = main.getByRole("region", { name: "Built-in statistics" });
		const header = grid.getByRole("columnheader", { name: new RegExp(`^${column}\\b`) });
		await expect(header).toBeVisible();
		const index = await header.getAttribute("aria-colindex");
		const row = grid.getByRole("row").filter({ has: page.getByRole("gridcell", { name: component, exact: true }) });
		return row.locator(`[aria-colindex="${index}"]`).first();
	}

	async function stat(component: string, column: string) {
		const target = await statCell(component, column);
		await expect(target).toContainText(/\d/, { timeout: 60_000 });
		return (await target.innerText()).trim();
	}

	async function walk() {
		// 1. Project
		w.step(
			"Create the project",
			"Close the welcome dialog with **Go to Home**. On **Home**, click **New project**. Name: `Capacity expansion, single node`. Click **Create project**.",
		);
		await page.goto(new URL("/", page.url()).href);
		await page.getByRole("dialog", { name: "Welcome to Conductor" }).getByRole("button", { name: "Go to Home" }).click();
		const newProject = main.getByRole("button", { name: "New project" });
		await expect(newProject).toBeVisible();
		await shot("01-home", newProject);
		await newProject.click();
		const projectDialog = page.getByRole("dialog", { name: "New project" });
		await projectDialog.getByLabel("Name").fill(PROJECT);
		const createProject = projectDialog.getByRole("button", { name: "Create project" });
		await shot("02-new-project", createProject);
		await createProject.click();
		await expect(main.getByRole("heading", { name: PROJECT, level: 1 })).toBeVisible();

		// 2. Network
		w.step(
			"Create the network with the time axis from the series file",
			"Click **New network**. Name: `Electricity and hydrogen`. Under **Time axis**, choose **Upload CSV**, click **Choose CSV** and pick `time-series-3h.csv`: it reads 2,920 steps. Click **Create network**.",
		);
		await main.getByRole("button", { name: "New network", exact: true }).click();
		const networkDialog = page.getByRole("dialog", { name: "New network" });
		await networkDialog.getByLabel("Name").fill(NETWORK);
		const axis = networkDialog.getByRole("group", { name: "Time axis" });
		await axis.getByRole("button", { name: "Upload CSV" }).click();
		await choose(SERIES_FILE, axis.getByRole("button", { name: "Choose CSV" }));
		await expect(axis.getByRole("status")).toContainText("2,920 steps");
		const create = networkDialog.getByRole("button", { name: "Create network" });
		await w.finding(
			"#2761",
			"Create network is off screen after a CSV time axis is read",
			async () => {
				const box = await create.boundingBox();
				const view = page.viewportSize();
				return box === null || view === null || box.y + box.height > view.height;
			},
		);
		await shot("03-new-network", axis.getByRole("status"));
		await create.click();
		await expect(main.getByRole("heading", { name: NETWORK, level: 1 })).toBeVisible();
		const facts = main.getByRole("list", { name: "Facts" });
		await expect(facts).toContainText("2,920 snapshots");
		await w.finding(
			"#1782",
			"Timestep labels show :00 seconds (2019-01-01 00:00:00) on the Overview",
			async () => /\d\d:\d\d:00\b/.test(await facts.innerText()),
		);
		const weightings = facts.getByRole("button", { name: /^Weightings/ });
		await shot("04-overview", weightings);

		// 3. Weightings
		w.step(
			"Weight each timestep 3 hours",
			"In the facts on the **Overview**, click **Weightings**, then **Weight by spacing**. Weightings now read 3 at every snapshot, as upstream sets them.",
		);
		await weightings.click();
		const weightDialog = page.getByRole("dialog", { name: "Edit snapshot weightings" });
		const bySpacing = weightDialog.getByRole("button", { name: "Weight by spacing" });
		await expect(weightDialog).toContainText("spacing (3 hours)");
		await shot("05-weightings-dialog", bySpacing);
		await bySpacing.click();
		await expect(weightDialog).toBeHidden();
		await expect(weightings).toHaveText(/3 at every snapshot/);
		await shot("06-weightings", weightings);

		// 4. Carriers
		w.step(
			"Add the carriers",
			"Open **Components → Carriers**. From the arrow beside **Add carrier**, choose **Import CSV…**, click **Choose file** and pick `carriers.csv`. Click **Import 9 carriers**.",
		);
		await toType("Carriers");
		const moreCarriers = main.getByRole("button", { name: "More ways to add carriers" });
		await shot("07-carriers", moreCarriers);
		await moreCarriers.click();
		await page.getByRole("menuitem", { name: "Import CSV…" }).click();
		const importDialog = page.getByRole("dialog", { name: "Import carriers" });
		await choose(CARRIERS_FILE, importDialog.getByRole("button", { name: "Choose file" }));
		const apply = importDialog.getByRole("button", { name: "Import 9 carriers" });
		await expect(importDialog.getByRole("table", { name: "Rows to import" })).toContainText("dodgerblue");
		await shot("08-import-carriers", apply);
		await apply.click();
		await expect(importDialog).toBeHidden();
		await expect(main.getByRole("gridcell", { name: "Added in your draft hydrogen", exact: true })).toBeVisible();

		// 5. Buses, load and generators
		w.step(
			"Add the buses, the load and the generators",
			"For each row of the table, open its type, choose **Add in a panel…** from the arrow beside **Add**, fill the fields and click **Add to draft**. For two names, click **Add another name**, then **Separate values** on each field that differs. Load the demand's p_set from the `load_mw` column with **Load CSV**.",
		);
		let form = await openPanel("Buses", "buses");
		await fill(form, "Name", "electricity");
		await form.getByRole("button", { name: "Add another name" }).click();
		await fill(form, "Name 2", "hydrogen");
		const separateCarrier = form.getByRole("button", { name: "Separate values for Carrier" });
		await w.finding(
			"#1797",
			"Rows with different values need one Add component sheet each",
			async () => (await separateCarrier.count()) === 0,
		);
		await separateCarrier.click();
		await pick(form, "Carrier for electricity", "electricity");
		await pick(form, "Carrier for hydrogen", "hydrogen");
		await shot("09-add-buses", addButton(form));
		await addToDraft(form);

		form = await openPanel("Loads", "loads");
		await fill(form, "Name", "demand");
		await pick(form, "bus", "electricity");
		await form.getByRole("button", { name: "Load CSV for Demand" }).click();
		let load = page.getByRole("dialog", { name: "Load p_set for demand" });
		await choose(SERIES_FILE, load.getByRole("button", { name: "Choose a file" }));
		await expect(load.getByRole("combobox", { name: "Value column" })).toHaveText(/load_mw/);
		await expect(load.getByRole("img", { name: "The loaded series" })).toBeVisible();
		const intoForm = load.getByRole("button", { name: "Load into the form" });
		await shot("10-load-demand-csv", intoForm);
		await intoForm.click();
		await expect(load).toBeHidden();
		await expect(form).toContainText("2,920 steps");
		await shot("11-add-load", addButton(form));
		await addToDraft(form);

		form = await openPanel("Generators", "generators");
		await fill(form, "Name", "load shedding");
		await pick(form, "bus", "electricity");
		await pick(form, "carrier", "load shedding");
		await fill(form, "p_nom", "10901.16");
		await fill(form, "marginal_cost", "2000");
		await addToDraft(form);

		form = await openPanel("Generators", "generators");
		await fill(form, "Name", "wind");
		await form.getByRole("button", { name: "Add another name" }).click();
		await fill(form, "Name 2", "solar");
		await pick(form, "bus", "electricity");
		await form.getByRole("button", { name: "Separate values for Carrier" }).click();
		await pick(form, "Carrier for wind", "wind");
		await pick(form, "Carrier for solar", "solar");
		await on(form, "p_nom_extendable");
		await w.finding(
			"#2749",
			"There is no capital cost calculator: capital_cost takes only a typed number",
			async () => (await form.getByRole("button", { name: /calculat/i }).count()) === 0,
		);
		await w.finding(
			"#1711",
			"A long unit is cut off in the Add panel: marginal_cost_quadratic reads currency/MW…",
			async () =>
				form
					.getByText("currency/MW²h")
					.first()
					.evaluate((el) => el.scrollWidth > el.clientWidth + 1),
		);
		await form.getByRole("button", { name: "Separate values for Capital cost" }).click();
		await fill(form, "Capital cost for wind", "128306.33032200082");
		await fill(form, "Capital cost for solar", "64560.14335577917");
		await shot("12-add-wind-solar", addButton(form));
		await addToDraft(form);

		// 6. Wind and solar series
		w.step(
			"Load the wind and solar availability",
			"In the Generators grid, hover the p_max_pu cell of wind and click **Add series**. In its panel click **Load CSV**, choose `time-series-3h.csv`, pick the **Value column** `wind_pu` and click **Load into draft**. Do the same for solar with `pv_pu`.",
		);
		for (const [row, column] of [
			["wind", "wind_pu"],
			["solar", "pv_pu"],
		] as const) {
			const target = await reveal(row, "p_max_pu");
			await target.hover();
			await target.getByRole("button", { name: `Add series for p_max_pu of ${row}` }).click();
			const panel = page.getByRole("region", { name: row });
			await expect(panel.getByRole("grid", { name: "Values of p_max_pu" })).toBeVisible();
			await panel.getByRole("button", { name: "Load CSV", exact: true }).click();
			load = page.getByRole("dialog", { name: `Load p_max_pu for ${row}` });
			await choose(SERIES_FILE, load.getByRole("button", { name: "Choose a file" }));
			await load.getByRole("combobox", { name: "Value column" }).click();
			await page.getByRole("option", { name: new RegExp(`: ${column}$`) }).click();
			await expect(load.getByRole("combobox", { name: "Value column" })).toHaveText(new RegExp(column));
			const into = load.getByRole("button", { name: "Load into draft" });
			if (row === "wind") {
				await shot("13-load-wind-csv", into);
			}
			await into.click();
			await expect(load).toBeHidden();
			await expect(panel.getByRole("grid", { name: "Values of p_max_pu" })).toContainText(
				row === "wind" ? "0.1846" : "0.059",
			);
			if (row === "wind") {
				await w.finding(
					"#1782-series",
					"The series panel shows timestep labels with :00 seconds (2019-01-01 00:00:00)",
					async () => /\d\d:\d\d:00\b/.test(await panel.getByRole("grid").innerText()),
				);
				await shot("14-wind-series", panel.getByRole("img", { name: "p_max_pu of wind" }));
			}
			await panel.getByRole("button", { name: "Close" }).click();
			await expect(panel).toBeHidden();
			await expect(cell(row, "p_max_pu")).toContainText("2,920 steps");
		}

		// 7. Battery
		w.step(
			"Add the battery",
			"Open **Storage units** and add `battery storage` in a panel with the values in the table. Type the capital cost straight in: there is no cost calculator.",
		);
		form = await openPanel("Storage units", "storage units");
		await fill(form, "Name", "battery storage");
		await pick(form, "bus", "electricity");
		await pick(form, "carrier", "battery storage");
		await on(form, "p_nom_extendable");
		await on(form, "cyclic_state_of_charge");
		await fill(form, "max_hours", "3");
		await fill(form, "efficiency_store", "0.96");
		await fill(form, "efficiency_dispatch", "0.96");
		await fill(form, "capital_cost", "80056.73865830776");
		await shot("15-add-battery", addButton(form));
		await addToDraft(form);

		// 8. Hydrogen chain
		w.step(
			"Add the hydrogen chain",
			"Links and Stores are in the type list. Add the two links and the store in a panel each, with the values in the table.",
		);
		const linksType = types.getByRole("link", { name: /^Links\b/ });
		await w.finding(
			"#2753",
			"Links and Stores are missing from the type list until Advanced fields is clicked",
			async () => (await types.getByRole("link", { name: /^(Links|Stores)\b/ }).count()) === 0,
		);
		await expect(linksType).toBeVisible();
		await shot("16-links-and-stores", linksType);
		for (const [name, bus0, bus1, efficiency, cost] of [
			["electrolysis", "electricity", "hydrogen", "0.6217", "237278.87451815803"],
			["turbine", "hydrogen", "electricity", "0.41", "146916.38859501746"],
		] as const) {
			form = await openPanel("Links", "links");
			await fill(form, "Name", name);
			await pick(form, "bus0", bus0);
			await pick(form, "bus1", bus1);
			await pick(form, "carrier", name);
			await on(form, "p_nom_extendable");
			await fill(form, "efficiency", efficiency);
			await fill(form, "capital_cost", cost);
			if (name === "electrolysis") {
				await shot("17-add-electrolysis", addButton(form));
			}
			await addToDraft(form);
		}
		form = await openPanel("Stores", "stores");
		await fill(form, "Name", "hydrogen storage");
		await pick(form, "bus", "hydrogen");
		await pick(form, "carrier", "hydrogen storage");
		await on(form, "e_nom_extendable");
		await on(form, "e_cyclic");
		await fill(form, "capital_cost", "187.40297262504282");
		await shot("18-add-store", addButton(form));
		await addToDraft(form);

		// 9. Save
		w.step(
			"Save the components",
			"The draft holds 22 changes. Click **Save version**, give it the title `Components as upstream writes them`, and click **Save v3**.",
		);
		await tabs.getByRole("link", { name: "Overview" }).click();
		await expect(main.getByRole("heading", { name: NETWORK, level: 1 })).toBeVisible();
		await w.finding(
			"#2746",
			"The Overview ignores the draft: No buses yet with buses in unsaved changes",
			async () => main.getByText("No buses yet.").isVisible(),
		);
		const banner = page.getByRole("banner");
		await expect(banner.getByRole("button", { name: /Draft · 22 changes/ })).toBeVisible();
		const save = main.getByRole("button", { name: "Save version" });
		await save.click();
		const saveDialog = page.getByRole("dialog", { name: "Save a new version" });
		await saveDialog.getByRole("textbox", { name: "Title" }).fill("Components as upstream writes them");
		const saveV3 = saveDialog.getByRole("button", { name: "Save v3" });
		await shot("19-save-version", saveV3);
		await saveV3.click();
		await expect(saveDialog).toBeHidden({ timeout: 60_000 });
		await expect(banner.getByRole("button", { name: /^V3 · Components as upstream/ })).toBeVisible();

		// 10. Solve
		w.step(
			"Solve the model",
			"Click **Solve**. Keep Method **Optimize** and the defaults, and click **Solve**. The Solve page follows the run until it succeeds. Hover the objective for its full value: it is upstream's.",
			{ clip: true },
		);
		await main.getByRole("button", { name: "Solve", exact: true }).click();
		const solveDialog = page.getByRole("dialog", { name: `Solve ${NETWORK}?` });
		const go = solveDialog.getByRole("button", { name: "Solve", exact: true });
		await expect(go).toBeEnabled();
		await shot("20-solve-dialog", go);
		await go.click();
		await expect(solveDialog).toBeHidden();
		await expect(main.getByRole("heading", { name: "Solve", level: 1 })).toBeVisible();
		await expect(main.getByRole("button", { name: /^(Succeeded|Failed)/ }).first()).toBeVisible({
			timeout: 600_000,
		});
		await expect(main.getByRole("button", { name: /^Succeeded/ }).first()).toBeVisible();
		const outcome = main.getByRole("region", { name: "Outcome" });
		const objective = outcome.locator("span[title]").first();
		await expect(objective).toHaveAttribute("title", /\d/);
		const fullObjective = (await objective.getAttribute("title")) ?? "";
		w.result("Objective", fullObjective, 10132586933.378593, 1e-9);
		await w.finding(
			"#1526",
			"No snapshot weighting: the run succeeds with an objective a third of upstream's",
			async () => Math.abs(Number(fullObjective.replaceAll(",", "")) - 10132586933.38) / 10132586933.38 > 1e-3,
		);
		await w.finding(
			"#2754",
			"The objective shows four figures (1.013 × 10¹⁰); the full value is only in a hover title",
			async () => !/\d{5,}/.test((await objective.innerText()).replaceAll(",", "")),
		);
		await shot("21-run-succeeded", outcome);

		// 11. Sizes
		w.step(
			"Read the sizes",
			"Click **View results**. The Results columns hold the sizes: p_nom_opt in the Generators, Storage units and Links grids and e_nom_opt in the Stores grid.",
		);
		await main.getByRole("link", { name: "View results" }).click();
		await types.getByRole("link", { name: /^Generators\b/ }).click();
		await expect(main.getByRole("heading", { name: "Generators", level: 1 })).toBeVisible();
		const windSize = await read("wind", "p_nom_opt");
		await w.finding(
			"#1775",
			"A grid opened before a solve shows stale outputs until the page is reloaded",
			async () => Math.abs(Number(windSize.replaceAll(",", "")) - 32583.318314) > 1e-3,
		);
		w.result("Wind p_nom_opt (MW)", windSize, 32583.318314);
		w.result("Solar p_nom_opt (MW)", await read("solar", "p_nom_opt"), 26089.521123);
		await shot("22-generator-capacity", cell("wind", "p_nom_opt"));
		await toType("Storage units");
		w.result("Battery p_nom_opt (MW)", await read("battery storage", "p_nom_opt"), 14047.946668);
		await shot("23-battery-capacity", cell("battery storage", "p_nom_opt"));
		await toType("Links");
		w.result("Electrolysis p_nom_opt (MW)", await read("electrolysis", "p_nom_opt"), 3118.498489);
		w.result("Turbine p_nom_opt (MW)", await read("turbine", "p_nom_opt"), 9692.63366);
		await shot("24-link-capacity", cell("turbine", "p_nom_opt"));
		await toType("Stores");
		w.result("Hydrogen store e_nom_opt (MWh)", await read("hydrogen storage", "e_nom_opt"), 3672190.854893);
		await shot("25-store-capacity", cell("hydrogen storage", "e_nom_opt"));

		// 12. Costs and energy
		w.step(
			"Costs and energy",
			"Open **Statistics** and, beside **Group by**, choose **Component**. Capex, opex and the load's 66.27 TWh withdrawal match upstream.",
		);
		await tabs.getByRole("link", { name: "Statistics" }).click();
		await expect(main.getByRole("heading", { name: "Statistics", level: 1 })).toBeVisible();
		await main.getByRole("button", { name: "Component", exact: true }).click();
		const builtIn = main.getByRole("region", { name: "Built-in statistics" });
		await expect(builtIn.getByRole("columnheader", { name: /^component\b/ })).toBeVisible();
		await w.finding(
			"#1539",
			"A Store's energy capacity is missing from the statistics",
			async () => !/3,67[12]/.test(await stat("hydrogen storage", "optimal_energy_capacity")),
		);
		w.result("Capex hydrogen store", await stat("hydrogen storage", "capex"), 688179482.253504);
		w.result("Capex electrolysis", await stat("electrolysis", "capex"), 739953811.640987);
		w.result("Capex turbine", await stat("turbine", "capex"), 1424006733.337936);
		w.result("Capex battery", await stat("battery storage", "capex"), 1124632795.068161);
		w.result("Capex wind", await stat("wind", "capex"), 4180646002.610683);
		w.result("Capex solar", await stat("solar", "capex"), 1684343223.799833);
		w.result("Opex load shedding", await stat("load shedding", "opex"), 290824884.667485);
		await w.finding(
			"#2104",
			"Statistics cut off their headers or put columns past the right edge at 1440 px",
			async () =>
				builtIn
					.locator(".ag-header-cell, .ag-header-cell *")
					.evaluateAll((els) => els.some((e) => e.scrollWidth > e.clientWidth + 1)),
		);
		await w.finding("#2766", "Statistics cut off their values at 1440 px", async () =>
			builtIn
				.locator(".ag-cell, .ag-cell *")
				.evaluateAll((els) => els.some((e) => e.scrollWidth > e.clientWidth + 1)),
		);
		const capex = await statCell("wind", "capex");
		await capex.scrollIntoViewIfNeeded();
		await shot("26-generator-costs", capex);
		w.result("Load withdrawal (MWh)", await stat("demand", "withdrawal"), 66266088, 1e-6);
		const withdrawal = await statCell("demand", "withdrawal");
		await withdrawal.scrollIntoViewIfNeeded();
		await shot("27-load-withdrawal", withdrawal);

		// 13. Hours covered
		w.step(
			"Count the hours",
			"Under **Custom statistics**, click **Add custom statistic**. Name: `hours_covered`. Expression: `total_timestep_weight()`. The value reads 8,760 hours. Click **Save**.",
		);
		const addStatistic = main.getByRole("button", { name: "Add custom statistic" });
		await w.finding(
			"#2750",
			"A custom statistic cannot be added to the network: a formula lives on one chart only",
			async () => (await addStatistic.count()) === 0,
		);
		await addStatistic.scrollIntoViewIfNeeded();
		await addStatistic.click();
		const statistic = page.getByRole("dialog", { name: "Add custom statistic" });
		await statistic.getByRole("textbox", { name: "name", exact: true }).fill("hours_covered");
		await statistic.getByRole("textbox", { name: "expression", exact: true }).fill("total_timestep_weight()");
		const hoursValue = statistic.getByRole("region", { name: "Value" }).getByRole("status");
		await expect(hoursValue).toHaveText(/\d/, { timeout: 60_000 });
		w.result("Hours covered", await hoursValue.innerText(), 8760);
		const saveStatistic = statistic.getByRole("button", { name: "Save", exact: true });
		await shot("28-hours-covered", saveStatistic);
		await saveStatistic.click();
		await expect(statistic).toBeHidden();
		await tabs.getByRole("link", { name: "Visualisation" }).click();
		await expect(main.getByRole("heading", { name: "Visualisation", level: 1 })).toBeVisible();
		await w.finding(
			"#1801",
			"No energy balance chart, and no sum of one attribute across components over time",
			async () => !/balance/i.test(await main.innerText()),
		);

		// 14. Price and hydrogen level
		w.step(
			"Read the price and the hydrogen level",
			"In the **Buses** grid, click the electricity row's marginal_price chip: its Mean is the price. Then in the **Stores** grid click the hydrogen storage row's e chip: the store fills from February to October.",
		);
		await toType("Buses");
		const priceChip = (await reveal("electricity", "marginal_price")).getByRole("button");
		await priceChip.click();
		const pricePanel = page.getByRole("region", { name: "electricity" });
		const mean = pricePanel
			.locator("div")
			.filter({ has: page.getByText("Mean", { exact: true }) })
			.last()
			.getByRole("definition");
		await expect(mean).toHaveText(/\d/, { timeout: 60_000 });
		w.result("Mean electricity price (currency/MWh)", await mean.innerText(), 139.501934, 5e-4);
		await shot("29-electricity-price", mean);
		await pricePanel.getByRole("button", { name: "Close" }).click();
		await expect(pricePanel).toBeHidden();
		await toType("Stores");
		await (await reveal("hydrogen storage", "e")).getByRole("button").click();
		const levelPanel = page.getByRole("region", { name: "hydrogen storage" });
		await expect(levelPanel.getByRole("img", { name: "e of hydrogen storage" })).toBeVisible({ timeout: 60_000 });
		await w.finding(
			"#2752",
			"The series panel cuts off its Max and Mean (3,672,190.85489…)",
			async () =>
				levelPanel
					.locator("*")
					.evaluateAll((els) => els.some((e) => e.scrollWidth > e.clientWidth + 1)),
		);
		await w.finding(
			"unfiled-32",
			"The series table prints full float precision while grids round",
			async () => /\d\.\d{9,}/.test(await levelPanel.innerText()),
		);
		await shot("30-hydrogen-level", levelPanel.getByRole("img", { name: "e of hydrogen storage" }));
		await levelPanel.getByRole("button", { name: "Close" }).click();

		// 15. Overview after the solve
		w.step(
			"See the solve on the Overview",
			"Open **Overview**. Its Statistics card shows the built-in totals and `hours_covered`. Its Installed capacity card counts p_nom only: 10.9 GW, all load shedding, with none of the wind, solar or storage the solve built.",
		);
		await tabs.getByRole("link", { name: "Overview" }).click();
		const aside = main.getByRole("complementary", { name: "Network at a glance" });
		await expect(aside).toContainText("Installed capacity", { timeout: 60_000 });
		const installed = aside.getByText("Installed capacity", { exact: true });
		await main.getByRole("heading", { name: "Statistics" }).first().scrollIntoViewIfNeeded();
		await installed.scrollIntoViewIfNeeded();
		await expect(aside).toContainText("load shedding", { timeout: 60_000 });
		await w.finding(
			"#2755",
			"After a capacity expansion, the Overview's Installed capacity shows only p_nom (10.9 GW of load shedding)",
			async () => {
				const text = await aside.innerText();
				return /10\.9/.test(text) && !/\b(wind|solar)\b/.test(text);
			},
		);
		await shot("31-overview-installed-capacity", installed);
	}
}
