import type { Locator } from "@playwright/test";
import type { Walk } from "./runner.ts";

const PROJECT = "Quickstart 1";
const NETWORK = "Two-zone market";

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
		const add = main.getByRole("button", { name: "Add component" });
		if (shot === undefined) {
			await add.click();
		} else {
			await add.click();
			const item = page.getByRole("menuitem", { name: type, exact: true });
			await w.shot(shot, item);
			await item.click();
			return page.getByRole("dialog", { name: /^Add / });
		}
		await page.getByRole("menuitem", { name: type, exact: true }).click();
		return page.getByRole("dialog", { name: /^Add / });
	}

	async function addToDraft(sheet: Locator) {
		await sheet.getByRole("button", { name: "Add to draft" }).click();
		await expect(sheet).toBeHidden();
	}

	// 1. Create the project
	w.step(
		"Create the project",
		"**Projects → New project.** Name: `Quickstart 1`. Press Enter.",
	);
	await page.goto(new URL("/projects", page.url()).href);
	const newProject = banner.getByRole("button", { name: "New project" });
	await expect(newProject).toBeVisible();
	await w.shot("01-projects", newProject);
	await newProject.click();
	const projectDialog = page.getByRole("dialog", { name: "New project" });
	await projectDialog.getByLabel("Name").fill(PROJECT);
	await w.shot("02-new-project", projectDialog.getByLabel("Name"));
	await projectDialog.getByLabel("Name").press("Enter");
	await expect(
		main.getByRole("heading", { name: PROJECT, level: 1 }),
	).toBeVisible();

	// 2. Create the network
	w.step(
		"Create the network with one timestep",
		"**New network.** Name: `Two-zone market`, Framework: PyPSA. Under **Time axis**, choose **Define** and make it one hourly step from 1 Jan 2026 00:00, then click **Create network**.",
	);
	await banner.getByRole("button", { name: "New network" }).click();
	const networkDialog = page.getByRole("dialog", { name: "New network" });
	await networkDialog.getByLabel("Name").fill(NETWORK);
	const axis = networkDialog.getByRole("group", { name: "Time axis" });
	await axis.getByRole("tab", { name: "Define" }).click();
	await axis.getByLabel("Starts").fill("2026-01-01T00:00");
	await axis.getByLabel("Length", { exact: true }).fill("1");
	await axis.getByRole("combobox", { name: "Length unit" }).click();
	await page.getByRole("option", { name: "hour", exact: true }).click();
	await expect(axis.getByRole("status")).toHaveText(/^1 step · 2026-01-01 00:00/);
	const create = networkDialog.getByRole("button", { name: "Create network" });
	await w.shot("03-new-network", create);
	await create.click();
	await expect(heading).toBeVisible();

	// 3. Add the buses
	w.step(
		"Add the buses",
		"On the network page, click **Add component → Bus**. Name: `zone_1`. Click **Add to draft**. Do the same for `zone_2`.",
	);
	let sheet = await openAdd("Bus", "04-add-component-menu");
	await sheet.getByRole("textbox", { name: "Name", exact: true }).fill("zone_1");
	await w.shot("05-add-bus", sheet.getByRole("button", { name: "Add to draft" }));
	await addToDraft(sheet);
	await w.finding(
		"add-leaves-network-page",
		"Add to draft leaves the network page",
		async () => !(await heading.isVisible()),
	);
	sheet = await openAdd("Bus");
	await sheet.getByRole("textbox", { name: "Name", exact: true }).fill("zone_2");
	await addToDraft(sheet);

	// 4. Add the loads
	w.step(
		"Add the loads",
		"**Add component → Load**: `load_1` on bus `zone_1` with P Set 500 MW, and `load_2` on `zone_2` with P Set 1500 MW.",
	);
	for (const [name, bus, demand] of [
		["load_1", "zone_1", "500"],
		["load_2", "zone_2", "1500"],
	] as const) {
		sheet = await openAdd("Load");
		await sheet.getByRole("textbox", { name: "Name", exact: true }).fill(name);
		await pick(sheet, "Bus", bus);
		await sheet.getByRole("textbox", { name: "P Set", exact: true }).fill(demand);
		if (name === "load_1") {
			await w.shot("06-add-load", sheet.getByRole("textbox", { name: "P Set", exact: true }));
		}
		await addToDraft(sheet);
	}

	// 5. Add the generators
	w.step(
		"Add the generators",
		"**Add component → Generator**: `gen_1` on `zone_1` and `gen_2` on `zone_2`, each with P Nom 2000 MW. Marginal Cost is 10 and 13, and Marginal Cost Quadratic is 0.005 and 0.01.",
	);
	for (const [name, bus, linear, quadratic] of [
		["gen_1", "zone_1", "10", "0.005"],
		["gen_2", "zone_2", "13", "0.01"],
	] as const) {
		sheet = await openAdd("Generator");
		await sheet.getByRole("textbox", { name: "Name", exact: true }).fill(name);
		await pick(sheet, "Bus", bus);
		await sheet.getByRole("textbox", { name: "P Nom", exact: true }).fill("2000");
		await sheet
			.getByRole("textbox", { name: "Marginal Cost", exact: true })
			.fill(linear);
		const quadraticBox = sheet.getByRole("textbox", {
			name: "Marginal Cost Quadratic",
			exact: true,
		});
		if (name === "gen_1") {
			await w.finding(
				"#1710",
				"Marginal Cost Quadratic is under Show all fields",
				async () => (await quadraticBox.count()) === 0,
			);
		}
		const showAll = sheet.getByRole("button", { name: /^Show all \d+ fields$/ });
		if ((await quadraticBox.count()) === 0 && (await showAll.count()) > 0) {
			await showAll.click();
		}
		await quadraticBox.fill(quadratic);
		const quadraticUnit = sheet
			.getByRole("group")
			.filter({
				has: page.getByRole("textbox", {
					name: "Marginal Cost Quadratic",
					exact: true,
				}),
			})
			.last()
			.getByRole("group")
			.last();
		if (name === "gen_1") {
			await quadraticBox.scrollIntoViewIfNeeded();
			await w.shot("07-add-generator", quadraticBox);
			await w.finding(
				"quadratic-unit",
				"Marginal Cost Quadratic's unit reads currency/MWh",
				async () => (await quadraticUnit.innerText()).trim() === "currency/MWh",
			);
			await w.finding(
				"#1711",
				"A long unit is cut off in the add sheet: Marginal Cost Quadratic reads currency/MW…",
				async () =>
					quadraticUnit.evaluate((el) =>
						[el, ...el.querySelectorAll("*")].some(
							(e) => e.scrollWidth > e.clientWidth,
						),
					),
			);
		}
		await addToDraft(sheet);
	}

	// 6. Add the line
	w.step(
		"Add the line",
		"**Add component → Line**: `line_1` from `zone_1` to `zone_2`, with X 0.01 Ohm and S Nom 400 MVA.",
	);
	sheet = await openAdd("Line");
	await sheet.getByRole("textbox", { name: "Name", exact: true }).fill("line_1");
	await pick(sheet, "Bus0", "zone_1");
	await pick(sheet, "Bus1", "zone_2");
	await sheet.getByRole("textbox", { name: "X", exact: true }).fill("0.01");
	await sheet.getByRole("textbox", { name: "S Nom", exact: true }).fill("400");
	await w.shot("08-add-line", sheet.getByRole("button", { name: "Add to draft" }));
	await addToDraft(sheet);

	// 7. Save the draft
	w.step(
		"Save the draft",
		"The draft bar shows 7 unsaved changes. Click **Save version…**, give it the title `Quickstart 1: two-zone market`, and click **Save version**.",
	);
	await toNetworkPage();
	const draft = page.getByRole("region", { name: "Draft" });
	await expect(draft).toContainText("7");
	await w.finding(
		"network-page-ignores-draft",
		"The network page says No components yet with a draft of 7 changes",
		async () => main.getByText("No components yet.").isVisible(),
	);
	await w.finding(
		"#1712",
		"History shows a raw request id (request urn:uuid:…) under v1",
		async () => /urn:uuid:/.test(await main.getByRole("region", { name: "History" }).innerText()),
	);
	const saveButton = draft.getByRole("button", { name: "Save version…" });
	await w.shot("09-draft", saveButton);
	await saveButton.click();
	const saveDialog = page.getByRole("dialog", { name: "Save a new version" });
	await saveDialog
		.getByRole("textbox", { name: "Title" })
		.fill("Quickstart 1: two-zone market");
	await saveDialog.getByRole("button", { name: "Save version" }).click();
	await expect(saveDialog).toBeHidden();
	await expect(draft).toBeHidden();

	// 8. Run
	w.step(
		"Run",
		"Click **Run…** in the header, keep the defaults (Method: Optimize, Solver: highs), and click **Run**. Then click the **Running** link to follow the run until it succeeds.",
		{ clip: true },
	);
	await toNetworkPage();
	const runButton = banner.getByRole("button", { name: "Run…" });
	await w.shot("10-run-button", runButton);
	await runButton.click();
	const runDialog = page.getByRole("alertdialog", { name: `Run ${NETWORK}?` });
	const go = runDialog.getByRole("button", { name: "Run", exact: true });
	await expect(go).toBeEnabled();
	const method = runDialog.getByRole("combobox", { name: "Method" });
	await expect(method).toHaveText(/Optimi[sz]e/);
	await w.finding(
		"run-dialog-linopy",
		"The run dialog names linopy",
		async () => (await runDialog.innerText()).includes("linopy"),
	);
	await w.shot("11-run-dialog", go);
	await go.click();
	await page.getByRole("link", { name: /^(Queued|Running)/ }).click();
	await expect(banner.getByText(/^(Succeeded|Failed)/).first()).toBeVisible({
		timeout: 180_000,
	});
	await expect(banner.getByText(/^Succeeded/).first()).toBeVisible();
	const objective = main.getByRole("region", { name: "Objective" });
	await expect(objective).toContainText(/\d/);
	await w.shot("12-run-succeeded", objective);
	// The card shows the value rounded, then in full; the last number is the full one.
	const objectiveText = (await objective.innerText()).match(/-?[\d,]+(\.\d+)?/g)?.at(-1);
	w.result("Objective", objectiveText ?? "", 39450);
	await w.finding(
		"#1778",
		"A run's page is titled with its raw 32-character id",
		async () =>
			/\b[0-9a-f]{32}\b/.test(
				await page.getByRole("navigation", { name: "breadcrumb" }).innerText(),
			),
	);
	await w.finding(
		"run-log-advice",
		"The run log tells a UI user to run n.sanitize() or warns of lines with zero r",
		async () => {
			const text = await page.locator("body").innerText();
			return /sanitize|zero r\b/.test(text);
		},
	);

	// 9. Read the prices, dispatch and flow
	w.step(
		"Read the prices, dispatch and flow",
		"From the run page, open **Components**. On each of Bus, Generator and Line, click **Columns → Outputs only** to see Marginal Price, P, and P0 and P1.",
	);
	await main.getByRole("link", { name: "Components", exact: true }).click();
	await expect(main.locator('[row-id="zone_1"]').first()).toBeVisible();
	// The grid renders a few cells either side of its viewport, and pins its actions over
	// the right edge, so a rendered cell can still be hidden: this asks what is on top at
	// the cell's centre.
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
	// Walking right from the name with the keyboard scrolls the grid as a user's arrow keys do.
	const reveal = async (row: string, column: string) => {
		const cell = main.locator(`[row-id="${row}"] [col-id="${column}"]`);
		if (!(await inView(row, column))) {
			await main.locator(`[row-id="${row}"] [col-id="name"]`).click();
			while (!(await inView(row, column))) {
				await page.keyboard.press("ArrowRight");
			}
		}
		return cell;
	};
	const read = async (row: string, column: string) => {
		const cell = await reveal(row, column);
		await expect(cell).toContainText(/\d/);
		return (await cell.innerText()).trim();
	};
	async function outputsOnly(shot?: string) {
		const columns = main.getByRole("button", { name: /^Columns/ });
		await columns.click();
		const only = page.getByRole("button", { name: "Outputs only" });
		if (shot !== undefined) {
			await w.shot(shot, only);
		}
		await only.click();
		await page.keyboard.press("Escape");
	}
	await w.finding(
		"outputs-off-screen",
		"Output columns sit after every input column, with no way to show only them",
		async () => {
			await main.getByRole("button", { name: /^Columns/ }).click();
			const missing = (await page.getByRole("button", { name: "Outputs only" }).count()) === 0;
			await page.keyboard.press("Escape");
			return missing;
		},
	);
	await outputsOnly("13-outputs-only");
	w.result("zone_1 Marginal Price", await read("zone_1", "marginal_price"), 19.00009, 1e-4);
	w.result("zone_2 Marginal Price", await read("zone_2", "marginal_price"), 35.00011, 1e-4);
	await w.shot("14-bus-prices", main.locator('[row-id="zone_1"] [col-id="marginal_price"]'));
	const sidebarType = async (type: string) => {
		await page
			.getByRole("navigation", { name: "Projects" })
			.getByRole("link", { name: new RegExp(`^${type}\\b`) })
			.first()
			.click();
		await expect(main.getByRole("heading", { name: type, level: 1 })).toBeVisible();
	};
	await sidebarType("Generator");
	await outputsOnly();
	await w.finding(
		"#1713",
		"P, a generator's dispatch, is off screen at 1440 px even with Outputs only",
		async () => !(await inView("gen_1", "p")),
	);
	w.result("gen_1 P", await read("gen_1", "p"), 900, 1e-4);
	w.result("gen_2 P", await read("gen_2", "p"), 1100, 1e-4);
	await w.shot("15-generator-dispatch", main.locator('[row-id="gen_1"] [col-id="p"]'));
	await sidebarType("Line");
	await outputsOnly();
	w.result("line_1 P0", await read("line_1", "p0"), 400, 1e-4);
	await w.shot("16-line-p0", main.locator('[row-id="line_1"] [col-id="p0"]'));
	w.result("line_1 P1", await read("line_1", "p1"), -400, 1e-4);
	await w.shot("17-line-p1", main.locator('[row-id="line_1"] [col-id="p1"]'));

	// 10. Work out the congestion rent
	w.step(
		"Work out the congestion rent",
		"On the network page, click **Open statistics**, then **Add custom statistic**. Name: `congestion_rent`, Unit: `currency`, Expression: the price difference between the zones times the line's flow. The panel previews the value for the run. Click **Save**.",
	);
	await toNetworkPage();
	await main.getByRole("link", { name: "Open statistics" }).click();
	const addStatistic = main.getByRole("button", { name: "Add custom statistic" });
	await expect(addStatistic).toBeVisible({ timeout: 30_000 });
	const builtIn = main.getByRole("region", { name: "Built-in statistics" });
	await expect(builtIn.getByRole("table").or(builtIn.getByRole("grid")).first()).toBeVisible({ timeout: 30_000 });
	await w.finding(
		"statistics-attribute-headings",
		"Built-in statistics use attribute names (optimal_capacity, supply) as headings",
		async () => /optimal_capacity|\bsupply\b/.test(await builtIn.innerText()),
	);
	await w.finding(
		"#1714",
		"No built-in congestion rent statistic",
		async () => !/congestion/i.test(await builtIn.innerText()),
	);
	await w.finding(
		"#2104",
		"Built-in statistics cut off their headers and put columns past the right edge at 1440 px",
		async () =>
			builtIn.evaluate((el) =>
				[...el.querySelectorAll(".ag-body-horizontal-scroll-viewport, .ag-header-cell-text")].some(
					(e) => e.scrollWidth > e.clientWidth,
				),
			),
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
	await w.shot("18-statistics", addStatistic);
	await addStatistic.click();
	const panel = page.getByRole("dialog", { name: "Add custom statistic" });
	await panel.getByRole("textbox", { name: "Name" }).fill("congestion_rent");
	await panel.getByRole("textbox", { name: "Unit (optional)" }).fill("currency");
	await panel
		.getByLabel("Expression")
		.fill(
			'(Bus["zone_2"].marginal_price - Bus["zone_1"].marginal_price) * Line["line_1"].p0',
		);
	await panel.getByLabel("Expression").press("Escape");
	await expect(panel).toBeVisible();
	const value = panel.getByRole("region", { name: "Value" });
	const previewed = value.getByRole("gridcell").last();
	await expect(previewed).toContainText(/\d/, { timeout: 30_000 });
	await w.shot("19-preview", previewed);
	const save = panel.getByRole("button", { name: "Save" });
	await w.shot("20-congestion-rent", save);
	await save.click();
	await expect(panel).toBeHidden({ timeout: 30_000 });
	const custom = main.getByRole("region", { name: "Custom statistics" });
	await expect(custom).toContainText("congestion_rent");
	const rentCell = custom.getByRole("gridcell").last();
	await expect(rentCell).toContainText(/\d/, { timeout: 30_000 });
	w.result("Congestion rent", await rentCell.innerText(), 6400.008, 1e-4);
	await w.finding(
		"statistic-unit-rescaled",
		"A custom statistic in currency shows as k currency",
		async () => /k currency/.test(await custom.innerText()),
	);
	await w.shot("21-custom-statistics", rentCell);
}
