import type { Locator } from "@playwright/test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Walk } from "./runner.ts";

const PROJECT = "Capacity expansion, three nodes";
const NETWORK = "Australia";
const REGIONS = ["VIC", "SA", "NSW"] as const;
// The inputs are in the folder named as this script: prepare.py makes inputs/ from the
// files in upstream/, as downloaded.
const here = join(dirname(fileURLToPath(import.meta.url)), "pypsa-capacity-expansion-three-nodes");
const input = (name: string) => join(here, "inputs", name);
const upstream = (name: string) => join(here, "upstream", name);

export default async function (w: Walk) {
	const { page, expect } = w;
	page.setDefaultTimeout(30_000);
	// A scroll-driven animation (the scroll areas' edge fade) never finishes, and the
	// runner waits for every animation with a finite end before a shot.
	const shot = w.shot.bind(w);
	w.shot = async (name, highlight) => {
		await page.evaluate(() => {
			const own = Document.prototype.getAnimations;
			document.getAnimations = function () {
				return own.call(this).filter((a) => a.timeline === document.timeline);
			};
		});
		await shot(name, highlight);
	};
	const main = page.getByRole("main");
	const types = main.getByRole("navigation", { name: "Component types" });
	const tabs = (name: string) =>
		page.getByRole("navigation", { name: "Network" }).getByRole("link", { name, exact: true });

	async function choose(scope: Locator, button: string | RegExp, file: string) {
		const chooser = page.waitForEvent("filechooser");
		chooser.catch(() => {});
		await scope.getByRole("button", { name: button }).first().click();
		await (await chooser).setFiles(file);
	}

	async function openType(label: string) {
		await tabs("Components").click();
		await expect(types.getByRole("link", { name: /^Buses\b/ })).toBeVisible();
		await types.getByRole("link", { name: new RegExp(`^${label}\\b`) }).click();
		await expect(main.getByRole("heading", { name: label, level: 1 })).toBeVisible();
	}

	async function importRows(label: string, plural: string, file: string, rows: number, shot?: string) {
		await openType(label);
		await main.getByRole("button", { name: `More ways to add ${plural}` }).click();
		await page.getByRole("menuitem", { name: "Import CSV…" }).click();
		const dialog = page.getByRole("dialog", { name: `Import ${plural}` });
		await choose(dialog, "Choose file", input(file));
		const go = dialog.getByRole("button", { name: `Import ${rows} ${plural}` });
		await expect(go).toBeEnabled();
		if (shot !== undefined) await w.shot(shot, go);
		await go.click();
		await expect(dialog).toBeHidden();
		return dialog;
	}

	async function saveVersion(title: string, shot?: string) {
		const save = page.getByRole("button", { name: "Save version", exact: true });
		await save.click();
		const dialog = page.getByRole("dialog", { name: "Save a new version" });
		await dialog.getByRole("textbox", { name: "Title" }).fill(title);
		const go = dialog.getByRole("button", { name: /^Save v\d+$/ });
		if (shot !== undefined) await w.shot(shot, go);
		await go.click();
		await expect(dialog).toBeHidden({ timeout: 60_000 });
		await expect(save).toBeHidden({ timeout: 60_000 });
	}

	async function solve(shot: string, doneShot: string) {
		await page.getByRole("button", { name: "Solve", exact: true }).click();
		const dialog = page.getByRole("dialog", { name: `Solve ${NETWORK}?` });
		const go = dialog.getByRole("button", { name: "Solve", exact: true });
		await expect(go).toBeEnabled();
		await w.shot(shot, go);
		await go.click();
		await expect(dialog).toBeHidden();
		await expect(main.getByRole("button", { name: /^(Succeeded|Failed)/ }).first()).toBeVisible({
			timeout: 1_200_000,
		});
		await expect(main.getByRole("button", { name: /^Succeeded/ }).first()).toBeVisible();
		const outcome = main.getByRole("region", { name: "Outcome" });
		await expect(outcome).toBeVisible({ timeout: 60_000 });
		const objective = outcome.locator("span[title]").first();
		await expect(objective).toContainText(/\d/);
		await w.shot(doneShot, objective);
		return (await objective.getAttribute("title")) ?? "";
	}

	// The grid renders cells either side of its viewport and pins its actions over the
	// right edge, so this asks what is on top at the cell's centre.
	// A row added in the draft has a generated grid id until it is saved, so a row is found by its name.
	const rowIds = new Map<string, string>();
	const resolve = async (row: string) => {
		const name = main
			.locator('[col-id="name"]')
			.and(main.getByRole("gridcell", { name: new RegExp(`^(Added in your draft )?${row}$`) }))
			.first();
		await expect(name).toBeVisible({ timeout: 60_000 });
		rowIds.set(row, (await name.evaluate((el) => el.closest("[row-id]")?.getAttribute("row-id"))) ?? row);
	};
	const cellOf = (row: string, column: string) =>
		main.locator(`[row-id="${rowIds.get(row) ?? row}"] [col-id="${column}"]`).first();
	const inView = async (row: string, column: string) => {
		const cell = main.locator(`[row-id="${rowIds.get(row) ?? row}"] [col-id="${column}"]`);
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
		await resolve(row);
		if (!(await inView(row, column))) {
			await cellOf(row, "name").click();
			for (let i = 0; i < 80 && !(await inView(row, column)); i++) {
				await page.keyboard.press("ArrowRight");
			}
		}
		return cellOf(row, column);
	};
	const read = async (row: string, column: string) => {
		const cell = await reveal(row, column);
		await expect(cell).toContainText(/\d/, { timeout: 60_000 });
		return (await cell.innerText()).trim();
	};
	async function results(label: string) {
		await openType(label);
	}

	async function statCell(component: string, column: string) {
		const grid = main.getByRole("region", { name: "Built-in statistics" });
		const header = grid.getByRole("columnheader", { name: new RegExp(`^${column}\\b`) });
		await expect(header).toBeVisible();
		const index = await header.getAttribute("aria-colindex");
		const target = grid.getByRole("gridcell", { name: component, exact: true });
		await grid.hover();
		for (let i = 0; i < 30 && (await target.count()) === 0; i++) {
			await page.mouse.wheel(0, 300);
			await target.waitFor({ timeout: 500 }).catch(() => {});
		}
		const row = grid.getByRole("row").filter({ has: page.getByRole("gridcell", { name: component, exact: true }) });
		return row.locator(`[aria-colindex="${index}"]`).first();
	}

	async function customValue(name: string) {
		await tabs("Statistics").click();
		await expect(main.getByRole("heading", { name: "Statistics", level: 1 })).toBeVisible();
		const card = main.getByRole("article", { name });
		await card.scrollIntoViewIfNeeded();
		const value = card.locator("p").first();
		await expect(value).toHaveText(/\d/, { timeout: 60_000 });
		return { card, value: (await value.innerText()).trim() };
	}

	const dual = (name: string) => read(name, "result:dual");

	// 1. Create the project
	w.step("Create the project", "Close the welcome dialog with **Go to Home**. On **Home**, click **New project**. Name: `Capacity expansion, three nodes`. Click **Create project**.");
	await page.goto(new URL("/", page.url()).href);
	await page.getByRole("dialog", { name: "Welcome to Conductor" }).getByRole("button", { name: "Go to Home" }).click();
	const newProject = main.getByRole("button", { name: "New project" });
	await expect(newProject).toBeVisible();
	await newProject.click();
	const projectDialog = page.getByRole("dialog", { name: "New project" });
	await projectDialog.getByLabel("Name").fill(PROJECT);
	const createProject = projectDialog.getByRole("button", { name: "Create project" });
	await w.shot("01-new-project", createProject);
	await createProject.click();
	await expect(main.getByRole("heading", { name: PROJECT })).toBeVisible({ timeout: 30_000 });

	// 2. Create the network
	w.step(
		"Create the network with the time axis from the load file",
		"Click **New network**. Name: `Australia`. Under **Time axis**, choose **Upload CSV**, click **Choose CSV** and pick `australia-p_set-3h.csv`: it reads 2,920 steps. Click **Create network**.",
	);
	await main.getByRole("button", { name: "New network" }).first().click();
	const networkDialog = page.getByRole("dialog", { name: "New network" });
	await networkDialog.getByLabel("Name").fill(NETWORK);
	const axis = networkDialog.getByRole("group", { name: "Time axis" });
	await axis.getByRole("button", { name: "Upload CSV" }).click();
	await choose(axis, "Choose CSV", input("australia-p_set-3h.csv"));
	await expect(axis.getByRole("status")).toContainText("2,920 steps");
	const create = networkDialog.getByRole("button", { name: "Create network" });
	await w.shot("02-new-network", create);
	await create.click();
	await expect(main.getByRole("heading", { name: NETWORK, level: 1 })).toBeVisible({ timeout: 60_000 });
	await w.finding(
		"#2765",
		"The top bar cuts the project name to a few words (Capacity expansion, three …) with room to spare",
		async () =>
			page.getByRole("banner").evaluate((bar) =>
				[...bar.querySelectorAll("*")].some(
					(e) => e.children.length === 0 && /Capacity expansion/.test(e.textContent ?? "") && e.scrollWidth > e.clientWidth + 1,
				),
			),
	);

	// 3. Weightings
	w.step(
		"Weight each timestep 3 hours",
		"In the facts on the **Overview**, click **Weightings** (1 at every snapshot), then **Weight by spacing**. Weightings now read 3 at every snapshot, as upstream sets them.",
	);
	const weightings = main.getByRole("button", { name: /^Weightings/ });
	await w.shot("03-weightings-row", weightings);
	await weightings.click();
	const weightDialog = page.getByRole("dialog", { name: "Edit snapshot weightings" });
	const bySpacing = weightDialog.getByRole("button", { name: "Weight by spacing" }).last();
	await expect(weightDialog.getByText(/differ from the spacing \(3 hours\)/)).toBeVisible();
	await w.shot("04-weight-by-spacing", bySpacing);
	await bySpacing.click();
	await expect(weightDialog).toBeHidden({ timeout: 30_000 });
	await expect(weightings).toContainText("3 at every snapshot");
	await w.finding(
		"#1526",
		"No snapshot weighting: a 3-hour timestep counts as 1 hour, with no field to weight it",
		async () => !/3 at every snapshot/.test(await weightings.innerText()),
	);
	await w.shot("05-weightings", weightings);

	// 4. Stage 1 components
	w.step(
		"Import the stage 1 components",
		"Open **Components**. On each type, open the menu beside **Add …**, choose **Import CSV…**, choose the file and click **Import N …**: 14 carriers, 3 buses, 3 loads and 9 generators.",
	);
	await w.finding(
		"#1789",
		"There is no route to an empty type's grid, and so to its Import",
		async () => {
			await tabs("Components").click();
			await expect(types.getByRole("link", { name: /^Buses\b/ })).toBeVisible();
			return (await types.getByRole("link", { name: /^Carriers\b/ }).count()) === 0;
		},
	);
	await importRows("Carriers", "carriers", "cem3-carriers.csv", 14);
	await importRows("Buses", "buses", "cem3-buses-1.csv", 3);
	await importRows("Loads", "loads", "cem3-loads.csv", 3);
	await openType("Generators");
	await main.getByRole("button", { name: "More ways to add generators" }).click();
	const importMenu = page.getByRole("menuitem", { name: "Import CSV…" });
	await w.shot("06-import-menu", importMenu);
	await importMenu.click();
	const generatorDialog = page.getByRole("dialog", { name: "Import generators" });
	await choose(generatorDialog, "Choose file", input("cem3-generators.csv"));
	const addGenerators = generatorDialog.getByRole("button", { name: "Import 9 generators" });
	await expect(addGenerators).toBeEnabled();
	await w.shot("07-import-generators", addGenerators);
	await w.finding(
		"unfiled-20",
		"The component import review lists names only, not the values it will write",
		async () => !/130,102/.test(await generatorDialog.innerText()),
	);
	await addGenerators.click();
	await expect(generatorDialog).toBeHidden();
	await resolve("VIC wind");
	await w.finding(
		"#1095",
		"Series cannot be added to a component that is only in the draft",
		async () => {
			await openType("Loads");
			await (await reveal("VIC load", "p_set")).hover();
			const add = main.getByRole("button", { name: "Add series for p_set of VIC load" });
			return (await add.count()) === 0 || (await add.isDisabled());
		},
	);
	await openType("Generators");
	await w.shot("08-generators-draft");

	w.step(
		"Save stage 1",
		"Click **Save version**, title it `Stage 1: wind, solar and load shedding`, and click **Save v3**.",
	);
	await saveVersion("Stage 1: wind, solar and load shedding", "09-save-stage-1");

	// 6. Series
	w.step(
		"Import the series as sheets",
		"On **Loads**, hover VIC load's p_set cell and click **Add series**, then **Open**. Click **Import a sheet** and choose `australia-p_set-3h.csv`: its three columns match the loads by name. Click **Import 3 series**, then **Discard edits** to drop the series added by hand. Do the same on **Generators**, p_max_pu, with `australia-p_max_pu-3h.csv` and **Import 6 series**.",
	);
	await openType("Loads");
	await w.finding(
		"#2763",
		"The Series page, and so Import a sheet, can be reached only once a series exists: a series must first be added by hand to one cell",
		async () => (await main.getByRole("link", { name: /\d+ series/ }).count()) === 0,
	);
	await (await reveal("VIC load", "p_set")).hover();
	const addSeries = main.getByRole("button", { name: "Add series for p_set of VIC load" });
	await w.shot("10-add-series", addSeries);
	await addSeries.click();
	const openEditor = page.getByRole("link", { name: /^Open( in editor)?$/ }).or(page.getByRole("button", { name: /^Open( in editor)?$/ }));
	await w.shot("11-open-in-editor", openEditor);
	await openEditor.click();
	const attribute = main.getByRole("combobox", { name: "Attribute" });
	await expect(attribute).toContainText("p_set");
	await main.getByRole("button", { name: "Import a sheet" }).click();
	let sheet = page.getByRole("dialog", { name: "Import p_set" });
	// The hourly upstream file first, to see how it would be fitted.
	await choose(sheet, "Choose a file", upstream("australia-example-p_set.csv"));
	await expect(sheet.getByText(/of \d+ columns? matched/)).toBeVisible();
	await sheet.getByRole("combobox", { name: "VIC goes to" }).click();
	await page.getByRole("option", { name: "VIC load", exact: true }).click();
	await expect(sheet.getByText("1 new series", { exact: false }).first()).toBeVisible();
	await w.finding(
		"#1791",
		"Import a sheet counts a column pointed at a component by hand as not matched",
		async () => sheet.getByText("0 of 3 columns matched").isVisible(),
	);
	await w.finding(
		"#1794",
		"A finer series is averaged over each timestep, with no choice to sample it",
		async () => !/Value at the timestep/.test(await sheet.innerText()),
	);
	await w.shot("12-hourly-file-fit", sheet.getByText("Value at the timestep"));
	await choose(sheet, "Change", input("australia-p_set-3h.csv"));
	await expect(sheet.getByText("3 of 3 columns matched")).toBeVisible();
	let importButton = sheet.getByRole("button", { name: "Import 3 series" });
	await w.shot("13-import-p-set", importButton);
	await w.finding(
		"#2116",
		"A toast covers the text at the foot of a dialog, such as the series count in Import a sheet",
		async () => {
			const count = sheet.getByText(/^\d+ new series/).first();
			return count.evaluate((el) => {
				const r = el.getBoundingClientRect();
				const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
				return top !== null && !el.contains(top) && !top.contains(el);
			});
		},
	);
	await importButton.click();
	let guard = page.getByRole("alertdialog", { name: /^Unsaved edits/ });
	await expect(guard).toBeVisible();
	const discard = guard.getByRole("button", { name: "Discard edits" });
	await w.shot("14-discard-edits", discard);
	await discard.click();
	await expect(sheet).toBeHidden({ timeout: 60_000 });

	await openType("Generators");
	await (await reveal("VIC wind", "p_max_pu")).hover();
	await main.getByRole("button", { name: "Add series for p_max_pu of VIC wind" }).click();
	await page.getByRole("link", { name: /^Open( in editor)?$/ }).or(page.getByRole("button", { name: /^Open( in editor)?$/ })).click();
	await expect(attribute).toContainText("p_max_pu");
	await main.getByRole("button", { name: "Import a sheet" }).click();
	sheet = page.getByRole("dialog", { name: "Import p_max_pu" });
	await choose(sheet, "Choose a file", upstream("australia-example-p_max_pu.csv"));
	const matched = sheet.getByText(/of \d+ columns? matched/);
	await expect(matched).toBeVisible();
	await w.finding(
		"unfiled-11",
		"A CSV with two header rows (region, then technology) does not import",
		async () => /^0 of/.test((await matched.innerText()).trim()),
	);
	await w.shot("15-two-header-file", matched);
	await choose(sheet, "Change", input("australia-p_max_pu-3h.csv"));
	await expect(sheet.getByText("6 of 6 columns matched")).toBeVisible();
	importButton = sheet.getByRole("button", { name: "Import 6 series" });
	await w.shot("16-import-p-max-pu", importButton);
	await importButton.click();
	guard = page.getByRole("alertdialog", { name: /^Unsaved edits/ });
	await guard.getByRole("button", { name: "Discard edits" }).click();
	await expect(sheet).toBeHidden({ timeout: 60_000 });
	await expect(main.getByText("6 series", { exact: true })).toBeVisible({ timeout: 30_000 });
	await w.shot("17-series-page");

	// 7. Run stage 1
	w.step(
		"Run stage 1",
		"Click **Solve**, keep the defaults (Optimize, HiGHS), and click **Solve**. The run's page follows it until it succeeds; hover the objective for its full value.",
		{ clip: true },
	);
	const stage1 = await solve("18-solve-dialog", "19-stage-1-objective");
	w.result("Stage 1 objective", stage1, 31635086948.60535);
	await w.finding(
		"#2105",
		"On a run's page, the run id's Copy button wraps onto a line of its own",
		async () => {
			const copy = main.getByRole("button", { name: /^Copy/ }).first();
			const id = main.getByText(/^[0-9a-f]{8}$/).first();
			const a = await copy.boundingBox();
			const b = await id.boundingBox();
			return a !== null && b !== null && Math.abs(a.y + a.height / 2 - (b.y + b.height / 2)) > 8;
		},
	);

	w.step(
		"Read the stage 1 capacities",
		"Open **Components → Generators**. p_nom_opt holds each generator's size.",
	);
	await results("Generators");
	for (const [region, mw] of [
		["VIC", 55072.772],
		["SA", 12037.053],
		["NSW", 84753.221],
	] as const) {
		w.result(`Stage 1 ${region} wind`, await read(`${region} wind`, "p_nom_opt"), mw, 1e-7);
	}
	await w.shot("20-stage-1-generators", cellOf("VIC wind", "p_nom_opt"));
	await w.finding(
		"#2108",
		"After a run, the top bar cuts the project and network names to a few letters",
		async () =>
			page.getByRole("banner").evaluate((bar) =>
				[...bar.querySelectorAll("*")].some((e) => e.children.length === 0 && e.scrollWidth > e.clientWidth + 1),
			),
	);

	// 9. Average cost and VIC price
	w.step(
		"Add the average cost and the VIC price as custom statistics",
		"Open **Statistics**. Under **Custom statistics**, click **Add custom statistic**. Name: `average_cost`. Expression: `objective() / sum(withdrawal(Load))`. The value reads 226.572105. Click **Save**. Add a second: `VIC_price`, `mean(Bus[name=\"VIC\"].marginal_price)`, which reads 250.439589.",
	);
	await tabs("Statistics").click();
	await expect(main.getByRole("heading", { name: "Statistics", level: 1 })).toBeVisible();
	const addStatistic = main.getByRole("button", { name: "Add custom statistic" });
	await w.finding(
		"#2750",
		"A custom statistic cannot be saved with the network or shown as one number",
		async () => (await addStatistic.count()) === 0,
	);
	async function addStatisticNamed(name: string, expression: string, expected: number, shot?: string) {
		await addStatistic.scrollIntoViewIfNeeded();
		await addStatistic.click();
		const statistic = page.getByRole("dialog", { name: "Add custom statistic" });
		await statistic.getByRole("textbox", { name: "name", exact: true }).fill(name);
		await statistic.getByRole("textbox", { name: "expression", exact: true }).fill(expression);
		const value = statistic.getByRole("region", { name: "Value" }).getByRole("status");
		await expect(value).toHaveText(/\d/, { timeout: 60_000 });
		w.result(`Stage 1 ${name}`, await value.innerText(), expected, 1e-5);
		const save = statistic.getByRole("button", { name: "Save", exact: true });
		if (shot !== undefined) await w.shot(shot, save);
		await save.click();
		await expect(statistic).toBeHidden({ timeout: 60_000 });
	}
	await addStatisticNamed("average_cost", "objective() / sum(withdrawal(Load))", 226.572105, "21-average-cost-statistic");
	await addStatisticNamed("VIC_price", 'mean(Bus[name="VIC"].marginal_price)', 250.439589);
	const cards = await customValue("average_cost");
	await w.shot("22-custom-statistics", cards.card);
	await tabs("Visualisation").click();
	await expect(main.getByRole("heading", { name: "Visualisation", level: 1 })).toBeVisible();
	await w.finding(
		"#1801",
		"No energy balance chart, and no sum of one attribute across components over time",
		async () => !/balance/i.test(await main.innerText()),
	);

	// 10. Stage 2
	w.step(
		"Add the storage",
		"Import `cem3-buses-2.csv` on **Buses** (6 buses), `cem3-links-2.csv` on **Links** (12 links: electrolysis, turbine, battery charger and discharger in each region) and `cem3-stores.csv` on **Stores** (6 stores).",
	);
	await importRows("Buses", "buses", "cem3-buses-2.csv", 6);
	await tabs("Components").click();
	await expect(types.getByRole("link", { name: /^Buses\b/ })).toBeVisible();
	const linksType = types.getByRole("link", { name: /^Links\b/ });
	await w.finding(
		"#2753",
		"Links and Stores are hidden behind a button labelled Advanced fields, which reveals types, not fields",
		async () => (await linksType.count()) === 0,
	);
	await w.shot("24-links-and-stores", linksType);
	await importRows("Links", "links", "cem3-links-2.csv", 12, "25-import-links");
	await importRows("Stores", "stores", "cem3-stores.csv", 6);

	w.step(
		"Tie each charger to its discharger",
		"Upstream adds one constraint for all chargers; here it takes one per region. On **Custom constraints**, open the menu beside **Add custom constraint** and choose **Add in a panel…**: Name `VIC charger ratio`, Expression `sum(Link[name=\"VIC battery charger\"].p_nom) - 0.95 * sum(Link[name=\"VIC battery discharger\"].p_nom) == 0`, **Add to draft**. Do the same for SA and NSW, then **Save version** as `Stage 2: hydrogen and battery storage`.",
	);
	await openType("Custom constraints");
	for (const region of REGIONS) {
		await main.getByRole("button", { name: "More ways to add custom constraints" }).click();
		await page.getByRole("menuitem", { name: "Add in a panel…" }).click();
		const panel = page.getByRole("form", { name: "Add custom constraints" });
		await expect(panel).toBeVisible();

		const editor = panel.getByRole("textbox", { name: "expression", exact: true });
		if (region === "VIC") {
			await editor.fill('Link[carrier="battery charger"].p_nom - 0.95 * Link[carrier="battery discharger"].p_nom == 0');
			const refusal = panel.getByText(/The two sides share no component/);
			await expect(refusal).toBeVisible({ timeout: 30_000 });
			await w.shot("26-one-constraint-for-all", editor);
			await w.finding(
				"#1796",
				"A constraint covers one pair of components: one constraint per region",
				async () => refusal.isVisible(),
			);
			await editor.fill("");
		}
		await panel.getByRole("textbox", { name: "Name", exact: true }).fill(`${region} charger ratio`);
		await editor.fill(
			`sum(Link[name="${region} battery charger"].p_nom) - 0.95 * sum(Link[name="${region} battery discharger"].p_nom) == 0`,
		);
		const apply = panel.getByRole("button", { name: "Add to draft" });
		await expect(apply).toBeEnabled({ timeout: 30_000 });
		if (region === "VIC") await w.shot("27-add-constraint", apply);
		await apply.click();
		await expect(panel).toBeHidden({ timeout: 30_000 });
	}
	await resolve("NSW charger ratio");
	const nswRow = cellOf("NSW charger ratio", "name");
	// The new row slides in; the shot waits until it has stopped moving.
	let lastY = -1;
	await expect
		.poll(async () => {
			const y = (await nswRow.boundingBox())?.y ?? -1;
			const settled = y === lastY && y > 0;
			lastY = y;
			return settled;
		})
		.toBe(true);
	await w.shot("28-constraints");
	await w.finding(
		"#2764",
		"With three constraints in the draft, the type picker above the grid still reads Custom constraints 0",
		async () => /^Custom constraints\s*0$/.test((await types.getByRole("link", { name: /^Custom constraints/ }).innerText()).trim()),
	);
	await saveVersion("Stage 2: hydrogen and battery storage");

	w.step("Run stage 2", "Click **Solve** and **Solve**, and follow the run until it succeeds.", { clip: true });
	const stage2 = await solve("29-solve-stage-2", "30-stage-2-objective");
	w.result("Stage 2 objective", stage2, 14034045471.284824);

	w.step(
		"Read the stage 2 sizes and duals",
		"**Links** p_nom_opt holds each link's size and **Stores** e_nom_opt each store's: VIC hydrogen storage holds 3,022,369.7 MWh. On **Statistics**, grouped by **Component**, its optimal_energy_capacity reads 3,022,370. On **Custom constraints**, dual holds each constraint's dual. The two custom statistics now read 100.512549 and 97.886648.",
	);
	await results("Links");
	w.result("Stage 2 NSW battery charger", await read("NSW battery charger", "p_nom_opt"), 11425.153, 1e-7);
	w.result("Stage 2 NSW battery discharger", await read("NSW battery discharger", "p_nom_opt"), 12026.477, 1e-7);
	await results("Stores");
	w.result("Stage 2 VIC hydrogen store", await read("VIC hydrogen storage", "e_nom_opt"), 3022369.743849, 1e-7);
	await w.shot("31-stage-2-stores", cellOf("VIC hydrogen storage", "e_nom_opt"));
	await tabs("Statistics").click();
	await expect(main.getByRole("heading", { name: "Statistics", level: 1 })).toBeVisible();
	await main.getByRole("button", { name: "Component", exact: true }).click();
	const builtIn = main.getByRole("region", { name: "Built-in statistics" });
	await expect(builtIn.getByRole("columnheader", { name: /^component\b/ })).toBeVisible();
	const storeEnergy = await statCell("VIC hydrogen storage", "optimal_energy_capacity");
	await expect(storeEnergy).toContainText(/\d/, { timeout: 60_000 });
	w.result("Stage 2 VIC hydrogen store optimal_energy_capacity", await storeEnergy.innerText(), 3022369.743849, 1e-6);
	await storeEnergy.scrollIntoViewIfNeeded();
	await w.shot("32-stage-2-store-statistics", storeEnergy);
	await w.finding(
		"#2104",
		"Built-in statistics cut off their headers at 1440 px",
		async () =>
			builtIn
				.locator(".ag-header-cell, .ag-header-cell *")
				.evaluateAll((els) => els.some((e) => e.scrollWidth > e.clientWidth + 1)),
	);
	await w.finding(
		"#2370",
		"Built-in statistics cut off their values at 1440 px",
		async () =>
			builtIn
				.locator(".ag-cell, .ag-cell *")
				.evaluateAll((els) => els.some((e) => e.scrollWidth > e.clientWidth + 1)),
	);
	await results("Custom constraints");
	for (const [region, value] of [
		["VIC", 0],
		["SA", 2939.550557],
		["NSW", 0],
	] as const) {
		w.result(`Stage 2 ${region} charger dual`, await dual(`${region} charger ratio`), value, 1e-6);
	}
	await w.shot("33-stage-2-duals", cellOf("SA charger ratio", "result:dual"));
	const avg2 = await customValue("average_cost");
	w.result("Stage 2 average cost", avg2.value, 100.512549, 1e-5);
	const price2 = await customValue("VIC_price");
	w.result("Stage 2 VIC mean price", price2.value, 97.886648, 1e-5);

	// 14. Stage 3
	w.step(
		"Add the HVDC links",
		"Import `cem3-links-3.csv` on **Links**: VIC-NSW, VIC-SA and NSW-SA, carrier HVDC, extendable, p_min_pu -1 so they run both ways. **Save version** as `Stage 3: HVDC links`.",
	);
	await importRows("Links", "links", "cem3-links-3.csv", 3, "34-import-hvdc");
	await saveVersion("Stage 3: HVDC links");
	await w.finding(
		"#2106",
		"A change made outside the draft adds a version titled replace …",
		async () => {
			await tabs("History").click();
			await expect(main.getByText("Stage 3: HVDC links").first()).toBeVisible({ timeout: 30_000 });
			return /replace /i.test(await main.innerText());
		},
	);

	w.step("Run stage 3", "Click **Solve** and **Solve**. This solve takes a few minutes.", { clip: true });
	const stage3 = await solve("35-solve-stage-3", "36-stage-3-objective");
	w.result("Stage 3 objective", stage3, 12984993665.649216);

	w.step(
		"Read the HVDC sizes and the duals",
		"**Links** p_nom_opt holds each HVDC link's size; the duals are on **Custom constraints** and the two custom statistics on **Statistics**.",
	);
	await results("Links");
	for (const [link, mw] of [
		["VIC-NSW", 2512.595216],
		["VIC-SA", 2349.643925],
		["NSW-SA", 434.719022],
	] as const) {
		w.result(`Stage 3 ${link}`, await read(link, "p_nom_opt"), mw, 1e-6);
	}
	await w.shot("37-stage-3-links", cellOf("VIC-NSW", "p_nom_opt"));
	await results("Custom constraints");
	for (const [region, value] of [
		["VIC", 1896.184199],
		["SA", 849.89539],
		["NSW", 0],
	] as const) {
		w.result(`Stage 3 ${region} charger dual`, await dual(`${region} charger ratio`), value, 1e-6);
	}
	await w.shot("38-stage-3-duals", cellOf("VIC charger ratio", "result:dual"));
	const avg3 = await customValue("average_cost");
	w.result("Stage 3 average cost", avg3.value, 92.999186, 1e-5);
	await avg3.card.scrollIntoViewIfNeeded();
	await expect(avg3.card.locator("p").first()).toHaveText(/\d/);
	await w.shot("39-stage-3-average-cost", avg3.card);
	const price3 = await customValue("VIC_price");
	w.result("Stage 3 VIC mean price", price3.value, 89.725646, 1e-5);

	w.step(
		"Flows between regions",
		"On **Links**, click the VIC-NSW row's p0 series. A negative p0 is flow from NSW to VIC. Upstream shows the season with a 7-day rolling mean; the chart here draws all 2,920 values.",
	);
	await results("Links");
	const p0 = await reveal("VIC-NSW", "p0");
	await expect(p0).toContainText(/series|steps/i, { timeout: 60_000 });
	await w.shot("40-vic-nsw-p0", p0);
	const chip = p0.getByRole("button").first();
	if ((await chip.count()) > 0) await chip.click();
	else await p0.click();
	const flowPanel = page.getByRole("region", { name: "VIC-NSW" });
	await expect(flowPanel).toContainText("2,920", { timeout: 60_000 });
	await expect(flowPanel.getByRole("img", { name: /^p0 of VIC-NSW/ })).toBeVisible({ timeout: 60_000 });
	await w.shot("41-vic-nsw-flow", flowPanel);
	await w.finding(
		"#1802",
		"No rolling mean or resampling in series charts",
		async () => !/rolling|resampl|daily|weekly/i.test(await flowPanel.innerText()),
	);
	await w.finding(
		"#2109",
		"A series chart clips its last time-axis label at the right edge",
		async () =>
			flowPanel.evaluate((panel) => {
				const right = panel.getBoundingClientRect().right;
				return [...panel.querySelectorAll("svg text")].some((t) => t.getBoundingClientRect().right > right + 1);
			}),
	);
}
