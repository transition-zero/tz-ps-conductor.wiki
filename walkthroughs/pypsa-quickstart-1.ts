import type { Locator } from "@playwright/test";
import type { Walk } from "./runner.ts";

const PROJECT = "Quickstart 1";
const NETWORK = "Two-zone market";

export default async function (w: Walk) {
	const { page, expect } = w;
	page.setDefaultTimeout(30_000);
	const takeShot = w.shot.bind(w);
	w.shot = async (name, highlight) => {
		// Scroll-driven fade animations never finish, and the runner waits for them.
		await page.evaluate(() =>
			document
				.getAnimations()
				.filter((a) => !(a.timeline instanceof DocumentTimeline))
				.forEach((a) => a.cancel()),
		);
		await takeShot(name, highlight);
	};
	const main = page.getByRole("main");
	const tabs = main.getByRole("navigation", { name: "Network" });
	const types = main.getByRole("navigation", { name: "Component types" });

	async function openType(plural: string) {
		await types.getByRole("link", { name: new RegExp(`^${plural}\\b`) }).click();
		const grid = main.getByRole("grid", { name: plural });
		await expect(grid).toBeVisible();
		return grid;
	}

	async function openPanel(plural: string, shots?: [string, string]) {
		await openType(plural);
		const more = main.getByRole("button", {
			name: `More ways to add ${plural.toLowerCase()}`,
		});
		await expect(more).toBeEnabled();
		if (shots !== undefined) {
			await w.shot(shots[0], more);
		}
		await more.click();
		const item = page.getByRole("menuitem", { name: "Add in a panel…" });
		if (shots !== undefined) {
			await expect
				.poll(() =>
					item.evaluate((el) => {
						let opacity = 1;
						for (let e: Element | null = el; e !== null; e = e.parentElement) {
							opacity *= Number(getComputedStyle(e).opacity);
						}
						return opacity;
					}),
				)
				.toBe(1);
			await w.shot(shots[1], item);
		}
		await item.click();
		const form = page.getByRole("form", { name: `Add ${plural.toLowerCase()}` });
		await expect(form).toBeVisible();
		return form;
	}

	async function twoNames(form: Locator, first: string, second: string) {
		await form.getByRole("textbox", { name: "Name", exact: true }).fill(first);
		await form.getByRole("button", { name: "Add another name" }).click();
		await form.getByRole("textbox", { name: "Name 2" }).fill(second);
	}

	async function pick(form: Locator, field: string, name: string) {
		await form.getByRole("combobox", { name: field, exact: true }).click();
		await page.getByRole("option", { name, exact: true }).click();
		await expect(form.getByRole("combobox", { name: field, exact: true })).toHaveValue(
			name,
		);
	}

	async function addToDraft(form: Locator, shot?: string) {
		const add = form.getByRole("button", { name: /to draft$/ });
		if (shot !== undefined) {
			await w.shot(shot, add);
		}
		await add.click();
		await expect(form).toBeHidden();
	}

	// 1. Create the project
	w.step(
		"Create the project",
		"Close the welcome dialog with **Go to Home**. On **Home**, click **New project**. Name: `Quickstart 1`. Click **Create project**.",
	);
	const welcome = page.getByRole("dialog", { name: "Welcome to Conductor" });
	await welcome.getByRole("button", { name: "Go to Home" }).click();
	await expect(welcome).toBeHidden();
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
		"Create the network with one timestep",
		"Click **New network**. Name: `Two-zone market`. Under **Time axis**, choose **Define**, start at 1 Jan 2026 00:00 for 1 hour, hourly, then click **Create network**.",
	);
	await main.getByRole("button", { name: "New network", exact: true }).click();
	const networkDialog = page.getByRole("dialog", { name: "New network" });
	await networkDialog.getByLabel("Name").fill(NETWORK);
	const axis = networkDialog.getByRole("group", { name: "Time axis" });
	await axis.getByRole("button", { name: "Define" }).click();
	await axis.getByLabel("Starts").fill("2026-01-01T00:00");
	await axis.getByLabel("Length", { exact: true }).fill("1");
	await axis.getByRole("combobox", { name: "Length unit" }).click();
	await page.getByRole("option", { name: "hour", exact: true }).click();
	await expect(axis.getByRole("status")).toHaveText(/^1 step · 2026-01-01 00:00/);
	const createNetwork = networkDialog.getByRole("button", { name: "Create network" });
	await w.shot("03-new-network", createNetwork);
	await createNetwork.click();
	await expect(main.getByRole("heading", { name: NETWORK, level: 1 })).toBeVisible();

	// 3. Add the buses
	w.step(
		"Add the buses",
		"Open **Components → Buses**, then **Add bus ▾ → Add in a panel…**. Name: `zone_1`. Click **Add another name**, which suggests `zone_2`, then **Add 2 buses to draft**.",
	);
	await tabs.getByRole("link", { name: "Components" }).click();
	let form = await openPanel("Buses", ["04-add-menu", "05-add-in-panel"]);
	await twoNames(form, "zone_1", "zone_2");
	await addToDraft(form, "06-add-buses");

	// 4. Add the loads
	w.step(
		"Add the loads",
		"Open **Loads** and add `load_1` and `load_2` in a panel. Click **Separate values** beside Bus and beside Demand to give each load its own bus and demand.",
	);
	form = await openPanel("Loads");
	await twoNames(form, "load_1", "load_2");
	await form.getByRole("button", { name: "Separate values for Bus" }).click();
	await pick(form, "Bus for load_1", "zone_1");
	await pick(form, "Bus for load_2", "zone_2");
	await form.getByRole("button", { name: "Separate values for Demand" }).click();
	await form.getByRole("textbox", { name: "Demand for load_1" }).fill("500");
	await form.getByRole("textbox", { name: "Demand for load_2" }).fill("1500");
	await addToDraft(form, "07-add-loads");

	// 5. Add the generators
	w.step(
		"Add the generators",
		"Open **Generators** and add `gen_1` and `gen_2` in a panel, each with p_nom 2000 MW. Give each its own bus, marginal cost and quadratic marginal cost.",
	);
	form = await openPanel("Generators");
	await twoNames(form, "gen_1", "gen_2");
	await form.getByRole("button", { name: "Separate values for Bus" }).click();
	await pick(form, "Bus for gen_1", "zone_1");
	await pick(form, "Bus for gen_2", "zone_2");
	await form.getByRole("textbox", { name: "p_nom", exact: true }).fill("2000");
	await form.getByRole("button", { name: "Separate values for Marginal cost" }).click();
	await form.getByRole("textbox", { name: "Marginal cost for gen_1" }).fill("10");
	await form.getByRole("textbox", { name: "Marginal cost for gen_2" }).fill("13");
	const quadraticSingle = form.getByRole("textbox", {
		name: "marginal_cost_quadratic",
		exact: true,
	});
	await w.finding(
		"#1710",
		"Marginal Cost Quadratic is under Show all fields",
		async () => !(await quadraticSingle.isVisible()),
	);
	const quadraticGroup = form.getByRole("region", { name: "Costs" });
	const quadraticUnit = quadraticGroup.getByText(/^currency\/MW/).last();
	await w.finding(
		"quadratic-unit",
		"Marginal Cost Quadratic's unit reads currency/MWh",
		async () => (await quadraticUnit.innerText()).trim() === "currency/MWh",
	);
	await w.finding(
		"#1711",
		"A long unit is cut off in the add panel: Marginal Cost Quadratic reads currency/MW…",
		async () => quadraticUnit.evaluate((el) => el.scrollWidth > el.clientWidth),
	);
	await form
		.getByRole("button", { name: "Separate values for Quadratic marginal cost" })
		.click();
	await form
		.getByRole("textbox", { name: "Quadratic marginal cost for gen_1" })
		.fill("0.005");
	const quadratic2 = form.getByRole("textbox", {
		name: "Quadratic marginal cost for gen_2",
	});
	await quadratic2.fill("0.01");
	await quadratic2.scrollIntoViewIfNeeded();
	await w.shot("08-add-generators", quadratic2);
	await addToDraft(form);

	// 6. Add the line
	w.step(
		"Add the line",
		"Open **Lines** and add `line_1` in a panel, from bus0 `zone_1` to bus1 `zone_2`, with x 0.01 Ohm and s_nom 400 MVA.",
	);
	form = await openPanel("Lines");
	await form.getByRole("textbox", { name: "Name", exact: true }).fill("line_1");
	await pick(form, "bus0", "zone_1");
	await pick(form, "bus1", "zone_2");
	await form.getByRole("textbox", { name: "x", exact: true }).fill("0.01");
	await form.getByRole("textbox", { name: "s_nom", exact: true }).fill("400");
	await addToDraft(form, "09-add-line");

	// 7. Save the draft
	w.step(
		"Save the draft",
		"The header shows a draft of 7 changes. Click **Save version**, give it the title `Quickstart 1: two-zone market`, and click **Save v2**.",
	);
	await expect(page.getByRole("banner")).toContainText("Draft · 7 changes");
	await tabs.getByRole("link", { name: "Overview" }).click();
	await expect(main.getByRole("heading", { name: NETWORK, level: 1 })).toBeVisible();
	await w.finding(
		"#2746",
		"The network's Overview says No buses yet, with 0 of each type, while a draft of 7 changes is open",
		async () => main.getByText("No buses yet.").isVisible(),
	);
	const saveButton = main.getByRole("button", { name: "Save version" });
	await w.shot("10-draft", saveButton);
	await saveButton.click();
	const saveDialog = page.getByRole("dialog", { name: "Save a new version" });
	await saveDialog
		.getByRole("textbox", { name: "Title" })
		.fill("Quickstart 1: two-zone market");
	const saveV2 = saveDialog.getByRole("button", { name: "Save v2" });
	await w.shot("11-save-version", saveV2);
	await saveV2.click();
	await expect(saveDialog).toBeHidden();
	await expect(saveButton).toBeHidden();

	// 8. Solve
	w.step(
		"Solve",
		"Click **Solve** in the header, keep the defaults (Method: Optimize, Solver: HiGHS), and click **Solve**. The Solve page follows the run until it succeeds.",
		{ clip: true },
	);
	const solveButton = main.getByRole("button", { name: "Solve", exact: true });
	await w.shot("12-solve-button", solveButton);
	await solveButton.click();
	const solveDialog = page.getByRole("dialog", { name: `Solve ${NETWORK}?` });
	const go = solveDialog.getByRole("button", { name: "Solve", exact: true });
	await expect(go).toBeEnabled();
	await expect(solveDialog.getByRole("combobox", { name: "Method" })).toHaveText(
		/Optimi[sz]e/,
	);
	await w.finding(
		"run-dialog-linopy",
		"The run dialog names linopy",
		async () => (await solveDialog.innerText()).includes("linopy"),
	);
	await w.shot("13-solve-dialog", go);
	await go.click();
	const run = main.getByRole("region", { name: "Run" });
	await expect(run.getByText(/^(Succeeded|Failed)$/)).toBeVisible({ timeout: 180_000 });
	await expect(run.getByText("Succeeded", { exact: true })).toBeVisible();
	const outcome = run.getByRole("region", { name: "Outcome" });
	await expect(outcome).toContainText(/Objective\s*[\d,]/);
	const viewResults = run.getByRole("link", { name: "View results" });
	await w.shot("14-run-succeeded", outcome);
	const objectiveText = (await outcome.innerText()).match(/Objective\s*(-?[\d,.]+)/)?.[1];
	w.result("Objective", objectiveText ?? "", 39450, 1e-4);
	await w.finding(
		"#1778",
		"A run's page is titled with its raw 32-character id",
		async () => /\b[0-9a-f]{32}\b/.test(await page.getByRole("banner").innerText()),
	);
	const log = run.getByRole("log", { name: "Solver log" });
	await expect(log).toContainText("Optimal");
	await w.finding(
		"run-log-advice",
		"The run log tells a UI user to run n.sanitize() or warns of lines with zero r",
		async () => /sanitize|zero r\b/.test(await log.innerText()),
	);
	await w.finding(
		"#2748",
		"The solver log shows the server's temporary file paths",
		async () => /solve-processes\/|solver-logs\//.test(await log.innerText()),
	);

	// 9. Read the prices, dispatch and flow
	w.step(
		"Read the prices, dispatch and flow",
		"Click **View results**. Components opens with the run's outputs in a **Results** group of columns after the inputs. Read marginal_price on Buses, p on Generators, and p0 and p1 on Lines.",
	);
	await w.shot("15-view-results", viewResults);
	await viewResults.click();
	const buses = main.getByRole("grid", { name: "Buses" });
	await expect(buses).toBeVisible();
	// The grid renders a few cells either side of its viewport and pins columns over its
	// edges, so a rendered cell can still be hidden: this asks what is on top at the
	// cell's centre.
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
			for (let i = 0; i < 60 && !(await inView(row, column)); i++) {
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
	await expect(main.locator('[row-id="zone_1"] [col-id="marginal_price"]')).toContainText(
		/\d/,
	);
	w.result("zone_1 marginal_price", await read("zone_1", "marginal_price"), 19.00009, 1e-4);
	w.result("zone_2 marginal_price", await read("zone_2", "marginal_price"), 35.00011, 1e-4);
	await w.shot(
		"16-bus-prices",
		main.locator('[row-id="zone_1"] [col-id="marginal_price"]'),
	);
	await openType("Generators");
	await expect(main.locator('[row-id="gen_1"] [col-id="name"]')).toBeVisible();
	await w.finding(
		"#2741",
		"Output columns sit after every input column, with no way to show only them: a generator's p is off screen at 1440 px",
		async () => {
			const columns = main.getByRole("button", { name: "Columns" });
			await columns.click();
			const chooser = page.getByRole("dialog", { name: "Columns" });
			await expect(chooser).toBeVisible();
			const noOutputsOnly =
				(await chooser.getByRole("button", { name: "Outputs only" }).count()) === 0;
			await page.keyboard.press("Escape");
			await expect(chooser).toBeHidden();
			return noOutputsOnly && !(await inView("gen_1", "p"));
		},
	);
	w.result("gen_1 p", await read("gen_1", "p"), 900, 1e-4);
	w.result("gen_2 p", await read("gen_2", "p"), 1100, 1e-4);
	await w.shot("17-generator-dispatch", main.locator('[row-id="gen_1"] [col-id="p"]'));
	await openType("Lines");
	await expect(main.locator('[row-id="line_1"] [col-id="name"]')).toBeVisible();
	w.result("line_1 p0", await read("line_1", "p0"), 400, 1e-4);
	w.result("line_1 p1", await read("line_1", "p1"), -400, 1e-4);
	await w.shot("18-line-flow", main.locator('[row-id="line_1"] [col-id="p0"]'));

	// 10. Show the congestion rent
	w.step(
		"Show the congestion rent",
		"Open **Statistics** and, beside **Group by**, choose **Component**. Read congestion_rent on the line_1 row.",
	);
	await tabs.getByRole("link", { name: "Statistics" }).click();
	const groupBy = main.getByRole("group", { name: "Group by" });
	const byComponent = groupBy.getByRole("button", { name: "Component", exact: true });
	await w.shot("19-statistics", byComponent);
	await byComponent.click();
	const stats = main.getByRole("grid", { name: "Built-in statistics" });
	const lineRow = stats.getByRole("row").filter({ hasText: "line_1" });
	const rentCell = lineRow.locator('[col-id="measure:congestion_rent"]');
	await expect(rentCell).toContainText(/\d/);
	await rentCell.scrollIntoViewIfNeeded();
	const rentHeader = stats.locator('.ag-header-cell[col-id="measure:congestion_rent"]');
	const rentShown = (await rentCell.innerText()).trim();
	await w.finding(
		"#1714",
		"No built-in congestion rent statistic",
		async () => (await rentHeader.count()) === 0,
	);
	w.result("Congestion rent", rentShown, 6400.008, 1e-4);
	await w.finding(
		"#2104",
		"A built-in statistic's header is cut off at 1440 px",
		async () =>
			rentHeader.evaluate((el) =>
				[...el.querySelectorAll(".ag-header-cell-text")].some(
					(e) => e.scrollWidth > e.clientWidth,
				),
			),
	);
	await w.finding(
		"#2370",
		"A built-in statistic's value is cut off at 1440 px",
		async () =>
			rentCell.evaluate((el) =>
				[el, ...el.querySelectorAll("*")].some((e) => e.scrollWidth > e.clientWidth + 1),
			),
	);
	await w.finding(
		"statistic-unit-rescaled",
		"A statistic in currency shows as k currency",
		async () => /k currency/.test(rentShown),
	);
	await w.shot("20-congestion-rent", rentCell);

	// 11. Check the results dashboard
	w.step(
		"Check the results dashboard",
		"Open **Visualisation**, then the **Results** dashboard. The Objective card shows 39,450, and the Line loading card shows line_1 at 1, a loading of 100 %, since the line is congested.",
	);
	await tabs.getByRole("link", { name: "Visualisation" }).click();
	await page.getByRole("tab", { name: "Results" }).click();
	await expect(main.getByRole("figure", { name: "Objective" })).toContainText(/\d/);
	const loading = main.getByRole("region", { name: "Line loading" });
	await loading.scrollIntoViewIfNeeded();
	await expect(loading.getByRole("img", { name: "Line loading" })).toBeVisible();
	await expect(loading).toContainText("line_1");
	const loadingShown = (await loading.innerText()).match(/\n([\d.]+)\nline_1\n/)?.[1] ?? "";
	w.result("Peak line loading (fraction)", loadingShown, 1, 1e-4);
	const curtailment = main.getByRole("region", { name: "Curtailment by carrier" });
	await curtailment.scrollIntoViewIfNeeded();
	await expect(curtailment.getByRole("img", { name: "Curtailment by carrier" })).toBeVisible();
	await w.finding(
		"#2747",
		"The run summary calls the unused capacity of dispatchable generators Curtailment (2,000 MWh)",
		async () => /\n2k\n/.test(await curtailment.innerText()),
	);
	await loading.scrollIntoViewIfNeeded();
	await w.shot("21-line-loading", loading);
}
