import type { Locator } from "@playwright/test";
import type { Walk } from "./runner.ts";

const PROJECT = "Quickstart 3";
const NETWORK = "Seville data centre";
const SOLAR_CSV = new URL("./example_3_solar.csv", import.meta.url).pathname;
const EFFICIENCY = "0.9486832980505138";

// PyPSA's annuity(0.05, 25), per MW.
const ANNUITY = 0.05 / (1 - 1.05 ** -25);
const SOLAR_COST = 400 * 1000 * ANNUITY;
const BATTERY_COST = 770 * 1000 * ANNUITY;

export default async function (w: Walk) {
	const { page, expect } = w;
	const main = page.getByRole("main");
	const banner = page.getByRole("banner");
	const heading = main.getByRole("heading", { name: NETWORK, level: 1 });

	async function toNetworkPage() {
		if (!(await heading.isVisible())) {
			await page
				.getByRole("navigation", { name: "breadcrumb" })
				.getByRole("link", { name: NETWORK, exact: true })
				.click();
		}
		await expect(heading).toBeVisible();
	}

	async function pick(sheet: Locator, field: string, name: string) {
		await sheet.getByRole("combobox", { name: field, exact: true }).click();
		await page
			.getByRole("combobox", { name: `Find a name for ${field}` })
			.fill(name);
		await page.getByRole("option", { name, exact: true }).click();
		await expect(
			sheet.getByRole("combobox", { name: field, exact: true }),
		).toHaveText(new RegExp(name));
	}

	async function openAdd(type: string, shot?: string) {
		await toNetworkPage();
		await main.getByRole("button", { name: "Add component" }).click();
		const item = page.getByRole("menuitem", { name: type, exact: true });
		if (shot !== undefined) {
			await w.shot(shot, item);
		}
		await item.click();
		return page.getByRole("dialog", { name: /^Add / });
	}

	const textbox = (sheet: Locator, name: string) =>
		sheet.getByRole("textbox", { name, exact: true });

	async function addToDraft(sheet: Locator, label = "Add to draft") {
		await sheet.getByRole("button", { name: label }).click();
		await expect(sheet).toBeHidden();
	}

	async function tick(sheet: Locator, name: string) {
		await sheet.getByRole("checkbox", { name: new RegExp(`^${name}(, default)?$`) }).click();
		await expect(sheet.getByRole("checkbox", { name, exact: true })).toBeChecked();
	}

	async function calculate(
		sheet: Locator,
		overnight: string,
		shot?: string,
	): Promise<Locator> {
		await sheet.getByRole("button", { name: "Calculate Capital Cost" }).click();
		const panel = page.getByRole("dialog").filter({ hasText: "Overnight cost" }).last();
		await panel.getByLabel("Overnight cost", { exact: true }).fill(overnight);
		const per = panel.getByRole("group", { name: "Per" });
		if ((await per.count()) > 0) {
			await per.getByRole("button", { name: "kW", exact: true }).click();
		}
		await panel.getByRole("textbox", { name: "Discount rate (per unit)" }).fill("0.05");
		await panel.getByLabel("Lifetime", { exact: true }).fill("25");
		const use = panel.getByRole("button", { name: "Use", exact: true });
		await expect(use).toBeEnabled();
		if (shot !== undefined) {
			await w.shot(shot, use);
		}
		return panel;
	}

	// The grid renders cells either side of its viewport and pins its actions over the
	// right edge, so this asks what is on top at the cell's centre.
	const inView = async (row: string, column: string) => {
		const cell = main.locator(`[row-id="${row}"] [col-id="${column}"]`);
		return (
			(await cell.count()) > 0 &&
			cell.first().evaluate((el) => {
				const r = el.getBoundingClientRect();
				const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
				return top !== null && el.contains(top);
			})
		);
	};
	const reveal = async (row: string, column: string) => {
		const cell = main.locator(`[row-id="${row}"] [col-id="${column}"]`);
		if (!(await inView(row, column))) {
			await main.locator(`[row-id="${row}"] [col-id="name"]`).first().click();
			for (let i = 0; i < 200 && !(await inView(row, column)); i++) {
				await page.keyboard.press("ArrowRight");
			}
		}
		return cell.first();
	};
	const read = async (row: string, column: string) => {
		const cell = await reveal(row, column);
		await expect(cell).toContainText(/\d/);
		return (await cell.innerText()).trim();
	};
	const sidebarType = async (type: string) => {
		await page
			.getByRole("navigation", { name: "Projects" })
			.getByRole("link", { name: new RegExp(`^${type}\\b`) })
			.first()
			.click();
		await expect(main.getByRole("heading", { name: type, level: 1 })).toBeVisible();
	};

	async function outputsOnly(shot?: string) {
		await main.getByRole("button", { name: /^Columns/ }).click();
		const only = page.getByRole("button", { name: "Outputs only" });
		if (shot !== undefined) {
			await w.shot(shot, only);
		}
		await only.click();
		await page.keyboard.press("Escape");
	}

	// 1. Create the project
	w.step(
		"Create the project",
		"**Projects → New project.** Name: `Quickstart 3`. Press Enter.",
	);
	await page.goto(new URL("/projects", page.url()).href);
	const newProject = banner.getByRole("button", { name: "New project" });
	await expect(newProject).toBeVisible();
	await w.shot("01-projects", newProject);
	await newProject.click();
	const projectDialog = page.getByRole("dialog", { name: "New project" });
	await projectDialog.getByLabel("Name").fill(PROJECT);
	await projectDialog.getByLabel("Name").press("Enter");
	await expect(main.getByRole("heading", { name: PROJECT, level: 1 })).toBeVisible();

	// 2. Create the network
	w.step(
		"Create the network with the time axis from the CSV",
		"**New network.** Name: `Seville data centre`, Framework: PyPSA. Under **Time axis**, choose **Upload CSV** and pick `example_3_solar.csv`; it reads 8,760 timesteps. Click **Create network**.",
	);
	await banner.getByRole("button", { name: "New network" }).click();
	const networkDialog = page.getByRole("dialog", { name: "New network" });
	await networkDialog.getByLabel("Name").fill(NETWORK);
	const axis = networkDialog.getByRole("group", { name: "Time axis" });
	await axis.getByRole("tab", { name: "Upload CSV" }).click();
	await axis.getByLabel("Timestep labels").setInputFiles(SOLAR_CSV);
	await expect(axis.getByRole("status")).toContainText("8,760 timesteps");
	const create = networkDialog.getByRole("button", { name: "Create network" });
	await w.shot("02-time-axis-from-csv", axis.getByRole("status"));
	await w.finding(
		"unfiled-5",
		"Create network is off screen after a CSV time axis is read",
		async () =>
			create.evaluate((el) => {
				el.scrollIntoView({ block: "nearest" });
				const r = el.getBoundingClientRect();
				return r.bottom > window.innerHeight || r.top < 0;
			}),
	);
	await create.scrollIntoViewIfNeeded();
	await w.finding(
		"#1785",
		"A toast covers the buttons at the foot of a dialog or sheet",
		async () => {
			const toast = page.getByText(`Created ${PROJECT}.`);
			const a = await toast.boundingBox();
			const b = await create.boundingBox();
			return a !== null && b !== null && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
		},
	);
	await w.shot("03-create-network", create);
	await create.click();
	await expect(heading).toBeVisible();
	await w.shot("04-network", main.getByText(/8,760/).first());

	// 3. Add the carriers
	w.step(
		"Add the carriers",
		"**Add component → Carrier.** Names `grid`, `solar` and `battery`, using **Add another name**. Click **Add 3 carriers to draft**.",
	);
	let sheet = await openAdd("Carrier", "05-add-component-menu");
	await textbox(sheet, "Name").fill("grid");
	await sheet.getByRole("button", { name: "Add another name" }).click();
	await textbox(sheet, "Name 2").fill("solar");
	await sheet.getByRole("button", { name: "Add another name" }).click();
	await textbox(sheet, "Name 3").fill("battery");
	const addCarriers = sheet.getByRole("button", { name: /^Add 3 .* to draft$/ });
	await w.shot("06-add-carriers", addCarriers);
	await addCarriers.click();
	await expect(sheet).toBeHidden();
	await w.finding(
		"unfiled-14",
		"Add component leaves the network page for that type's grid",
		async () => {
			const addCarrier = main.getByRole("button", { name: "Add carrier", exact: true });
			await expect(heading.or(addCarrier).first()).toBeVisible();
			return !(await heading.isVisible());
		},
	);

	// 4. Add the bus, the load and the grid supply
	w.step(
		"Add the bus, the load and the grid supply",
		"**Add component** a Bus `seville`; a Load `demand` on `seville` with P Set 100 MW; and a Generator `grid` on `seville`, carrier `grid`, with P Nom 100 MW and Marginal Cost 120.",
	);
	sheet = await openAdd("Bus");
	await textbox(sheet, "Name").fill("seville");
	await addToDraft(sheet);
	sheet = await openAdd("Load");
	await textbox(sheet, "Name").fill("demand");
	await pick(sheet, "Bus", "seville");
	await textbox(sheet, "P Set").fill("100");
	await w.shot("07-add-load", textbox(sheet, "P Set"));
	await addToDraft(sheet);
	sheet = await openAdd("Generator");
	await textbox(sheet, "Name").fill("grid");
	await pick(sheet, "Bus", "seville");
	await pick(sheet, "Carrier", "grid");
	await textbox(sheet, "P Nom").fill("100");
	await textbox(sheet, "Marginal Cost").fill("120");
	await w.shot("08-add-grid", textbox(sheet, "Marginal Cost"));
	await w.finding(
		"#1711",
		"A long unit is cut off in the Add sheet: Marginal Cost Quadratic reads currency/MW…",
		async () =>
			textbox(sheet, "Marginal Cost Quadratic")
				.locator("xpath=..")
				.evaluate((el) =>
					[...el.querySelectorAll("*")].some((e) => e.scrollWidth > e.clientWidth),
				),
	);
	await addToDraft(sheet);

	// 5. Add solar with the cost calculator
	w.step(
		"Add solar with the cost calculator",
		"**Add component → Generator.** Name `solar`, Bus `seville`, Carrier `solar`; tick **P Nom Extendable**. Click the calculator in **Capital Cost** and enter an overnight cost of 400 per kW, a discount rate of 0.05 and a lifetime of 25 years. Click **Use**.",
	);
	sheet = await openAdd("Generator");
	await textbox(sheet, "Name").fill("solar");
	await pick(sheet, "Bus", "seville");
	await pick(sheet, "Carrier", "solar");
	await tick(sheet, "P Nom Extendable");
	let panel = await calculate(sheet, "400", "09-solar-cost-calculator");
	await w.finding(
		"unfiled-28",
		"The cost calculator takes the discount rate in %, the Discount Rate field in per unit",
		async () => /%/.test(await panel.getByRole("textbox", { name: /Discount rate/ }).locator("..").innerText()),
	);
	await w.finding(
		"default-nan",
		"Overnight Cost and Discount Rate show default NaN in the Add sheet",
		async () => (await sheet.innerText()).includes("NaN") ||
			(await sheet.locator("input[placeholder*='NaN']").count()) > 0,
	);
	await panel.getByRole("button", { name: "Use", exact: true }).click();
	const capital = textbox(sheet, "Capital Cost");
	await expect(capital).not.toHaveValue("");
	await w.shot("10-solar-capital-cost", capital);
	const solarWritten = Number(await capital.inputValue());
	await w.finding(
		"unfiled-8",
		"The cost calculator rounds what it writes (28381 for 28,380.98)",
		async () => Math.abs(solarWritten - SOLAR_COST) > 1e-6,
	);
	w.result("Solar Capital Cost written", String(solarWritten), SOLAR_COST, 1e-9);
	await addToDraft(sheet);

	// 6. Add the battery
	w.step(
		"Add the battery",
		"**Add component → StorageUnit.** Name `battery`, Bus `seville`, Carrier `battery`, with the values in the table. In the Capital Cost calculator, enter the inverter, click **Add a part** for the storage, and click **Use**.",
	);
	sheet = await openAdd("StorageUnit");
	await textbox(sheet, "Name").fill("battery");
	await pick(sheet, "Bus", "seville");
	await pick(sheet, "Carrier", "battery");
	await tick(sheet, "P Nom Extendable");
	await textbox(sheet, "Max Hours").fill("4");
	await textbox(sheet, "Efficiency Store").fill(EFFICIENCY);
	await textbox(sheet, "Efficiency Dispatch").fill(EFFICIENCY);
	panel = await calculate(sheet, "170");
	const addPart = panel.getByRole("button", { name: "Add a part" });
	await w.finding(
		"#1795",
		"A capital cost with several parts cannot be entered: the calculator takes one overnight cost and one lifetime",
		async () => (await addPart.count()) === 0,
	);
	await addPart.click();
	const storage = panel.getByRole("group", { name: "Part 2" });
	await storage.getByLabel("Overnight cost", { exact: true }).fill("150");
	await storage.getByRole("button", { name: "kWh × Max Hours", exact: true }).click();
	await storage.getByLabel("Lifetime", { exact: true }).fill("25");
	const breakdown = panel.getByRole("list", { name: "Breakdown" });
	await expect(breakdown).toContainText("Part 2: Annual cost");
	await breakdown.locator("li").last().scrollIntoViewIfNeeded();
	await w.shot("11-battery-cost-calculator", panel.getByRole("button", { name: "Use", exact: true }));
	await panel.getByRole("button", { name: "Use", exact: true }).click();
	await expect(textbox(sheet, "Capital Cost")).not.toHaveValue("");
	const batteryWritten = Number(await textbox(sheet, "Capital Cost").inputValue());
	w.result("Battery Capital Cost written", String(batteryWritten), BATTERY_COST, 1e-9);
	await w.shot("12-add-battery", sheet.getByRole("button", { name: "Add to draft" }));
	await addToDraft(sheet);

	// 7. Save the draft
	w.step(
		"Save the components",
		"The draft holds 8 changes. Click **Save version…**, give it the title `Components`, and click **Save version**.",
	);
	await sidebarType("Generator").catch(() => {});
	await w.finding(
		"#1095",
		"Add series is disabled for a component that is only in the draft",
		async () => {
			await reveal("solar", "p_max_pu");
			return main
				.getByRole("button", { name: "Add series for p_max_pu of solar" })
				.isDisabled();
		},
	);
	await toNetworkPage();
	const draft = page.getByRole("region", { name: "Draft" });
	await expect(draft).toContainText("8");
	await w.finding(
		"unfiled-16",
		"The network page and the sidebar ignore the draft: counts of 0 with unsaved changes",
		async () => main.getByText("No components yet.").isVisible(),
	);
	await w.finding(
		"#1712",
		"History shows a raw request id (request urn:uuid:…) under a version with no description",
		async () => /urn:uuid:/.test(await main.getByRole("region", { name: "History" }).innerText()),
	);
	const saveButton = draft.getByRole("button", { name: "Save version…" });
	await w.shot("13-draft", saveButton);
	await saveButton.click();
	const saveDialog = page.getByRole("dialog", { name: "Save a new version" });
	await saveDialog.getByRole("textbox", { name: "Title" }).fill("Components");
	await saveDialog.getByRole("button", { name: "Save version" }).click();
	await expect(saveDialog).toBeHidden();
	await expect(draft).toBeHidden();

	// 8. Load the solar availability series
	w.step(
		"Load the solar availability series",
		"Open **Generator** and scroll right to **P Max Pu**. On the `solar` row, click **Add series**, then **Load from CSV**. Choose `example_3_solar.csv`, keep `solar` as the value column, and click **Load 8,760 values**.",
	);
	await sidebarType("Generator");
	await reveal("solar", "p_max_pu");
	const addSeries = main.getByRole("button", { name: "Add series for p_max_pu of solar" });
	await expect(addSeries).toBeEnabled();
	await w.shot("14-add-series", addSeries);
	await addSeries.click();
	const seriesSheet = page.getByRole("dialog").filter({ hasText: "Load from CSV" }).last();
	const loadFromCsv = seriesSheet.getByRole("button", { name: "Load from CSV" });
	await expect(loadFromCsv).toBeInViewport({ ratio: 1 });
	await w.shot("15-series-sheet", loadFromCsv);
	await loadFromCsv.click();
	const loadDialog = page.getByRole("dialog", { name: "Load p_max_pu for solar" });
	await loadDialog.locator("#load-series-file").setInputFiles(SOLAR_CSV);
	const load = loadDialog.getByRole("button", { name: "Load 8,760 values" });
	await expect(load).toBeEnabled({ timeout: 30_000 });
	await w.shot("16-load-series-csv", load);
	await w.finding(
		"#1780",
		"The series chart labels days in US order (1/2 for 2 January)",
		async () => {
			throw new Error("The chart's axis is drawn on a canvas; judge it from the shot.");
		},
	);
	await load.click();
	await expect(loadDialog).toBeHidden({ timeout: 60_000 });
	await expect(seriesSheet.getByText(/0\.2215/).first()).toBeVisible({ timeout: 30_000 });
	await w.shot("17-series-loaded", seriesSheet.getByText(/0\.2215/).first());
	await seriesSheet.getByRole("button", { name: "Done" }).click();
	await expect(seriesSheet).toBeHidden();
	const seriesDraft = page.getByRole("region", { name: /draft/i });
	await toNetworkPage();
	const history = main.getByRole("region", { name: "History" });
	await expect(history).toContainText("Components");

	if ((await seriesDraft.count()) > 0) {
		const saveSeries = seriesDraft.getByRole("button", { name: /^Save/ }).first();
		await saveSeries.click();
		const dialog = page.getByRole("dialog", { name: /Save/ });
		await dialog.getByRole("textbox", { name: "Title" }).fill("Solar availability");
		await dialog.getByRole("button", { name: /^Save/ }).click();
		await expect(dialog).toBeHidden({ timeout: 60_000 });
	}

	// 9. Run
	w.step(
		"Run",
		"Click **Run…** in the header. Keep the defaults: Method **Optimize**, Solver **highs** and Algorithm **Default**. Click **Run**, then the **Running** link, and wait until the run succeeds.",
		{ clip: true },
	);
	await toNetworkPage();
	const runButton = banner.getByRole("button", { name: "Run…" });
	await w.shot("18-run-button", runButton);
	await runButton.click();
	const runDialog = page.getByRole("alertdialog", { name: `Run ${NETWORK}?` });
	const go = runDialog.getByRole("button", { name: "Run", exact: true });
	await expect(go).toBeEnabled();
	await w.finding(
		"unfiled-33",
		"The run dialog says The solver linopy hands the model to",
		async () => (await runDialog.innerText()).includes("linopy"),
	);
	await w.shot("19-run-dialog", go);
	await go.click();
	await page.getByRole("link", { name: /^(Queued|Running)/ }).click();
	await expect(banner.getByText(/^(Succeeded|Failed)/).first()).toBeVisible({
		timeout: 600_000,
	});
	await expect(banner.getByText(/^Succeeded/).first()).toBeVisible();
	const objective = main.getByRole("region", { name: "Objective" });
	await expect(objective).toContainText(/\d/);
	await w.shot("20-run-succeeded", objective);
	const objectiveText = (await objective.innerText()).match(/-?[\d,]+(\.\d+)?/g)?.at(-1);
	w.result("Objective", objectiveText ?? "", 41292841.86, 1e-9);

	// 10. Read the sizes
	w.step(
		"Read the sizes",
		"From the run page, open **Components**. On **Generator**, click **Columns → Outputs only**: P Nom Opt for `solar` is the solar size. Do the same on **StorageUnit** for the battery's power.",
	);
	await main.getByRole("link", { name: "Components", exact: true }).click();
	await sidebarType("Generator");
	await expect(main.locator('[row-id="solar"]').first()).toBeVisible();
	await w.finding(
		"#1713",
		"With Results on, the component grid's default columns show no output",
		async () =>
			(await main.locator('[col-id="p_nom_opt"]').count()) === 0 &&
			(await main.locator('[col-id="p"]').count()) === 0,
	);
	await w.shot("21-results-grid", main.getByRole("button", { name: /^Columns/ }));
	await outputsOnly("22-outputs-only");
	await w.finding(
		"#1713",
		"Dispatch P is off screen at 1440 px even with Columns → Outputs only",
		async () => !(await inView("grid", "p")),
	);
	w.result("Solar P Nom Opt", await read("solar", "p_nom_opt"), 709.685014, 1e-6);
	await w.shot("23-solar-capacity", main.locator('[row-id="solar"] [col-id="p_nom_opt"]').first());
	await sidebarType("StorageUnit");
	await outputsOnly();
	w.result("Battery P Nom Opt", await read("battery", "p_nom_opt"), 342.58008, 1e-6);
	await w.shot("24-battery-capacity", main.locator('[row-id="battery"] [col-id="p_nom_opt"]').first());

	// 11. Average cost
	w.step(
		"Work out the average cost",
		"On the network page, click **Open statistics**, then **Add custom statistic**. Name `average_cost`, Unit `currency/MWh`, Expression `objective() / sum(withdrawal(Load))`. Click **Save**.",
	);
	await toNetworkPage();
	await main.getByRole("link", { name: "Open statistics" }).click();
	const addStatistic = main.getByRole("button", { name: "Add custom statistic" });
	await expect(addStatistic).toBeVisible({ timeout: 30_000 });
	const builtIn = main.getByRole("region", { name: "Built-in statistics" });
	await expect(builtIn.getByRole("table").or(builtIn.getByRole("grid")).first()).toBeVisible({ timeout: 60_000 });
	await w.finding(
		"#2104",
		"Built-in statistics cut off their headers and put Opex past the right edge at 1440 px",
		async () =>
			/optimal_capacity|\bsupply\b/.test(await builtIn.innerText()) ||
			(await builtIn.getByRole("grid").first().evaluate((el) =>
				[...el.querySelectorAll("*")].some(
					(e) => getComputedStyle(e).overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1,
				),
			)),
	);
	await w.finding(
		"#2370",
		"Built-in statistics cut off their values at 1440 px",
		async () =>
			builtIn.evaluate((el) =>
				[...el.querySelectorAll('[role="gridcell"], [role="gridcell"] *')].some(
					(e) => e.scrollWidth > e.clientWidth + 1,
				),
			),
	);
	const measure = async (component: string, name: string) => {
		const id = await builtIn
			.getByRole("gridcell", { name: component, exact: true })
			.locator("xpath=ancestor-or-self::*[@row-id][1]")
			.getAttribute("row-id");
		const cell = builtIn.locator(`[row-id="${id}"] [col-id="measure:${name}"]`).first();
		if ((await cell.count()) === 0) {
			await builtIn.getByRole("gridcell", { name: component, exact: true }).click();
			for (let i = 0; i < 20 && (await cell.count()) === 0; i++) {
				await page.keyboard.press("ArrowRight");
			}
		}
		await expect(cell).toContainText(/\d/);
		const header = await builtIn.locator(`.ag-header-cell[col-id="measure:${name}"]`).first().innerText();
		const unit = (header.trim().split("\n").at(-1) ?? "").split(" · ")[0];
		return `${(await cell.innerText()).trim()} ${unit}`;
	};
	w.result("Grid energy (GWh)", await measure("grid", "supply"), 20.29143, 1e-6);
	// Curtailed solar is free, so the solar dispatch is not unique: only the objective, the
	// sizes and the grid energy are. PyPSA's default simplex gives 906.6358 GWh.
	const solarEnergy = await measure("solar", "supply");
	await w.finding(
		"#2369",
		"Solar energy differs from PyPSA's 906.6358 GWh at the same objective",
		async () => Math.abs(Number(solarEnergy.replaceAll(",", "").match(/-?\d+(\.\d+)?/)?.[0]) - 906.6358) > 1e-3,
	);
	await w.shot("25-statistics", addStatistic);
	const solarCapex = await measure("solar", "capex");
	const batteryCapex = await measure("battery", "capex");
	const gridOpex = await measure("grid", "opex");
	await builtIn.getByRole("grid").first().hover();
	await page.mouse.wheel(800, 0);
	await w.shot("26-statistics-costs", builtIn.locator('[col-id="measure:capex"]').first());
	w.result("Solar capex", solarCapex, 20141558.26, 1e-5);
	w.result("Battery capex", batteryCapex, 18716311.84, 1e-5);
	w.result("Grid opex", gridOpex, 2434971.72, 1e-5);
	const statPanel = page.getByRole("dialog", { name: "Add custom statistic" });
	await expect(async () => {
		if (!(await statPanel.isVisible())) {
			await addStatistic.click();
		}
		await expect(statPanel).toBeVisible({ timeout: 2_000 });
	}).toPass({ timeout: 30_000 });
	await statPanel.getByRole("textbox", { name: "Name" }).fill("average_cost");
	await statPanel.getByRole("textbox", { name: "Unit (optional)" }).fill("currency/MWh");
	await statPanel.getByLabel("Expression").fill("objective() / sum(withdrawal(Load))");
	await w.finding(
		"#1779",
		"Escape inside an editor closes the whole sheet or panel, not just the editor",
		async () => {
			await statPanel.getByLabel("Expression").press("Escape");
			// A sheet that closes fades out; wait for that before asking.
			await page.evaluate(() =>
				Promise.all(
					document
						.getAnimations()
						.filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
						.map((a) => a.finished.catch(() => {})),
				),
			);
			const hidden = !(await statPanel.isVisible());
			const keep = page.getByRole("button", { name: "Keep editing" });
			if (await keep.isVisible()) {
				await keep.click();
				await expect(keep).toBeHidden();
			}
			return hidden;
		},
	);
	if (!(await statPanel.isVisible())) {
		await addStatistic.click();
		await statPanel.getByRole("textbox", { name: "Name" }).fill("average_cost");
		await statPanel.getByRole("textbox", { name: "Unit (optional)" }).fill("currency/MWh");
		await statPanel.getByLabel("Expression").fill("objective() / sum(withdrawal(Load))");
	}
	await statPanel.getByRole("heading", { name: "Add custom statistic" }).click();
	const previewed = statPanel.getByRole("region", { name: "Value" }).locator("p").filter({ hasText: /\d\.\d/ }).last();
	await expect(previewed).toBeVisible({ timeout: 60_000 });
	const save = statPanel.getByRole("button", { name: "Save" });
	await w.shot("27-average-cost", save);
	await save.click();
	await expect(statPanel).toBeHidden({ timeout: 60_000 });
	const custom = main.getByRole("region", { name: "average_cost" });
	const costCell = custom.locator("p").filter({ hasText: /\d\.\d/ }).last();
	await expect(costCell).toBeVisible({ timeout: 60_000 });
	w.result("Average cost", await costCell.innerText(), 47.137947, 1e-6);
	await w.shot("28-custom-statistics", costCell);

	// 12. Grid use and the battery
	w.step(
		"See when the grid is used and how the battery runs",
		"In **Generator**, with **Outputs only**, click the series chip in the `grid` row's **P** column: grid supply comes in winter. In **StorageUnit**, open **State Of Charge** the same way: the battery fills each day and empties each night.",
	);
	await sidebarType("Generator");
	await outputsOnly();
	await reveal("grid", "p");
	const gridChip = main.locator('[row-id="grid"] [col-id="p"]').first().getByRole("button").first();
	await w.shot("29-grid-dispatch-chip", gridChip);
	await gridChip.click();
	const dispatch = page.getByRole("dialog").last();
	await expect(dispatch).toContainText(/mean|Mean/i, { timeout: 30_000 });
	await w.shot("30-grid-dispatch", dispatch);
	const mean = async (sheet: Locator) =>
		(await sheet.getByText("Mean", { exact: true }).locator("xpath=..").innerText()).replace("Mean", "");
	const max = async (sheet: Locator) =>
		(await sheet.getByText("Max", { exact: true }).locator("xpath=..").innerText()).replace("Max", "");
	w.result("Grid mean dispatch (MW)", await mean(dispatch), 20291.43 / 8760, 1e-6);
	await w.finding(
		"unfiled-32",
		"The series table prints full float precision while grids round",
		async () => /\d\.\d{12,}/.test(await dispatch.innerText()),
	);
	await dispatch.getByRole("button", { name: "Done" }).click().catch(() => page.keyboard.press("Escape"));
	await sidebarType("StorageUnit");
	await outputsOnly();
	await reveal("battery", "state_of_charge");
	const socChip = main.locator('[row-id="battery"] [col-id="state_of_charge"]').first().getByRole("button").first();
	await socChip.click();
	const soc = page.getByRole("dialog").last();
	await expect(soc).toContainText(/mean|Mean/i, { timeout: 30_000 });
	await w.shot("31-battery-state-of-charge", soc);
	w.result("Battery state of charge, most (MWh)", await max(soc), 342.58008 * 4, 1e-6);
	await w.finding(
		"#1801",
		"No energy balance chart: dispatch is one attribute at a time",
		async () => (await page.getByText(/energy balance/i).count()) === 0,
	);
	await soc.getByRole("button", { name: "Done" }).click();
	await expect(soc).toBeHidden();
	await w.finding(
		"unfiled-18",
		"Output series (dispatch, state of charge) are not in the Series page's Attribute list",
		async () => {
			await banner.getByRole("link", { name: "Edit series" }).or(banner.getByRole("button", { name: "Edit series" })).first().click();
			const attribute = main.getByRole("combobox", { name: "Attribute" });
			await attribute.click();
			await expect(page.getByRole("option").first()).toBeVisible();
			const options = await page.getByRole("option").allInnerTexts();
			await w.shot("32-series-attributes", page.getByRole("listbox").first());
			await page.keyboard.press("Escape");
			return !options.some((text) => text.includes("state_of_charge") && text.includes("output"));
		},
	);
	await toNetworkPage();
	await w.finding(
		"#2106",
		"Saving a custom statistic adds a version titled replace derived values",
		async () => /replace derived values/.test(await history.innerText()),
	);
	await w.finding(
		"#1659",
		"No export of the whole network to a file",
		async () => {
			await banner.getByRole("button", { name: "Network actions" }).click();
			await expect(page.getByRole("menuitem").first()).toBeVisible();
			const items = await page.getByRole("menuitem").allInnerTexts();
			await w.shot("33-network-actions", page.getByRole("menu").first());
			await page.keyboard.press("Escape");
			return !items.some((text) => /export|download/i.test(text));
		},
	);
}
