import type { Locator } from "@playwright/test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Walk } from "./runner.ts";

const PROJECT = "Capacity expansion, three nodes";
const NETWORK = "Australia";
const REGIONS = ["VIC", "SA", "NSW"] as const;
const NUMBER = /^-?[\d,]+(\.\d+)?$/;
// The inputs are in the folder named as this script: prepare.py makes inputs/ from the
// files in upstream/, as downloaded.
const here = join(dirname(fileURLToPath(import.meta.url)), "pypsa-capacity-expansion-three-nodes");
const input = (name: string) => join(here, "inputs", name);
const upstream = (name: string) => join(here, "upstream", name);

export default async function (w: Walk) {
	const { page, expect } = w;
	const main = page.getByRole("main");
	const banner = page.getByRole("banner");
	const heading = main.getByRole("heading", { name: NETWORK, level: 1 });

	let wentWrong = 0;
	async function toNetworkPage() {
		if (!(await heading.isVisible())) {
			const crumb = page
				.getByRole("navigation", { name: "breadcrumb" })
				.getByRole("link", { name: NETWORK, exact: true });
			if ((await crumb.count()) > 0) {
				await crumb.click();
			} else {
				await page
					.getByRole("navigation", { name: "Projects" })
					.getByRole("link", { name: new RegExp(`^${NETWORK}\\b`) })
					.first()
					.click();
			}
		}
		const wrong = page.getByText("Something went wrong", { exact: true });
		await expect(heading.or(wrong).first()).toBeVisible({ timeout: 30_000 });
		if (await wrong.isVisible()) {
			wentWrong += 1;
			await w.shot(`network-page-error-${wentWrong}`);
			await page.getByRole("button", { name: "Try again" }).click();
		}
		await expect(heading).toBeVisible();
	}

	async function choose(scope: Locator, file: string) {
		const chooser = page.waitForEvent("filechooser");
		chooser.catch(() => {});
		await scope.getByRole("button", { name: /Choose (file|another)/ }).first().click();
		await (await chooser).setFiles(file);
	}

	// The type crumb's picker lists every type, held or not; it is shown on a type's
	// page only.
	let currentType: string | undefined;
	async function openGrid(type: string) {
		const crumbs = page.getByRole("navigation", { name: "breadcrumb" });
		const onType =
			currentType !== undefined &&
			(await main.getByRole("heading", { name: currentType, level: 1 }).isVisible());
		if (currentType === type && onType) {
			return;
		}
		if (onType) {
			await crumbs.getByRole("button", { name: new RegExp(`^${currentType}\\b`) }).click();
			await page.getByRole("option", { name: new RegExp(`^${type}\\b`) }).first().click();
		} else {
			await toNetworkPage();
			const held = main.getByRole("link", { name: new RegExp(`^${type}\\b`) });
			const bus = main.getByRole("link", { name: /^Bus\b/ });
			if ((await held.count()) > 0) {
				await held.first().click();
			} else if ((await bus.count()) > 0) {
				await bus.first().click();
				await expect(main.getByRole("heading", { name: "Bus", level: 1 })).toBeVisible();
				await crumbs.getByRole("button", { name: /^Bus\b/ }).click();
				await page.getByRole("option", { name: new RegExp(`^${type}\\b`) }).first().click();
			} else {
				await main.getByRole("button", { name: "Add component" }).click();
				await page.getByRole("menuitem", { name: type, exact: true }).click();
				const sheet = page.getByRole("dialog", { name: /^Add / });
				await expect(sheet).toBeVisible();
				await page.keyboard.press("Escape");
				await expect(sheet).toBeHidden();
			}
		}
		await expect(main.getByRole("heading", { name: type, level: 1 })).toBeVisible();
		currentType = type;
	}

	async function importComponents(
		type: string,
		file: string,
		rows: number,
		shot?: string,
	) {
		await openGrid(type);
		const button = main.getByRole("button", { name: "Import", exact: true });
		await expect(button).toBeEnabled();
		await button.click();
		const dialog = page.getByRole("dialog", { name: `Import ${type}` });
		await choose(dialog, input(file));
		const add = dialog.getByRole("button", { name: `Add ${rows}` });
		await expect(add).toBeEnabled();
		if (shot !== undefined) {
			await w.shot(shot, add);
		}
		await add.click();
		await expect(dialog).toBeHidden();
		return dialog;
	}

	async function saveDraft(title: string, shot?: string) {
		await toNetworkPage();
		const draft = page.getByRole("region", { name: "Draft" });
		const save = draft.getByRole("button", { name: "Save version…" });
		if (shot !== undefined) {
			await w.shot(shot, save);
		}
		await save.click();
		const dialog = page.getByRole("dialog", { name: "Save a new version" });
		await dialog.getByRole("textbox", { name: "Title" }).fill(title);
		await dialog.getByRole("button", { name: "Save version" }).click();
		await expect(dialog).toBeHidden({ timeout: 60_000 });
		await expect(draft).toBeHidden();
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
		const cell = main.locator(`[row-id="${row}"] [col-id="${column}"]`).first();
		await expect(main.locator(`[row-id="${row}"] [col-id="name"]`).first()).toBeVisible();
		if (!(await inView(row, column))) {
			await main.locator(`[row-id="${row}"] [col-id="name"]`).first().click();
			for (let i = 0; i < 80 && !(await inView(row, column)); i++) {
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
		await main.getByRole("button", { name: /^Columns/ }).click();
		const only = page.getByRole("button", { name: "Outputs only" });
		if (shot !== undefined) {
			await w.shot(shot, only);
		}
		await only.click();
		await page.keyboard.press("Escape");
	}

	async function run(network: string, shot: string, doneShot: string) {
		await toNetworkPage();
		const runButton = banner.getByRole("button", { name: "Run…" });
		await runButton.click();
		const dialog = page.getByRole("alertdialog", { name: `Run ${network}?` });
		const go = dialog.getByRole("button", { name: "Run", exact: true });
		await expect(go).toBeEnabled();
		await w.shot(shot, go);
		const text = await dialog.innerText();
		await go.click();
		await page.getByRole("link", { name: /^(Queued|Running)/ }).click();
		await expect(banner.getByText(/^(Succeeded|Failed)/).first()).toBeVisible({
			timeout: 1_200_000,
		});
		await expect(banner.getByText(/^Succeeded/).first()).toBeVisible();
		const objective = main.getByRole("region", { name: "Objective" });
		await expect(objective).toContainText(/\d/);
		await w.shot(doneShot, objective);
		return {
			dialog: text,
			objective: (await objective.innerText()).match(/-?[\d,]+(\.\d+)?/g)?.at(-1) ?? "",
		};
	}

	async function resultsGrid(type: string) {
		await toNetworkPage();
		await openGrid(type);
		await outputsOnly();
	}

	async function statistics() {
		await toNetworkPage();
		await main.getByRole("link", { name: "Open statistics" }).click();
		const custom = main.getByRole("list", { name: "Custom statistics" });
		const add = main.getByRole("button", { name: "Add custom statistic" });
		await expect(add).toBeVisible({ timeout: 60_000 });
		return { custom, add };
	}

	async function statisticValue(_custom: Locator, name: string) {
		const value = main.locator(`section[aria-label="${name}"] .text-3xl`);
		await expect(value).toBeVisible({ timeout: 60_000 });
		return (await value.innerText()).trim();
	}

	async function constraintDual(name: string) {
		const item = main
			.getByRole("list", { name: "Constraints" })
			.getByRole("listitem")
			.filter({ has: page.getByText(name, { exact: true }) });
		const dual = item.locator('dl[aria-label="Results"] > div').nth(2).locator("dd");
		await expect(dual).toContainText(/\d/, { timeout: 60_000 });
		return (await dual.innerText()).trim();
	}

	// 1. Create the project
	w.step(
		"Create the project",
		"**Projects → New project.** Name: `Capacity expansion, three nodes`. Press Enter.",
	);
	await page.goto(new URL("/projects", page.url()).href);
	const newProject = banner.getByRole("button", { name: "New project" });
	await expect(newProject).toBeVisible();
	await newProject.click();
	const projectDialog = page.getByRole("dialog", { name: "New project" });
	await projectDialog.getByLabel("Name").fill(PROJECT);
	await w.shot("01-new-project", projectDialog.getByLabel("Name"));
	await projectDialog.getByLabel("Name").press("Enter");
	await expect(main.getByRole("heading", { name: PROJECT, level: 1 })).toBeVisible();

	// 2. Create the network
	w.step(
		"Create the network with the time axis from the load file",
		"**New network.** Name: `Australia`, Framework: PyPSA. Under **Time axis**, choose **Upload CSV** and pick `australia-p_set-3h.csv`: 2,920 timesteps, every 3 hours. Click **Create network**.",
	);
	await banner.getByRole("button", { name: "New network" }).click();
	const networkDialog = page.getByRole("dialog", { name: "New network" });
	await networkDialog.getByLabel("Name").fill(NETWORK);
	const axis = networkDialog.getByRole("group", { name: "Time axis" });
	await axis.getByRole("tab", { name: "Upload CSV" }).click();
	await axis.getByLabel("Timestep labels").setInputFiles(input("australia-p_set-3h.csv"));
	await expect(axis.getByRole("status").first()).toContainText("2,920");
	const create = networkDialog.getByRole("button", { name: "Create network" });
	await w.shot("02-new-network", create);
	await w.finding(
		"unfiled-5",
		"Create network is off screen after a CSV time axis is read",
		async () => {
			const box = await create.boundingBox();
			return box === null || box.y + box.height > 860;
		},
	);
	await create.scrollIntoViewIfNeeded();
	await create.click();
	await expect(heading).toBeVisible();

	w.step(
		"Weight each timestep 3 hours",
		"On the **Time axis** card, click **Weight by spacing**. Weightings now read 3 at every snapshot, as upstream sets them.",
	);
	const timeAxis = main.getByRole("region", { name: "Time axis" });
	await expect(timeAxis).toContainText("Every 3 hours");
	const fromSpacing = timeAxis.getByRole("button", { name: "Weight by spacing" });
	await w.shot("03-weight-by-spacing", fromSpacing);
	await fromSpacing.click();
	const weighting = timeAxis.getByText("3 at every snapshot");
	await expect(weighting).toBeVisible();
	await w.finding(
		"#1526",
		"No snapshot weighting: a 3-hour timestep counts as 1 hour, with no field to weight it",
		async () => !/3 at every snapshot/.test(await timeAxis.innerText()),
	);
	await w.finding(
		"#2106",
		"Weight by spacing adds a version titled replace snapshot weightings",
		async () => {
			const history = main.getByRole("region", { name: "History" });
			await expect(history).toContainText("v2");
			return /replace snapshot weightings/.test(await history.innerText());
		},
	);
	await w.shot("04-weightings", weighting);

	// 3. Stage 1 components
	w.step(
		"Import the stage 1 components",
		"On each type's grid, click **Import**, choose the file and click **Add N**: 14 carriers, 3 buses, 3 loads and 9 generators. For the first, **Add component → Carrier**, then close the sheet: the empty Carrier grid stays open. From a type's grid, the type in the breadcrumb switches to any other.",
	);
	await w.finding(
		"#1789",
		"There is no route to an empty type's grid, and so to its Import",
		async () => {
			await main.getByRole("button", { name: "Add component" }).click();
			await page.getByRole("menuitem", { name: "Carrier", exact: true }).click();
			const sheet = page.getByRole("dialog", { name: /^Add / });
			await expect(sheet).toBeVisible();
			await page.keyboard.press("Escape");
			await expect(sheet).toBeHidden();
			const grid = main.getByRole("heading", { name: "Carrier", level: 1 });
			await expect(grid.or(heading).first()).toBeVisible();
			return heading.isVisible();
		},
	);
	await importComponents("Carrier", "cem3-carriers.csv", 14);
	await importComponents("Bus", "cem3-buses-1.csv", 3);
	await importComponents("Load", "cem3-loads.csv", 3);
	const generatorImport = await (async () => {
		await openGrid("Generator");
		await main.getByRole("button", { name: "Import", exact: true }).click();
		const dialog = page.getByRole("dialog", { name: "Import Generator" });
		await choose(dialog, input("cem3-generators.csv"));
		const add = dialog.getByRole("button", { name: "Add 9" });
		await expect(add).toBeEnabled();
		await w.shot("05-import-generators", add);
		await w.finding(
			"unfiled-20",
			"The component import review lists names only, not the values it will write",
			async () => {
				const rows = dialog.getByRole("table", { name: "Rows" });
				return !/130102|9000|1\.5/.test(await rows.innerText());
			},
		);
		await add.click();
		await expect(dialog).toBeHidden();
		return dialog;
	})();
	void generatorImport;
	await expect(main.locator('[row-id="VIC wind"]').first()).toBeVisible();
	await w.shot("06-generators-draft");

	await openGrid("Load");
	await page.getByRole("link", { name: "Edit series" }).click();
	await expect(main.getByRole("combobox", { name: "Attribute" })).toBeVisible();
	await w.finding(
		"#1095",
		"Series cannot be added to a component that is only in the draft",
		async () => {
			const addSeries = main.getByRole("button", { name: /^Add series for / });
			await expect(addSeries.first()).toBeVisible();
			return addSeries.first().isDisabled();
		},
	);
	await w.shot("07-series-in-draft");

	w.step(
		"Save stage 1",
		"Click **Save version…**, title it `Stage 1: wind, solar and load shedding`, and click **Save version**.",
	);
	await saveDraft("Stage 1: wind, solar and load shedding", "08-save-stage-1");

	// 4. Series
	w.step(
		"Import the series as sheets",
		"Open **Load**, then **Edit series**, and set **Attribute** to **p_set**. Click **Import a sheet** and choose `australia-p_set-3h.csv`: its three columns match the loads by name. Click **Import 3 series**. Do the same on **Generator**, Attribute **p_max_pu**, with `australia-p_max_pu-3h.csv`, and click **Import 6 series**.",
	);
	await openGrid("Load");
	await page.getByRole("link", { name: "Edit series" }).click();
	const attribute = main.getByRole("combobox", { name: "Attribute" });
	await expect(attribute).toBeVisible();
	await w.finding(
		"unfiled-31",
		"The Series page opens on q_set for loads, not p_set",
		async () => /q_set/.test(await attribute.innerText()),
	);
	await w.shot("09-series-page", attribute);
	await attribute.click();
	await page.getByRole("option", { name: /^p_set\b/ }).first().click();
	await expect(attribute).toContainText("p_set");

	await main.getByRole("button", { name: "Import a sheet" }).click();
	let sheet = page.getByRole("dialog", { name: "Import p_set" });
	// The hourly upstream file first, to see how it would be fitted.
	await choose(sheet, upstream("australia-example-p_set.csv"));
	await expect(sheet.getByText(/of \d+ columns? matched/)).toBeVisible();
	await sheet.getByRole("combobox", { name: "VIC goes to" }).click();
	await page.getByRole("option", { name: "VIC load", exact: true }).click();
	await expect(sheet.getByText("1 new series")).toBeVisible();
	await w.finding(
		"#1791",
		"Import a sheet counts a column pointed at a component by hand as not matched",
		async () => sheet.getByText("0 of 3 columns matched").isVisible(),
	);
	await expect(sheet.getByText(/mean|timestep/i).first()).toBeVisible();
	await w.finding(
		"#1794",
		"A finer series is averaged over each timestep, with no choice to sample it",
		async () => {
			const text = await sheet.innerText();
			return /mean/i.test(text) && !/value at the timestep/i.test(text);
		},
	);
	await w.shot("10-hourly-file-fit", sheet.getByText(/mean/i).first());
	await choose(sheet, input("australia-p_set-3h.csv"));
	await expect(sheet.getByText("3 of 3 columns matched")).toBeVisible();
	let importButton = sheet.getByRole("button", { name: "Import 3 series" });
	await w.shot("11-import-p-set", importButton);
	await importButton.click();
	await expect(sheet).toBeHidden({ timeout: 60_000 });

	await openGrid("Generator");
	await page.getByRole("link", { name: "Edit series" }).click();
	await expect(attribute).toBeVisible();
	if (!/p_max_pu/.test(await attribute.innerText())) {
		await attribute.click();
		await page.getByRole("option", { name: /^p_max_pu\b/ }).first().click();
	}
	await expect(attribute).toContainText("p_max_pu");
	await main.getByRole("button", { name: "Import a sheet" }).click();
	sheet = page.getByRole("dialog", { name: "Import p_max_pu" });
	await choose(sheet, upstream("australia-example-p_max_pu.csv"));
	await expect(sheet.getByText(/of \d+ columns? matched/)).toBeVisible();
	await w.finding(
		"unfiled-11",
		"A CSV with two header rows (region, then technology) does not import",
		async () => /^0 of/.test((await sheet.getByText(/of \d+ columns? matched/).innerText()).trim()),
	);
	await w.shot("12-two-header-file", sheet.getByText(/of \d+ columns? matched/));
	await choose(sheet, input("australia-p_max_pu-3h.csv"));
	await expect(sheet.getByText("6 of 6 columns matched")).toBeVisible();
	importButton = sheet.getByRole("button", { name: "Import 6 series" });
	await w.shot("13-import-p-max-pu", importButton);
	await importButton.click();
	await expect(sheet).toBeHidden({ timeout: 60_000 });
	await toNetworkPage();
	const history = main.getByRole("region", { name: "History" });
	await w.finding(
		"#1371",
		"No map, though buses carry x and y",
		async () =>
			(await page.getByRole("link", { name: /map/i }).count()) +
				(await page.getByRole("button", { name: /map/i }).count()) ===
			0,
	);

	// 5. Run stage 1
	w.step(
		"Run stage 1",
		"Click **Run…**, keep the defaults (Method **Optimize**), and click **Run**. Follow the run until it succeeds.",
		{ clip: true },
	);
	const stage1 = await run(NETWORK, "14-run-dialog", "15-stage-1-objective");
	await w.finding(
		"unfiled-33",
		"The run dialog says \"The solver linopy hands the model to.\"",
		async () => stage1.dialog.includes("linopy"),
	);
	w.result("Stage 1 objective", stage1.objective, 31635086948.60535);

	w.step(
		"Read the stage 1 capacities",
		"Open **Generator** and click **Columns → Outputs only**. P Nom Opt holds each generator's size.",
	);
	await resultsGrid("Generator");
	await w.finding(
		"#1786",
		"On a type's page after a run, the breadcrumb wraps onto a second line",
		async () => {
			const crumbs = page.getByRole("navigation", { name: "breadcrumb" });
			const box = await crumbs.boundingBox();
			return box !== null && box.height > 40;
		},
	);
	for (const [region, mw] of [
		["VIC", 55072.772],
		["SA", 12037.053],
		["NSW", 84753.221],
	] as const) {
		w.result(`Stage 1 ${region} wind`, await read(`${region} wind`, "p_nom_opt"), mw, 1e-7);
	}
	await w.shot("16-stage-1-generators", main.locator('[row-id="VIC wind"] [col-id="p_nom_opt"]').first());

	// 6. Statistics
	w.step(
		"Add the average cost and the VIC price",
		"On the network page, click **Open statistics**, then **Add custom statistic** twice: `average_cost`, unit `currency/MWh`, `objective() / sum(withdrawal(Load))`; and `VIC_price`, unit `currency/MWh`, `mean(Bus[name=\"VIC\"].marginal_price)`.",
	);
	let stats = await statistics();
	const builtIn = main.getByRole("region", { name: "Built-in statistics" });
	await expect(builtIn.getByRole("columnheader").first()).toBeVisible({ timeout: 120_000 });
	await w.finding(
		"#2104",
		"Built-in statistics cut off their headers and put columns past the right edge at 1440 px",
		async () =>
			builtIn.evaluate((el) =>
				[...el.querySelectorAll('[role="columnheader"], [role="columnheader"] *, .ag-body-horizontal-scroll-viewport')].some(
					(e) => e.scrollWidth > e.clientWidth || e.getBoundingClientRect().right > el.getBoundingClientRect().right + 1,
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
	await w.finding(
		"#1801",
		"No energy balance, and no sum of one attribute across components over time",
		async () => !/energy balance/i.test(await builtIn.innerText()),
	);
	for (const [name, expression] of [
		["average_cost", "objective() / sum(withdrawal(Load))"],
		["VIC_price", 'mean(Bus[name="VIC"].marginal_price)'],
	] as const) {
		await stats.add.click();
		const panel = page.getByRole("dialog", { name: "Add custom statistic" });
		await panel.getByRole("textbox", { name: "Name" }).fill(name);
		await panel.getByRole("textbox", { name: "Unit (optional)" }).fill("currency/MWh");
		await panel.getByLabel("Expression").fill(expression);
		await panel.getByRole("textbox", { name: "Name" }).click();
		const preview = panel.getByRole("region", { name: "Value" });
		const previewButton = preview.getByRole("button", { name: "Preview" });
		if (await previewButton.isVisible()) {
			await previewButton.click();
		}
		await expect(preview.getByText(NUMBER)).toBeVisible({ timeout: 60_000 });
		const save = panel.getByRole("button", { name: "Save" });
		if (name === "average_cost") {
			await w.shot("17-average-cost", save);
		}
		await save.click();
		await expect(panel).toBeHidden({ timeout: 60_000 });
	}
	w.result("Stage 1 average cost", await statisticValue(stats.custom, "average_cost"), 226.572105, 1e-7);
	w.result("Stage 1 VIC mean price", await statisticValue(stats.custom, "VIC_price"), 250.439589, 1e-6);
	await w.shot("18-stage-1-statistics", stats.custom);

	// 7. Stage 2
	w.step(
		"Add the storage",
		"Import `cem3-buses-2.csv` on **Bus** (6 buses), `cem3-links-2.csv` on **Link** (12 links: electrolysis, turbine, battery charger and discharger in each region) and `cem3-stores.csv` on **Store** (6 stores). Then **Save version…** as `Stage 2: hydrogen and battery storage`.",
	);
	await importComponents("Bus", "cem3-buses-2.csv", 6);
	await importComponents("Link", "cem3-links-2.csv", 12, "19-import-links");
	await importComponents("Store", "cem3-stores.csv", 6);
	await saveDraft("Stage 2: hydrogen and battery storage");

	w.step(
		"Tie each charger to its discharger",
		"Upstream adds one constraint for all chargers; here it takes one per region. On the network page, click **Add constraint**: `VIC charger ratio`, `sum(Link[name=\"VIC battery charger\"].p_nom) - 0.95 * sum(Link[name=\"VIC battery discharger\"].p_nom) == 0`, and **Save**. Do the same for `SA` and `NSW`.",
	);
	await toNetworkPage();
	for (const region of REGIONS) {
		await main.getByRole("button", { name: "Add constraint" }).click();
		const dialog = page.getByRole("dialog", { name: "Add constraint" });
		const editor = dialog.getByLabel("Expression");
		if (region === "VIC") {
			await editor.fill(
				'Link[carrier="battery charger"].p_nom - 0.95 * Link[carrier="battery discharger"].p_nom == 0',
			);
			await dialog.getByLabel("Name", { exact: true }).click();
			const matches = dialog.getByRole("list", { name: "Matches" });
			const invalid = dialog.locator('[aria-invalid="true"]');
			await expect(matches.or(invalid).first()).toBeVisible({ timeout: 30_000 });
			await w.shot("20-one-constraint-for-all", editor);
			const text = await dialog.innerText();
			await w.finding(
				"#1796",
				"A constraint covers one pair of components: one constraint per region",
				async () => (await invalid.count()) > 0 || /sum|single value|scalar/i.test(text),
			);
			await editor.fill("");
		}
		await dialog.getByLabel("Name", { exact: true }).fill(`${region} charger ratio`);
		await editor.fill(
			`sum(Link[name="${region} battery charger"].p_nom) - 0.95 * sum(Link[name="${region} battery discharger"].p_nom) == 0`,
		);
		await dialog.getByLabel("Name", { exact: true }).click();
		await expect(dialog.getByRole("list", { name: "Matches" })).toContainText("1 component", {
			timeout: 30_000,
		});
		const save = dialog.getByRole("button", { name: "Save" });
		if (region === "VIC") {
			await w.shot("21-add-constraint", save);
		}
		await save.click();
		await expect(dialog).toBeHidden({ timeout: 60_000 });
	}
	await w.finding(
		"#2106",
		"Each constraint adds a version titled replace constraints",
		async () => /replace constraints/.test(await history.innerText()),
	);
	await w.finding(
		"#1712",
		"History shows a raw request id (request urn:uuid:…) under a version with no description",
		async () => /urn:uuid:/.test(await history.innerText()),
	);
	const firstCard = main.getByRole("list", { name: "Constraints" }).getByRole("listitem").first();
	await w.finding(
		"unfiled-30",
		"Constraint cards wrap the expression into a narrow column",
		async () =>
			firstCard.evaluate((li) => {
				const code = li.querySelector("code");
				return code !== null && code.getBoundingClientRect().width < li.getBoundingClientRect().width * 0.6;
			}),
	);
	await main.getByRole("list", { name: "Constraints" }).scrollIntoViewIfNeeded();
	await w.shot("22-constraints", firstCard);

	w.step(
		"Run stage 2",
		"Click **Run…** and **Run**, and follow the run until it succeeds.",
		{ clip: true },
	);
	const stage2 = await run(NETWORK, "23-run-stage-2", "24-stage-2-objective");
	w.result("Stage 2 objective", stage2.objective, 14034045471.284824);
	await w.finding(
		"unfiled-24",
		"The run log says constraint duals \"were not assigned to the network\"",
		async () => /not assigned/i.test(await page.locator("body").innerText()),
	);

	w.step(
		"Read the stage 2 sizes and duals",
		"On **Store**, E Nom Opt holds each store's size: VIC hydrogen storage holds 3,022,369.7 MWh. On the network page, each constraint shows its dual.",
	);
	await resultsGrid("Link");
	w.result("Stage 2 NSW battery charger", await read("NSW battery charger", "p_nom_opt"), 11425.153, 1e-7);
	w.result("Stage 2 NSW battery discharger", await read("NSW battery discharger", "p_nom_opt"), 12026.477, 1e-7);
	await resultsGrid("Store");
	w.result("Stage 2 VIC hydrogen store", await read("VIC hydrogen storage", "e_nom_opt"), 3022369.743849, 1e-7);
	await w.finding(
		"#2108",
		"On a type's page after a run, the breadcrumb cuts the network and type names to a few letters",
		async () =>
			page.getByRole("navigation", { name: "breadcrumb" }).evaluate((nav) =>
				[...nav.querySelectorAll("*")].some((e) => e.children.length === 0 && e.scrollWidth > e.clientWidth + 1),
			),
	);
	await w.shot("25-stage-2-stores", main.locator('[row-id="VIC hydrogen storage"] [col-id="e_nom_opt"]').first());
	await toNetworkPage();
	for (const [region, dual] of [
		["VIC", 0],
		["SA", 2939.550557],
		["NSW", 0],
	] as const) {
		w.result(`Stage 2 ${region} charger dual`, await constraintDual(`${region} charger ratio`), dual, 1e-6);
	}
	await main.getByRole("list", { name: "Constraints" }).scrollIntoViewIfNeeded();
	await w.shot("26-stage-2-duals", main.getByRole("list", { name: "Constraints" }));
	stats = await statistics();
	w.result("Stage 2 average cost", await statisticValue(stats.custom, "average_cost"), 100.512549, 1e-7);
	w.result("Stage 2 VIC mean price", await statisticValue(stats.custom, "VIC_price"), 97.886648, 1e-6);

	// 8. Stage 3
	w.step(
		"Add the HVDC links",
		"Import `cem3-links-3.csv` on **Link**: VIC-NSW, VIC-SA and NSW-SA, carrier HVDC, extendable, P Min Pu -1 so they run both ways. **Save version…** as `Stage 3: HVDC links`.",
	);
	await importComponents("Link", "cem3-links-3.csv", 3, "27-import-hvdc");
	await saveDraft("Stage 3: HVDC links");

	w.step(
		"Run stage 3",
		"Click **Run…** and **Run**. This solve takes a few minutes.",
		{ clip: true },
	);
	const stage3 = await run(NETWORK, "28-run-stage-3", "29-stage-3-objective");
	w.result("Stage 3 objective", stage3.objective, 12984993665.649216);

	w.step(
		"Read the HVDC sizes and the duals",
		"On **Link**, with **Columns → Outputs only**, P Nom Opt holds each HVDC link's size. The constraint duals and the statistics are on the network and statistics pages.",
	);
	await resultsGrid("Link");
	await w.finding(
		"#1773",
		"After a long solve, the network's header still shows Running and Cancel run… once the run has succeeded",
		async () => /Running/.test(await banner.innerText()),
	);
	for (const [link, mw] of [
		["VIC-NSW", 2512.595216],
		["VIC-SA", 2349.643925],
		["NSW-SA", 434.719022],
	] as const) {
		w.result(`Stage 3 ${link}`, await read(link, "p_nom_opt"), mw, 1e-6);
	}
	await w.shot("30-stage-3-links", main.locator('[row-id="VIC-NSW"] [col-id="p_nom_opt"]').first());
	await toNetworkPage();
	for (const [region, dual] of [
		["VIC", 1896.184199],
		["SA", 849.89539],
		["NSW", 0],
	] as const) {
		w.result(`Stage 3 ${region} charger dual`, await constraintDual(`${region} charger ratio`), dual, 1e-6);
	}
	await main.getByRole("list", { name: "Constraints" }).scrollIntoViewIfNeeded();
	await w.shot("31-stage-3-duals", main.getByRole("list", { name: "Constraints" }));
	stats = await statistics();
	const builtIn3 = main.getByRole("region", { name: "Built-in statistics" });
	const builtInShown = await expect(builtIn3.getByRole("columnheader").first()).toBeVisible({ timeout: 120_000 }).then(
		() => true,
		() => false,
	);
	await w.finding(
		"builtin-stats-empty",
		"After the 3-minute stage 3 run, the built-in statistics stay empty for two minutes",
		async () => !builtInShown,
	);
	w.result("Stage 3 average cost", await statisticValue(stats.custom, "average_cost"), 92.999186, 1e-7);
	w.result("Stage 3 VIC mean price", await statisticValue(stats.custom, "VIC_price"), 89.725646, 1e-6);
	await w.shot("32-stage-3-statistics", stats.custom);

	w.step(
		"Flows between regions",
		"On **Link**, open the VIC-NSW row's P0 series. A negative P0 is flow from NSW to VIC. Upstream shows the season with a 7-day rolling mean; the chart here draws all 2,920 values.",
	);
	await resultsGrid("Link");
	const p0 = await reveal("VIC-NSW", "p0");
	await w.shot("33-vic-nsw-p0", p0);
	await p0.click();
	await page.keyboard.press("Enter");
	const p0Sheet = page.getByRole("dialog").last();
	await expect(p0Sheet).toContainText(/2,?5\d\d/, { timeout: 60_000 });
	await w.shot("34-vic-nsw-flow");
	await w.finding(
		"#1802",
		"No rolling mean or resampling in series charts",
		async () => !/rolling|resampl|weekly|daily mean/i.test(await p0Sheet.innerText()),
	);
	await w.finding(
		"unfiled-32",
		"The series table prints full float precision while grids round",
		async () => /\d\.\d{9,}/.test(await p0Sheet.innerText()),
	);
	await w.finding(
		"#1774",
		"The network page shows \"Something went wrong\" when opened from the sidebar right after a run",
		async () => wentWrong > 0,
	);
}
