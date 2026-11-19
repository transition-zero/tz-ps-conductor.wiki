import { readFile } from "node:fs/promises";
import type { Locator } from "@playwright/test";
import type { Walk } from "./runner.ts";

const PROJECT = "Unit commitment";

type Values = Record<string, string>;
interface Component {
	type: "Bus" | "Load" | "Generator";
	name: string;
	values?: Values;
	ticks?: string[];
}

const ROLLING_LOAD = Array.from({ length: 6 }, () => [4000, 5000, 700, 800, 4000]).flat();
const ROLLING_COAL_STATUS = [1, 1, 0, 0, ...Array.from({ length: 5 }, () => [1, 1, 1, 0, 0]).flat(), 1];

export default async function (w: Walk) {
	const { page, expect } = w;
	const main = page.getByRole("main");
	const banner = page.getByRole("banner");
	const rail = page.getByRole("navigation", { name: "Projects" });
	let network = "";
	const heading = () => main.getByRole("heading", { name: network, level: 1 });

	async function toNetworkPage(name = network) {
		network = name;
		if (!(await heading().isVisible())) {
			const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			const link = rail.getByRole("link", { name: new RegExp(`^${escaped}\\s*(,\\s*unsaved changes)?$`) });
			await link.click();
		}
		await expect(heading()).toBeVisible();
	}

	async function toType(type: string) {
		await toNetworkPage();
		await main
			.getByRole("region", { name: "Components" })
			.getByRole("link", { name: new RegExp(`^${type}\\b`) })
			.click();
		await expect(main.getByRole("heading", { name: type, level: 1 })).toBeVisible();
	}

	async function pick(sheet: Locator, field: string, name: string) {
		await sheet.getByRole("combobox", { name: field, exact: true }).click();
		await page.getByRole("combobox", { name: `Find a name for ${field}` }).fill(name);
		await page.getByRole("option", { name, exact: true }).click();
		await expect(sheet.getByRole("combobox", { name: field, exact: true })).toHaveText(
			new RegExp(name),
		);
	}

	async function showAll(sheet: Locator) {
		const more = sheet.getByRole("button", { name: /^Show all \d+ fields$/ });
		if ((await more.count()) > 0) {
			await more.click();
		}
	}

	// Ticks first: the unit commitment fields appear only once Committable is ticked.
	async function fill(sheet: Locator, values: Values = {}, ticks: string[] = []) {
		for (const field of ticks) {
			const box = sheet.getByRole("checkbox", { name: new RegExp(`^${field}(,|$)`) });
			await box.click();
			await expect(box).toBeChecked();
		}
		for (const [field, value] of Object.entries(values)) {
			await sheet.getByRole("textbox", { name: field, exact: true }).fill(value);
		}
	}

	async function add(
		component: Component,
		hooks: { beforeShowAll?: (sheet: Locator) => Promise<void>; afterFill?: (sheet: Locator) => Promise<void> } = {},
	) {
		await toNetworkPage();
		await main.getByRole("button", { name: "Add component" }).click();
		await page.getByRole("menuitem", { name: component.type, exact: true }).click();
		const sheet = page.getByRole("dialog", { name: /^Add / });
		await sheet.getByRole("textbox", { name: "Name", exact: true }).fill(component.name);
		if (component.type !== "Bus") {
			await pick(sheet, "Bus", "bus");
		}
		await hooks.beforeShowAll?.(sheet);
		await showAll(sheet);
		await fill(sheet, component.values, component.ticks);
		await hooks.afterFill?.(sheet);
		await sheet.getByRole("button", { name: "Add to draft" }).click();
		await expect(sheet).toBeHidden();
	}

	async function edit(name: string, values: Values, ticks: string[] = [], shot?: string) {
		await main.getByRole("button", { name: `Edit ${name}`, exact: true }).click();
		const sheet = page.getByRole("dialog", { name: `Edit ${name}` });
		await showAll(sheet);
		await fill(sheet, values, ticks);
		const apply = sheet.getByRole("button", { name: "Apply to draft" });
		if (shot !== undefined) {
			await w.shot(shot, apply);
		}
		await apply.click();
		await expect(sheet).toBeHidden();
	}

	async function saveDraft(title: string, shot?: string) {
		const draft = page.getByRole("region", { name: "Draft" });
		const save = draft.getByRole("button", { name: "Save version…" });
		if (shot !== undefined) {
			await w.shot(shot, save);
		}
		await save.click();
		const dialog = page.getByRole("dialog", { name: "Save a new version" });
		await dialog.getByRole("textbox", { name: "Title" }).fill(title);
		await dialog.getByRole("button", { name: "Save version" }).click();
		await expect(dialog).toBeHidden();
		await expect(draft).toBeHidden();
	}

	async function createNetwork(name: string, hours: number, shot?: string) {
		const newNetwork = banner.getByRole("button", { name: "New network" });
		if (!(await newNetwork.isVisible())) {
			await rail.getByRole("link", { name: PROJECT, exact: true }).click();
			await expect(main.getByRole("heading", { name: PROJECT, level: 1 })).toBeVisible();
		}
		await newNetwork.click();
		const dialog = page.getByRole("dialog", { name: "New network" });
		await dialog.getByLabel("Name").fill(name);
		const axis = dialog.getByRole("group", { name: "Time axis" });
		await axis.getByRole("tab", { name: "Define" }).click();
		await axis.getByLabel("Starts").fill("2026-01-01T00:00");
		await axis.getByLabel("Length", { exact: true }).fill(String(hours));
		await axis.getByRole("combobox", { name: "Length unit" }).click();
		await page.getByRole("option", { name: "hours", exact: true }).click();
		await expect(axis.getByRole("status")).toHaveText(new RegExp(`^${hours} steps · 2026-01-01 00:00`));
		const create = dialog.getByRole("button", { name: "Create network" });
		if (shot !== undefined) {
			await w.shot(shot, create);
		}
		await create.click();
		network = name;
		await expect(heading()).toBeVisible();
	}

	async function saveAs(from: string, name: string, shot?: string) {
		await toNetworkPage(from);
		await banner.getByRole("button", { name: "Network actions" }).click();
		await page.getByRole("menuitem", { name: /^Save as new network/ }).click();
		const dialog = page.getByRole("dialog", { name: "Save as new network" });
		await dialog.getByRole("textbox", { name: "Name" }).fill(name);
		const save = dialog.getByRole("button", { name: "Save" });
		if (shot !== undefined) {
			await w.shot(shot, save);
		}
		await save.click();
		network = name;
		await expect(heading()).toBeVisible();
	}

	async function openSeriesPage(type: string, attribute: string) {
		await toType(type);
		await banner.getByRole("link", { name: "Edit series" }).or(banner.getByRole("button", { name: "Edit series" })).click();
		await chooseAttribute(attribute);
	}

	async function chooseAttribute(attribute: string) {
		const picker = main.getByRole("combobox", { name: "Attribute" });
		await expect(picker).toBeVisible();
		if (!(await picker.innerText()).startsWith(`${attribute} ·`)) {
			await picker.click();
			await page.getByRole("option", { name: new RegExp(`^${attribute} · `) }).click();
		}
		await expect(picker).toHaveText(new RegExp(`^${attribute} · `));
		await expect(main.getByRole("heading", { name: attribute, level: 1 })).toBeVisible();
	}

	const board = () => main.getByRole("grid", { name: "Series" });

	async function columnOf(component: string) {
		const headers = board().getByRole("columnheader");
		await expect(headers.filter({ hasText: component }).first()).toBeVisible();
		const texts = await headers.allInnerTexts();
		const index = texts.findIndex((text) => text.split("\n")[0].trim() === component);
		const colId = await headers.nth(index).getAttribute("col-id");
		if (colId === null) {
			throw new Error(`No column for ${component}`);
		}
		return colId;
	}

	// Types each value into the series board as a user does: Enter opens the cell's editor,
	// Enter writes it, and the down arrow moves to the next timestep.
	async function typeColumn(component: string, values: number[]) {
		const colId = await columnOf(component);
		const cell = (row: number) => board().locator(`[row-id="${row}"] [col-id="${colId}"]`);
		await cell(0).click();
		for (const [row, value] of values.entries()) {
			await page.keyboard.press("Enter");
			await expect(page.locator("input:focus")).toHaveCount(1);
			await page.keyboard.press("ControlOrMeta+a");
			await page.keyboard.type(String(value));
			await page.keyboard.press("Enter");
			await expect(cell(row)).toHaveText(new RegExp(`^${String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",?")}$`));
			if (row < values.length - 1) {
				await page.keyboard.press("ArrowDown");
			}
		}
	}

	async function saveSeriesDraft(title: string, shot?: string) {
		const bar = page.getByRole("region", { name: "Draft" });
		const save = bar.getByRole("button", { name: "Save version…" });
		if (shot !== undefined) {
			await w.shot(shot, save);
		}
		await save.click();
		const dialog = page.getByRole("dialog", { name: "Save a new version" });
		await dialog.getByRole("textbox", { name: "Title" }).fill(title);
		await dialog.getByRole("button", { name: "Save version" }).click();
		await expect(dialog).toBeHidden({ timeout: 60_000 });
		await expect(bar).toBeHidden();
	}

	async function typeSeries(type: string, attribute: string, columns: Record<string, number[]>, title: string, shots?: [string, string]) {
		await openSeriesPage(type, attribute);
		for (const [component, values] of Object.entries(columns)) {
			await typeColumn(component, values);
		}
		if (shots !== undefined) {
			await w.shot(shots[0], board());
		}
		await saveSeriesDraft(title, shots?.[1]);
	}

	async function openRunDialog() {
		await toNetworkPage();
		await banner.getByRole("button", { name: "Run…" }).click();
		const dialog = page.getByRole("alertdialog", { name: `Run ${network}?` });
		await expect(dialog.getByRole("combobox", { name: "Method" })).toBeVisible();
		return dialog;
	}

	async function follow(dialog: Locator, shot?: string) {
		const go = dialog.getByRole("button", { name: "Run", exact: true });
		await expect(go).toBeEnabled();
		if (shot !== undefined) {
			await w.shot(shot, go);
		}
		await go.click();
		await page.getByRole("link", { name: /^(Queued|Running)/ }).click();
		await expect(banner.getByText(/^(Succeeded|Failed)/).first()).toBeVisible({ timeout: 180_000 });
		await expect(banner.getByText(/^Succeeded/).first()).toBeVisible();
		const objective = main.getByRole("region", { name: "Objective" });
		await expect(objective).toContainText(/\d/);
		return objective;
	}

	async function run(expected: number, shots?: { dialog?: string; done?: string }) {
		const dialog = await openRunDialog();
		const objective = await follow(dialog, shots?.dialog);
		if (shots?.done !== undefined) {
			await w.shot(shots.done, objective);
		}
		const shown = (await objective.innerText()).match(/-?[\d,]+(\.\d+)?/g)?.at(-1) ?? "";
		w.result(`${network}: objective`, shown, expected);
	}

	// From a run's page: the results grid of a type, Outputs only, then one output's
	// series panel and its Open in grid, the series page at the results version.
	async function openResultSeries(
		type: string,
		component: string,
		attribute: string,
		shots?: [string, string],
		beforeOutputs?: () => Promise<void>,
		atChip?: () => Promise<void>,
	) {
		if (!(await main.getByRole("heading", { name: type, level: 1 }).isVisible())) {
			await main.getByRole("link", { name: "Components", exact: true }).click();
			await rail.getByRole("link", { name: new RegExp(`^${type}\\b`) }).first().click();
			await expect(main.getByRole("heading", { name: type, level: 1 })).toBeVisible();
		}
		await expect(main.locator(`[row-id="${component}"] [col-id="name"]`)).toBeVisible();
		await main.getByRole("button", { name: /^Columns/ }).click();
		await beforeOutputs?.();
		await page.getByRole("button", { name: "Outputs only" }).click();
		await page.keyboard.press("Escape");
		const chip = main.getByRole("button", { name: `Open the ${attribute} series of ${component}` });
		await expect(main.getByRole("columnheader").filter({ hasText: "output" }).first()).toBeVisible();
		// Walks right from the name with the arrow keys, as a user scrolls the grid, until
		// the attribute's cell has the focus; the grid then has it in view.
		const focused = () =>
			page.evaluate(() => document.activeElement?.closest("[col-id]")?.getAttribute("col-id") ?? null);
		await main.locator(`[row-id="${component}"] [col-id="name"]`).click();
		for (let step = 0; step < 80 && (await focused()) !== attribute; step++) {
			await page.keyboard.press("ArrowRight");
		}
		await expect(chip).toBeVisible();
		await atChip?.();
		if (shots !== undefined) {
			await w.shot(shots[0], chip);
		}
		await chip.click();
		if (shots !== undefined) {
			await w.finding("#2109", "A series chart clips its last time-axis label at the right edge", async () => {
				throw new Error("judged from the status panel shot: the chart draws its axes on a canvas");
			});
		}
		const panel = page.getByRole("dialog", { name: new RegExp(`^${component} · ${attribute}`) });
		const open = panel.getByRole("link", { name: "Open in grid" });
		await expect(panel.getByRole("grid", { name: "Timesteps" })).toBeVisible();
		if (shots !== undefined) {
			await w.shot(shots[1], open);
		}
		await open.click();
		await expect(main.getByRole("heading", { name: attribute, level: 1 })).toBeVisible();
	}

	async function download(): Promise<Record<string, number[]>> {
		const button = main.getByRole("button", { name: /^Download CSV of the/ });
		await expect(board().getByRole("gridcell").nth(1)).toContainText(/\d/);
		const [file] = await Promise.all([page.waitForEvent("download"), button.click()]);
		const text = await readFile(await file.path(), "utf8");
		const [header, ...rows] = text.trim().split(/\r?\n/).map((line) => line.split(","));
		const columns: Record<string, number[]> = {};
		header.slice(1).forEach((name, index) => {
			columns[name.replaceAll('"', "").replace(/ \[.*\]$/, "")] = rows.map((row) => {
				const cell = row[index + 1].replaceAll('"', "");
				return cell === "True" || cell === "true" ? 1 : cell === "False" || cell === "false" ? 0 : Number(cell);
			});
		});
		return columns;
	}

	// `tie` names the finding for a series that is not unique: another optimum at the same
	// objective is not a wrong answer, so it is recorded as that finding, not as a result.
	async function compare(attribute: string, expected: Record<string, number[]>, tie?: string) {
		await chooseAttribute(attribute);
		const read = await download();
		for (const [component, values] of Object.entries(expected)) {
			const shown = read[component] ?? [];
			const worst =
				shown.length === values.length
					? Math.max(...values.map((value, index) => Math.abs((shown[index] ?? Number.NaN) - value)))
					: Number.NaN;
			if (tie !== undefined) {
				await w.finding(
					tie,
					`${network}: ${component} ${attribute} is [${shown.join(", ")}], PyPSA's is [${values.join(", ")}], at the same objective`,
					async () => !(worst <= 1e-6),
				);
				continue;
			}
			w.result(`${network}: ${component} ${attribute} [${shown.join(", ")}], largest difference`, String(worst), 0, 1e-6);
		}
		return read;
	}

	// 1. Create the project
	w.step("Create the project", "**Projects → New project.** Name: `Unit commitment`. Press Enter.");
	await page.goto(new URL("/projects", page.url()).href);
	const newProject = banner.getByRole("button", { name: "New project" });
	await expect(newProject).toBeVisible();
	await newProject.click();
	const projectDialog = page.getByRole("dialog", { name: "New project" });
	await projectDialog.getByLabel("Name").fill(PROJECT);
	await w.shot("01-new-project", projectDialog.getByLabel("Name"));
	await projectDialog.getByLabel("Name").press("Enter");
	await expect(main.getByRole("heading", { name: PROJECT, level: 1 })).toBeVisible();

	// 2. Minimum part load: create the network
	w.step(
		"Minimum part load: create the network",
		"**New network.** Name: `Minimum part load`, Framework: PyPSA. Under **Time axis**, choose **Define**: from 1 Jan 2026 00:00, for 4 hours, hourly. Click **Create network**.",
	);
	await createNetwork("Minimum part load", 4, "02-new-network");

	// 3. Add the components
	w.step(
		"Add the components",
		"On the network page, **Add component** adds a bus, a load and two generators, coal and gas, with the values in the table. **Committable** is a common field; ticking it shows a **Unit commitment** section with the rest.",
	);
	await add({ type: "Bus", name: "bus" });
	await w.finding(
		"unfiled-14",
		"Add to draft leaves the network page for the type's grid",
		async () => {
			try {
				await expect.poll(() => page.url(), { timeout: 3_000 }).toContain("/components/");
				return true;
			} catch {
				return false;
			}
		},
	);
	await add({ type: "Load", name: "load" });
	await add(
		{ type: "Generator", name: "coal", values: { "P Nom": "10000", "Marginal Cost": "20", "P Min Pu": "0.3" }, ticks: ["Committable"] },
		{
			beforeShowAll: async (sheet) => {
				const quadraticUnit = sheet
					.getByRole("group")
					.filter({ has: page.getByRole("textbox", { name: "Marginal Cost Quadratic", exact: true }) })
					.last()
					.getByRole("group")
					.last();
				await w.finding(
					"#1711",
					"A long unit is cut off in the Add sheet: Marginal Cost Quadratic reads currency/MW…",
					async () =>
						quadraticUnit.evaluate((el) =>
							[el, ...el.querySelectorAll("*")].some((e) => e.scrollWidth > e.clientWidth),
						),
				);
				const committable = sheet.getByRole("checkbox", { name: /^Committable/ });
				await w.finding(
					"#1798",
					"Committable and the unit commitment fields are only under Show all fields",
					async () => (await committable.count()) === 0 || !(await committable.isVisible()),
				);
				await w.shot("03-show-all-fields", committable);
			},
			afterFill: async (sheet) => {
				await w.finding(
					"unfiled-34",
					"Min Up Time and the like are in snapshots, where the rest of the UI says timesteps",
					async () => /snapshots/.test(await sheet.innerText()),
				);
				await w.finding(
					"#1806",
					"No Initial Status field",
					async () =>
						(await sheet.getByRole("textbox", { name: /Initial Status/i }).count()) === 0 &&
						(await sheet.getByRole("checkbox", { name: /Initial Status/i }).count()) === 0,
				);
				const committable = sheet.getByRole("checkbox", { name: /^Committable/ });
				await committable.scrollIntoViewIfNeeded();
				await w.shot("04-add-coal", committable);
			},
		},
	);
	await add({
		type: "Generator",
		name: "gas",
		values: { "P Nom": "1000", "Marginal Cost": "70", "P Min Pu": "0.1" },
		ticks: ["Committable"],
	});

	// 4. Save the draft
	w.step(
		"Save the draft",
		"The draft bar reads 4 unsaved changes, and the network page lists the types in the draft. Click **Save version…** and save as `Minimum part load`.",
	);
	await toNetworkPage();
	await w.finding(
		"unfiled-16",
		"The network page says No components yet with a draft of 4 changes",
		async () => main.getByText("No components yet.").isVisible(),
	);
	await w.finding(
		"#1712",
		"History shows a raw request id (request urn:uuid:…) under a version with no description",
		async () => /urn:uuid:/.test(await main.getByRole("region", { name: "History" }).innerText()),
	);
	await saveDraft("Minimum part load", "05-draft");

	// 5. Type the demand series
	w.step(
		"Type the demand series",
		"Open **Load** and click **Add series** in load's P Set cell: the panel now offers **Start from the static value**. To type the values, click **Edit series**, choose **p_set**, click load's first cell, press Enter, type `4000` and press Enter; move down for 6000, 5000 and 800, then **Save version…**.",
	);
	await toType("Load");
	{
		await main.locator('[row-id="load"] [col-id="p_set"]').click();
		await main.getByRole("button", { name: /Add series/ }).first().click();
		const panel = page.getByRole("dialog", { name: "load · p_set" });
		const fromStatic = panel.getByRole("button", { name: "Start from the static value" });
		await expect(fromStatic).toBeVisible();
		await w.shot("06-no-series", fromStatic);
		await fromStatic.click();
		const first = panel.locator('[row-id="0"] [col-id="load"]');
		await first.click();
		await page.keyboard.type("4000", { delay: 150 });
		const editor = page.locator("input:focus");
		await expect(editor).toHaveCount(1);
		await w.finding(
			"#1783",
			"Typing into a selected cell of the series panel drops the keys: the editor opens on the old value",
			async () => (await editor.inputValue()) !== "4000",
		);
		await w.shot("07-panel-drops-keys", first);
		await page.keyboard.press("Escape");
		await w.finding(
			"#1779",
			"Escape in a series panel cell closes the whole panel instead of cancelling the edit",
			async () => {
				await expect(page.locator("input:focus")).toHaveCount(0);
				return !(await panel.isVisible());
			},
		);
		if (await panel.isVisible()) {
			await panel.getByRole("button", { name: "Done" }).click();
		}
	}
	await banner.getByRole("link", { name: "Edit series" }).or(banner.getByRole("button", { name: "Edit series" })).click();
	await chooseAttribute("p_set");
	await typeColumn("load", [4000, 6000, 5000, 800]);
	await w.finding(
		"unfiled-9",
		"A series cannot be typed in: a load with no series offers only Load from CSV",
		async () => !(await page.getByRole("region", { name: "Draft" }).isVisible()),
	);
	await w.shot("08-typed-series", board());
	await saveSeriesDraft("Demand", "09-series-draft");

	// 6. Run
	w.step(
		"Run",
		"**Run…** in the header. The Method is **Optimize**, the Solver `highs` and the Algorithm `Default`. Click **Run**, then the **Running** link. The run succeeds with objective 356,000.",
		{ clip: true },
	);
	{
		const dialog = await openRunDialog();
		await w.finding(
			"unfiled-33",
			"The run dialog says The solver linopy hands the model to",
			async () => (await dialog.innerText()).includes("linopy"),
		);
		await dialog.getByRole("combobox", { name: "Method" }).click();
		const methods = await page.getByRole("option").allInnerTexts();
		await w.shot("10-run-methods", page.getByRole("option").first());
		await page.keyboard.press("Escape");
		await w.finding("#1413", "No rolling horizon method", async () => !methods.some((m) => /rolling/i.test(m)));
		await expect(dialog).toBeVisible();
		const objective = await follow(dialog, "11-run-dialog");
		await w.shot("12-run-succeeded", objective);
		await w.finding(
			"#2105",
			"On a run's page, the run id's Copy button wraps onto a line of its own",
			async () => {
				const id = page.getByText(/^[0-9a-f]{32}$/).first();
				const copy = id.locator("xpath=following-sibling::button[1]");
				const idBox = await id.boundingBox();
				const copyBox = await copy.boundingBox();
				if (idBox === null || copyBox === null) {
					throw new Error("run id or its Copy button not found");
				}
				return copyBox.y > idBox.y + idBox.height / 2;
			},
		);
		const shown = (await objective.innerText()).match(/-?[\d,]+(\.\d+)?/g)?.at(-1) ?? "";
		w.result("Minimum part load: objective", shown, 356000);
	}

	// 7. Read the commitment
	w.step(
		"Read the commitment",
		"From the run page, open **Components → Generator** and click **Columns → Outputs only**. Move right to coal's Status chip, click it, then **Open in grid**: the page shows the status of coal and gas over time. The **Attribute** picker switches to p and start_up.",
	);
	await openResultSeries(
		"Generator",
		"coal",
		"status",
		["13-status-chip", "14-status-panel"],
		async () => {
			const status = page.getByRole("checkbox", { name: "Show Status", exact: true });
			await expect(status).toBeVisible();
			await w.finding(
				"#1713",
				"Status, Start Up and Shut Down are off in the default columns, after every input column",
				async () => !(await status.isChecked()),
			);
		},
		async () => {
			await w.finding(
				"#2108",
				"On a type's page after a run, the breadcrumb cuts the network and type names to a few letters",
				async () =>
					page.getByRole("navigation", { name: "breadcrumb" }).evaluateAll((navs) =>
						// scrollWidth rounds, and a cut name can read only 1 px wider, so this
						// measures the text itself against the box it has.
						navs.flatMap((nav) => [...nav.querySelectorAll("*")]).some((e) => {
							const style = getComputedStyle(e);
							if (style.textOverflow !== "ellipsis" || e.textContent === "") {
								return false;
							}
							const range = document.createRange();
							range.selectNodeContents(e);
							const room = e.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
							return range.getBoundingClientRect().width > room + 0.5;
						}),
					),
			);
			await w.finding(
				"#1799",
				"Start Up and Shut Down read 1 when they carry no cost, with no note",
				async () => {
					const header = main.locator('.ag-header-cell[col-id="start_up"]');
					if ((await header.count()) === 0) {
						throw new Error("the Start Up header is not rendered");
					}
					try {
						await expect(header.locator('[title*="Not events"]')).toHaveCount(1, { timeout: 5_000 });
						return false;
					} catch {
						return true;
					}
				},
			);
		},
	);
	await compare("status", { coal: [1, 1, 1, 0], gas: [0, 0, 0, 1] });
	await w.shot("15-status-grid", board());
	await compare("p", { coal: [4000, 6000, 5000, 0], gas: [0, 0, 0, 800] });
	await chooseAttribute("start_up");
	{
		const read = await download();
		await w.shot("16-start-up", board());
		w.result("Minimum part load: coal start_up, which PyPSA also sets to 1 with no cost", read.coal?.join(", ") === "0, 1, 1, 1" ? "1" : "0", 1);
	}
	await w.finding(
		"unfiled-29",
		"Series charts join the points with slopes and tick every 15 minutes for hourly data",
		async () => {
			throw new Error("judged from the status panel and grid shots");
		},
	);

	// 8. Minimum up time
	w.step(
		"Minimum up time",
		"On the network page, **Network actions → Save as new network…**, name `Minimum up time`. On **Generator**, click gas's **Edit** button, set Stand By Cost 50, Up Time Before 0 and Min Up Time 3, and click **Apply to draft**. On **Edit series**, type the load as 4000, 800, 5000, 3000: the draft holds both changes. Save the version and run: objective 306,150.",
	);
	await saveAs("Minimum part load", "Minimum up time", "17-save-as");
	await toType("Generator");
	await edit("gas", { "Stand By Cost": "50", "Up Time Before": "0", "Min Up Time": "3" }, [], "18-edit-gas");
	await openSeriesPage("Load", "p_set");
	await typeColumn("load", [4000, 800, 5000, 3000]);
	{
		const colId = await columnOf("load");
		const kept = await board().locator(`[row-id="0"] [col-id="${colId}"]`).innerText();
		const edited = await board().locator(`[row-id="3"] [col-id="${colId}"]`).innerText();
		await w.finding(
			"#1784",
			"An edited series cell reads 3000 while the saved cells beside it read 4,000",
			async () => kept.includes(",") !== edited.includes(","),
		);
	}
	await w.shot("19-edit-series", board());
	{
		const draftText = await page.getByRole("region", { name: "Draft" }).innerText();
		await w.finding(
			"#1095",
			"Series edits are not held with the component draft and saved with it",
			async () => !(/Generator/.test(draftText) && /p_set/.test(draftText)),
		);
	}
	await saveSeriesDraft("Minimum up time", "20-save-series");
	await run(306150);
	await openResultSeries("Generator", "coal", "status");
	await compare("status", { coal: [1, 0, 1, 1], gas: [1, 1, 1, 0] });
	await compare("p", { coal: [3900, 0, 4900, 3000], gas: [100, 800, 100, 0] });

	// 9. Minimum down time
	w.step(
		"Minimum down time",
		"**Save as new network…** from `Minimum part load`, name `Minimum down time`. Edit coal: Min Down Time 2, Down Time Before 1; gas: P Nom 4000. Type the load as 3000, 800, 3000, 8000 and run: objective 486,000. Coal is off for the first two timesteps.",
	);
	await saveAs("Minimum part load", "Minimum down time");
	await toType("Generator");
	await edit("coal", { "Min Down Time": "2", "Down Time Before": "1" });
	await edit("gas", { "P Nom": "4000" });
	await saveDraft("Coal minimum down time");
	await typeSeries("Load", "p_set", { load: [3000, 800, 3000, 8000] }, "Demand for minimum down time");
	await run(486000);
	await openResultSeries("Generator", "coal", "status");
	await compare("status", { coal: [0, 0, 1, 1], gas: [1, 1, 0, 0] });
	await w.shot("21-down-time-status", board());
	await compare("p", { coal: [0, 0, 3000, 8000], gas: [3000, 800, 0, 0] });

	// 10. Start-up and shut-down costs
	w.step(
		"Start-up and shut-down costs",
		"**Save as new network…** from `Minimum down time`, name `Start-up and shut-down costs`. Edit coal: Down Time Before 0, Start Up Cost 5000; gas: Shut Down Cost 25. Run: objective 491,025. **Open statistics**: Start Up Opex reads coal's 5,000 and Shut Down Opex gas's 25. **Add custom statistic** counts coal's start-ups: `sum(Generator[\"coal\"].start_up)` is 1.",
	);
	await saveAs("Minimum down time", "Start-up and shut-down costs");
	await toType("Generator");
	await edit("coal", { "Down Time Before": "0", "Start Up Cost": "5000" });
	await edit("gas", { "Shut Down Cost": "25" });
	await saveDraft("Start-up and shut-down costs");
	await run(491025);
	await openResultSeries("Generator", "coal", "start_up");
	await compare("start_up", { coal: [0, 0, 1, 0] });
	await compare("shut_down", { coal: [1, 0, 0, 0], gas: [0, 0, 1, 0] });
	await toNetworkPage();
	{
		await main.getByRole("link", { name: "Open statistics" }).click();
		const addStatistic = main.getByRole("button", { name: "Add custom statistic" });
		await expect(addStatistic).toBeVisible({ timeout: 30_000 });
		const builtIn = main.getByRole("region", { name: "Built-in statistics" });
		await expect(builtIn.getByRole("table").or(builtIn.getByRole("grid")).first()).toBeVisible({ timeout: 30_000 });
		await expect(builtIn).toContainText(/opex/i);
		await w.shot("22-statistics", builtIn);
		const builtInText = await builtIn.innerText();
		await w.finding(
			"#1804",
			"Built-in opex adds the start-up cost to fuel cost with no split",
			async () => !/start.?up/i.test(builtInText),
		);
		await w.finding(
			"#2104",
			"Built-in statistics cut off their headers and put Opex past the right edge at 1440 px",
			async () =>
				builtIn.getByRole("grid").first().evaluate((el) =>
					[...el.querySelectorAll("*")].some(
						(e) => getComputedStyle(e).overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1,
					),
				),
		);
		const measure = async (component: string, label: RegExp) => {
			const header = builtIn.locator(".ag-header-cell").filter({ hasText: label }).first();
			await builtIn.getByRole("grid").first().hover();
			for (let i = 0; i < 30 && (await header.count()) === 0; i++) {
				await page.mouse.wheel(300, 0);
			}
			const colId = await header.getAttribute("col-id");
			const rowId = await builtIn
				.getByRole("gridcell", { name: component, exact: true })
				.locator("xpath=ancestor-or-self::*[@row-id][1]")
				.getAttribute("row-id");
			const cell = builtIn.locator(`[row-id="${rowId}"] [col-id="${colId}"]`).first();
			await expect(cell).toContainText(/\d/);
			const unit = ((await header.innerText()).trim().split("\n").at(-1) ?? "").split(" · ")[0];
			return `${(await cell.innerText()).trim()} ${unit}`;
		};
		const coalStartUp = await measure("coal", /^\s*Start Up Opex/);
		const gasShutDown = await measure("gas", /^\s*Shut Down Opex/);
		const coalOpex = await measure("coal", /^\s*Opex/);
		const gasOpex = await measure("gas", /^\s*Opex/);
		await w.shot("23-statistics-costs", builtIn.locator(".ag-header-cell").filter({ hasText: /^\s*Start Up Opex/ }).first());
		w.result("Start-up and shut-down costs: coal start-up cost", coalStartUp, 5000);
		w.result("Start-up and shut-down costs: gas shut-down cost", gasShutDown, 25);
		w.result("Start-up and shut-down costs: coal opex", coalOpex, 225000);
		w.result("Start-up and shut-down costs: gas opex", gasOpex, 266025);
		const panel = page.getByRole("dialog", { name: "Add custom statistic" });
		await expect(async () => {
			if (!(await panel.isVisible())) {
				await addStatistic.click();
			}
			await expect(panel).toBeVisible({ timeout: 2_000 });
		}).toPass();
		await panel.getByRole("textbox", { name: "Name" }).fill("coal_start_ups");
		await panel.getByLabel("Expression").fill('sum(Generator["coal"].start_up)');
		await expect(panel).toBeVisible();
		const previewed = panel.getByRole("region", { name: "Value" });
		await expect(previewed).toHaveAttribute("aria-busy", "false", { timeout: 30_000 });
		await expect(previewed).toContainText(/Run [0-9a-f]{8}\s*-?\d/, { timeout: 30_000 });
		const save = panel.getByRole("button", { name: "Save" });
		await w.shot("24-start-ups-statistic", previewed);
		const previewText = (await previewed.innerText()).split("\n").filter((line) => line.trim() !== "");
		w.result("Start-up and shut-down costs: coal_start_ups preview", previewText.at(-1) ?? "", 1);
		await save.click();
		await expect(panel).toBeHidden({ timeout: 30_000 });
		await toNetworkPage();
		await expect(main.getByRole("region", { name: "History" }).getByRole("listitem").first()).toBeVisible();
		await w.finding(
			"#2106",
			"Saving a custom statistic adds a version titled replace derived values",
			async () => {
				await page.reload();
				const history = main.getByRole("region", { name: "History" });
				await expect(history).toContainText("current");
				return /replace derived values/.test(await history.innerText());
			},
		);
	}

	// 11. Time-varying start-up and shut-down costs
	w.step(
		"Time-varying start-up and shut-down costs",
		"**New network** `Time-varying start-up costs`, 5 hours, with a bus, a load and two committable generators. On **Edit series**, type the load and cheap-committable's Start Up Cost and Shut Down Cost as series. Run: objective 40. cheap-committable starts where starting is free.",
	);
	await createNetwork("Time-varying start-up costs", 5);
	await add({ type: "Bus", name: "bus" });
	await add({ type: "Load", name: "load" });
	await add({
		type: "Generator",
		name: "cheap-committable",
		values: { "P Nom": "10", "Marginal Cost": "0", "P Min Pu": "0.01", "Stand By Cost": "10", "Up Time Before": "0", "Down Time Before": "0" },
		ticks: ["Committable"],
	});
	await add({
		type: "Generator",
		name: "expensive-fallback",
		values: { "P Nom": "10", "Marginal Cost": "100", "Start Up Cost": "0.1", "Shut Down Cost": "0.1" },
		ticks: ["Committable"],
	});
	await toNetworkPage();
	await saveDraft("Time-varying start-up costs");
	await openSeriesPage("Load", "p_set");
	await typeColumn("load", [0, 0.1, 10, 0.1, 0.1]);
	await saveSeriesDraft("Demand");
	await openSeriesPage("Generator", "start_up_cost");
	await typeColumn("cheap-committable", [0, 0, 100, 100, 100]);
	await w.shot("25-start-up-cost-series", board());
	await chooseAttribute("shut_down_cost");
	await typeColumn("cheap-committable", [100, 100, 100, 100, 0]);
	await saveSeriesDraft("Start-up and shut-down cost series", "26-save-cost-series");
	await run(40);
	await openResultSeries("Generator", "cheap-committable", "status");
	// The last hour is a tie: 10 of stand-by cost, or 0.1 MW from expensive-fallback at 100.
	await compare("status", { "cheap-committable": [0, 1, 1, 1, 1] }, "#2369");
	await compare("p", { "cheap-committable": [0, 0.1, 10, 0.1, 0.1] }, "#2369");
	await compare("start_up", { "cheap-committable": [1, 1, 0, 0, 0] });
	await compare("shut_down", { "cheap-committable": [0, 0, 0, 0, 1] });

	// 12. Ramp limits
	w.step(
		"Ramp limits",
		"**New network** `Ramp limits`, 6 hours. Neither generator is committable; coal has Ramp Limit Up 0.1 and Ramp Limit Down 0.2, under **Show all 45 fields**. Type the load and run: objective 950,000. Coal climbs 1,000 MW a timestep and falls 2,000 MW.",
	);
	await createNetwork("Ramp limits", 6);
	await add({ type: "Bus", name: "bus" });
	await add({ type: "Load", name: "load" });
	await add({
		type: "Generator",
		name: "coal",
		values: { "P Nom": "10000", "Marginal Cost": "20", "Ramp Limit Up": "0.1", "Ramp Limit Down": "0.2" },
	});
	await add({ type: "Generator", name: "gas", values: { "P Nom": "4000", "Marginal Cost": "70" } });
	await toNetworkPage();
	await saveDraft("Ramp limits");
	await typeSeries("Load", "p_set", { load: [4000, 7000, 7000, 7000, 7000, 3000] }, "Demand");
	await run(950000);
	await openResultSeries("Generator", "coal", "p");
	await compare("p", { coal: [4000, 5000, 6000, 7000, 5000, 3000], gas: [0, 2000, 1000, 0, 2000, 0] });
	await w.shot("27-ramp-coal-p", board());

	// 13. Ramp limits with expansion
	w.step(
		"Ramp limits with expansion",
		"**Save as new network…** from `Ramp limits`, name `Ramp limits with expansion`. Edit coal: tick **P Nom Extendable**, Capital Cost 100, P Nom 0. Run: objective 1,675,000, and coal's P Nom Opt is 5,000 MW.",
	);
	await saveAs("Ramp limits", "Ramp limits with expansion");
	await toType("Generator");
	await edit("coal", { "Capital Cost": "100", "P Nom": "0" }, ["P Nom Extendable"], "28-coal-extendable");
	await saveDraft("Coal extendable");
	await run(1675000);
	{
		await main.getByRole("link", { name: "Components", exact: true }).click();
		await rail.getByRole("link", { name: /^Generator\b/ }).first().click();
		await expect(main.getByRole("heading", { name: "Generator", level: 1 })).toBeVisible();
		await w.finding(
			"#1773",
			"Right after a run succeeds, the results page header still says Running, with Cancel run",
			async () => banner.getByText(/^Running/).first().isVisible(),
		);
		await main.getByRole("button", { name: /^Columns/ }).click();
		await page.getByRole("button", { name: "Outputs only" }).click();
		await page.keyboard.press("Escape");
		const cell = main.locator('[row-id="coal"] [col-id="p_nom_opt"]');
		await expect(cell).toContainText(/\d/);
		await w.shot("29-p-nom-opt", cell);
		w.result("Ramp limits with expansion: coal P Nom Opt", await cell.innerText(), 5000);
	}
	await openResultSeries("Generator", "coal", "p");
	await compare("p", { coal: [4000, 4500, 5000, 5000, 4000, 3000] });

	// 14. Ramp limits at start-up and shut-down
	w.step(
		"Ramp limits at start-up and shut-down",
		"**New network** `Ramp limits at start-up and shut-down`, 7 hours. Coal is committable, with Ramp Limit Start Up 0.1 and Ramp Limit Shut Down 0.15. Type the load and run: objective 1,149,000. Coal starts at 1,000 MW and holds 1,500 MW before it shuts down.",
	);
	await createNetwork("Ramp limits at start-up and shut-down", 7);
	await add({ type: "Bus", name: "bus" });
	await add({ type: "Load", name: "load" });
	await add({
		type: "Generator",
		name: "coal",
		values: {
			"P Nom": "10000",
			"Marginal Cost": "20",
			"P Min Pu": "0.05",
			"Ramp Limit Up": "0.2",
			"Ramp Limit Down": "0.25",
			"Ramp Limit Start Up": "0.1",
			"Ramp Limit Shut Down": "0.15",
		},
		ticks: ["Committable"],
	});
	await add({ type: "Generator", name: "gas", values: { "P Nom": "10000", "Marginal Cost": "70" } });
	await toNetworkPage();
	await saveDraft("Ramp limits at start-up and shut-down");
	await typeSeries("Load", "p_set", { load: [0, 200, 7000, 7000, 7000, 2000, 0] }, "Demand");
	await run(1149000);
	await openResultSeries("Generator", "coal", "p");
	await compare("p", { coal: [0, 0, 1000, 3000, 4000, 1500, 0], gas: [0, 200, 6000, 4000, 3000, 500, 0] });
	await w.shot("30-start-up-ramp-p", board());
	await compare("status", { coal: [0, 0, 1, 1, 1, 1, 0] });

	// 15. Rolling horizon
	w.step(
		"Rolling horizon",
		"**New network** `Rolling horizon`, 30 hours, with committable coal and gas as in the table. Type the load, 4000, 5000, 700, 800, 4000 six times, and run: objective 2,227,450. The UI solves all 30 timesteps as one problem; upstream solves six overlapping windows.",
	);
	await createNetwork("Rolling horizon", 30);
	await add({ type: "Bus", name: "bus" });
	await add({ type: "Load", name: "load" });
	await add({
		type: "Generator",
		name: "coal",
		values: {
			"P Nom": "10000",
			"Marginal Cost": "20",
			"P Min Pu": "0.3",
			"Min Up Time": "3",
			"Min Down Time": "2",
			"Up Time Before": "1",
			"Ramp Limit Up": "1",
			"Ramp Limit Down": "1",
			"Ramp Limit Start Up": "1",
			"Ramp Limit Shut Down": "1",
			"Start Up Cost": "200",
			"Shut Down Cost": "150",
		},
		ticks: ["Committable"],
	});
	await add({
		type: "Generator",
		name: "gas",
		values: {
			"P Nom": "1000",
			"Marginal Cost": "70",
			"P Min Pu": "0.1",
			"Min Up Time": "3",
			"Up Time Before": "2",
			"Start Up Cost": "50",
			"Shut Down Cost": "20",
		},
		ticks: ["Committable"],
	});
	await toNetworkPage();
	await w.finding(
		"unfiled-26",
		"The sidebar cuts network names short",
		async () =>
			rail.getByRole("link", { name: "Ramp limits at start-up and shut-down", exact: true }).evaluate((el) =>
				[el, ...el.querySelectorAll("*")].some((e) => e.scrollWidth > e.clientWidth + 1),
			),
	);
	await w.shot("31-rail", rail.getByRole("link", { name: "Ramp limits at start-up and shut-down", exact: true }));
	await saveDraft("Rolling horizon");
	await typeSeries("Load", "p_set", { load: ROLLING_LOAD }, "Demand", ["32-rolling-load", "33-save-rolling-load"]);
	await run(2227450);
	await openResultSeries("Generator", "coal", "status");
	await compare("status", { coal: ROLLING_COAL_STATUS });
	await w.shot("34-rolling-status", board());

	// 16. Run again with a MIP gap
	w.step(
		"Run again with a MIP gap",
		"On the solved `Rolling horizon`, **Run…** says the version is already solved with these options, and **Run** is off. Open **Advanced**, set **MIP gap** to 0.5, and **Run** is on again. The log shows the 50% tolerance, and the objective is still 2,227,450.",
		{ clip: true },
	);
	{
		await toNetworkPage();
		const latest = main.getByRole("region", { name: "Latest run" });
		await expect(latest).toContainText(/\d/);
		await w.shot("35-latest-run", latest);
		const dialog = await openRunDialog();
		const go = dialog.getByRole("button", { name: "Run", exact: true });
		const repeated = dialog.getByRole("status").filter({ hasText: /already solved/ });
		await expect(repeated).toBeVisible();
		await w.shot("36-already-solved", repeated);
		await dialog.getByRole("button", { name: "Advanced" }).click();
		const linearized = dialog.getByRole("checkbox", { name: "Linearised unit commitment" });
		await linearized.click();
		await w.finding(
			"unfiled-10",
			"Run is greyed out on a solved version, so another MIP gap or Linearised unit commitment needs a copy",
			async () => !(await go.isEnabled()),
		);
		await linearized.click();
		await expect(go).toBeDisabled();
		const gap = dialog.getByLabel("MIP gap", { exact: true });
		await gap.fill("0.5");
		await gap.scrollIntoViewIfNeeded();
		await w.shot("37-mip-gap", gap);
		const objective = await follow(dialog);
		const log = main.getByRole("log", { name: "Solver output" });
		await expect(log).toContainText("tolerance: 50%");
		await log.getByText("tolerance: 50%").scrollIntoViewIfNeeded();
		await w.shot("38-mip-gap-log", log.getByText("tolerance: 50%"));
		const shown = (await objective.innerText()).match(/-?[\d,]+(\.\d+)?/g)?.at(-1) ?? "";
		w.result("Rolling horizon, MIP gap 0.5: objective", shown, 2227450);
	}
}
