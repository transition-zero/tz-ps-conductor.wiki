import { readFile } from "node:fs/promises";
import type { Locator } from "@playwright/test";
import type { Walk } from "./runner.ts";

const PROJECT = "Unit commitment";

type Values = Record<string, string>;
type Plural = "buses" | "loads" | "generators";
interface Component {
	type: Plural;
	name: string;
	values?: Values;
	switches?: string[];
}

const ROLLING_LOAD = Array.from({ length: 6 }, () => [4000, 5000, 700, 800, 4000]).flat();
const ROLLING_COAL_STATUS = [1, 1, 0, 0, ...Array.from({ length: 5 }, () => [1, 1, 1, 0, 0]).flat(), 1];

const TYPE_LINK: Record<Plural, string> = { buses: "Buses", loads: "Loads", generators: "Generators" };

export default async function (w: Walk) {
	const { page, expect } = w;
	page.setDefaultTimeout(30_000);
	// The runner's shot waits for every finite animation to end. A paused one never does, so
	// each shot first finishes what is still pending.
	const shoot = w.shot.bind(w);
	w.shot = async (name, highlight) => {
		const stuck = await page.evaluate(() =>
			document
				.getAnimations()
				.filter((a) => a.effect?.getComputedTiming().endTime !== Infinity && a.playState !== "finished")
				.map((a) => {
					const label = `${a.constructor.name} ${(a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? ""} ${a.playState}`;
					a.finish();
					return label;
				}),
		);
		if (stuck.length > 0) {
			console.error(name, stuck);
		}
		await shoot(name, highlight);
	};
	const main = page.getByRole("main");
	const banner = page.getByRole("banner");
	let network = "";

	const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const heading = () => main.getByRole("heading", { name: network, level: 1 });

	async function toNetwork(name = network) {
		network = name;
		const switcher = banner.getByRole("button", { name: /^Network .*, switch network$/ });
		if (!(await switcher.innerText()).trim().startsWith(name) || !(await switcher.isVisible())) {
			await switcher.click();
			await page.getByRole("menuitem", { name, exact: true }).click();
		}
		await expect(banner.getByRole("button", { name: `Network ${name}, switch network` })).toBeVisible();
	}

	async function toTab(tab: "Overview" | "Components" | "Statistics" | "Visualisation") {
		await main.getByRole("navigation", { name: "Network" }).getByRole("link", { name: tab, exact: true }).click();
	}

	async function toType(type: Plural) {
		await toNetwork();
		if (!(await main.getByRole("navigation", { name: "Component types" }).isVisible())) {
			await toTab("Components");
		}
		await main
			.getByRole("navigation", { name: "Component types" })
			.getByRole("link", { name: new RegExp(`^${TYPE_LINK[type]}\\b`) })
			.click();
		await expect(main.getByRole("grid", { name: TYPE_LINK[type] })).toBeVisible();
	}

	const grid = (type: Plural) => main.getByRole("grid", { name: TYPE_LINK[type] });
	const cellOf = (scope: Locator, row: string, column: string) => scope.locator(`[row-id="${row}"] [col-id="${column}"]`);

	// A row added in a draft has a generated grid id, so a component's row is found by its name.
	async function rowCell(scope: Locator, row: string, column: string) {
		const name = scope
			.locator('[col-id="name"]')
			.and(scope.getByRole("gridcell", { name: new RegExp(`(^|\\s)${escape(row)}$`) }))
			.first();
		await expect(name).toBeVisible();
		const id = await name.evaluate((el) => el.closest("[row-id]")?.getAttribute("row-id"));
		return cellOf(scope, id ?? row, column).first();
	}

	// The form's sections open collapsed, and a collapsed one holds no fields.
	async function openSections(form: Locator) {
		const headers = form.getByRole("button").filter({ hasText: /of \d+ set/ });
		for (let index = 0; index < (await headers.count()); index++) {
			const header = headers.nth(index);
			if ((await header.getAttribute("aria-expanded")) === "false") {
				await header.click();
			}
		}
	}

	async function fill(form: Locator, values: Values = {}, switches: string[] = []) {
		await openSections(form);
		for (const name of switches) {
			const toggle = form.getByRole("switch", { name, exact: true });
			await toggle.click();
			await expect(toggle).toBeChecked();
		}
		for (const [field, value] of Object.entries(values)) {
			await form.getByRole("textbox", { name: field, exact: true }).fill(value);
		}
	}

	async function add(component: Component, hooks: { afterFill?: (form: Locator) => Promise<void> } = {}) {
		await toType(component.type);
		await main.getByRole("button", { name: `More ways to add ${component.type}` }).click();
		await page.getByRole("menuitem", { name: "Add in a panel…" }).click();
		const form = page.getByRole("form", { name: `Add ${component.type}` });
		await form.getByRole("textbox", { name: "Name", exact: true }).fill(component.name);
		if (component.type !== "buses") {
			// The form picks the only bus itself.
			const bus = form.getByRole("combobox", { name: /^bus\b/ });
			await expect(bus).toBeVisible();
			const shown = await bus.evaluate((el) => (el instanceof HTMLInputElement ? el.value : (el.textContent ?? "")).trim());
			if (shown !== "bus") {
				await bus.fill("bus");
				await page.getByRole("option", { name: "bus", exact: true }).click();
			}
		}
		await fill(form, component.values, component.switches);
		await hooks.afterFill?.(form);
		await form.getByRole("button", { name: "Add to draft" }).click();
		await expect(form).toBeHidden();
		await rowCell(grid(component.type), component.name, "name");
	}

	async function edit(type: Plural, name: string, values: Values, switches: string[] = [], shot?: string) {
		await toType(type);
		await (await rowCell(grid(type), name, "name")).click({ button: "right" });
		await page.getByRole("menuitem", { name: "Edit…" }).click();
		const form = page.getByRole("form", { name, exact: true });
		await fill(form, values, switches);
		const apply = form.getByRole("button", { name: "Apply to draft" });
		if (shot !== undefined) {
			await w.shot(shot, apply);
		}
		await apply.click();
		await expect(form).toBeHidden();
	}

	async function saveVersion(title: string, shot?: string) {
		const save = main.getByRole("button", { name: "Save version", exact: true });
		if (shot !== undefined) {
			await w.shot(shot, save);
		}
		await save.click();
		const dialog = page.getByRole("dialog", { name: "Save a new version" });
		await dialog.getByRole("textbox", { name: "Title" }).fill(title);
		await dialog.getByRole("button", { name: /^Save v\d+$/ }).click();
		await expect(dialog).toBeHidden({ timeout: 60_000 });
		await expect(banner.getByRole("button", { name: /Draft/ })).toHaveCount(0);
	}

	async function toProject() {
		await banner.getByRole("button", { name: /^Project .*, switch project$/ }).click();
		await page.getByRole("menuitem", { name: PROJECT, exact: true }).click();
		await expect(main.getByRole("heading", { name: PROJECT, level: 1 })).toBeVisible();
	}

	async function createNetwork(name: string, hours: number, shot?: string) {
		await toProject();
		await main.getByRole("button", { name: "New network", exact: true }).click();
		const dialog = page.getByRole("dialog", { name: "New network" });
		await dialog.getByLabel("Name").fill(name);
		const axis = dialog.getByRole("group", { name: "Time axis" });
		await axis.getByRole("button", { name: "Define" }).click();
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

	async function makeCopy(from: string, name: string, shot?: string) {
		await toNetwork(from);
		await main.getByRole("button", { name: "Network menu" }).click();
		await page.getByRole("menuitem", { name: "Make a copy…" }).click();
		const dialog = page.getByRole("dialog", { name: "Make a copy" });
		await dialog.getByRole("textbox", { name: "Name" }).fill(name);
		const copy = dialog.getByRole("button", { name: "Make a copy" });
		if (shot !== undefined) {
			await w.shot(shot, copy);
		}
		await copy.click();
		await expect(dialog).toBeHidden();
		network = name;
		await expect(heading()).toBeVisible();
	}

	// Opens a component's series panel from its cell, starting the series from the static
	// value when it has none. The grid draws only the columns near its view, so the arrow
	// keys walk to the cell from the name, as a user scrolls.
	async function openPanel(type: Plural, component: string, attribute: string, shot?: string) {
		await toType(type);
		const cell = await rowCell(grid(type), component, attribute);
		await (await rowCell(grid(type), component, "name")).click();
		const focused = () => page.evaluate(() => document.activeElement?.closest("[col-id]")?.getAttribute("col-id") ?? null);
		for (let step = 0; step < 60 && (await focused()) !== attribute; step++) {
			await page.keyboard.press("ArrowRight");
		}
		const chip = cell.getByRole("button", { name: /^Series · / });
		if ((await chip.count()) > 0) {
			await chip.click();
		} else {
			await cell.hover();
			const start = cell.getByRole("button", { name: `Add series for ${attribute} of ${component}` });
			if (shot !== undefined) {
				await w.shot(shot, start);
			}
			await start.click();
		}
		const panel = page.getByRole("region", { name: component, exact: true });
		await expect(panel.getByRole("grid", { name: `Values of ${attribute}` })).toBeVisible();
		return panel;
	}

	const valueAt = (panel: Locator, step: number) => cellOf(panel, String(step), "value");
	const shownAs = (value: number) => new RegExp(`^${String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",?").replace(".", "\\.")}(\\s|Edited|$)`);

	// Types each value at a person's pace: a key on a selected cell opens its editor, and
	// Enter writes it and moves down a timestep.
	async function typeValues(panel: Locator, values: number[], from = 0) {
		await valueAt(panel, from).click();
		for (const [offset, value] of values.entries()) {
			const row = from + offset;
			await page.keyboard.type(String(value), { delay: 100 });
			await page.keyboard.press("Enter");
			await expect(valueAt(panel, row)).toHaveText(shownAs(value));
		}
	}

	async function typeSeries(type: Plural, component: string, attribute: string, values: number[]) {
		const panel = await openPanel(type, component, attribute);
		await typeValues(panel, values);
		await panel.getByRole("button", { name: "Close" }).click();
		await expect(panel).toBeHidden();
	}

	async function solve(expected: number, shots?: { dialog?: string; done?: string }) {
		await toNetwork();
		await main.getByRole("button", { name: "Solve", exact: true }).click();
		const dialog = page.getByRole("dialog", { name: `Solve ${network}?` });
		const go = dialog.getByRole("button", { name: "Solve", exact: true });
		await expect(go).toBeEnabled();
		if (shots?.dialog !== undefined) {
			await w.shot(shots.dialog, go);
		}
		await go.click();
		await expect(dialog).toBeHidden();
		return settle(expected, shots?.done);
	}

	async function settle(expected: number, shot?: string, label = `${network}: objective`) {
		await expect(main.getByRole("button", { name: /^(Succeeded|Failed)/ })).toBeVisible({ timeout: 180_000 });
		await expect(main.getByRole("button", { name: /^Succeeded/ })).toBeVisible();
		const outcome = main.getByRole("region", { name: "Outcome" });
		await expect(outcome).toContainText(/Objective/);
		if (shot !== undefined) {
			await w.shot(shot, outcome);
		}
		const text = await outcome.innerText();
		const shown = text.match(/Objective\s*(-?[\d,.]+(\s*×\s*10[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)?)/)?.[1] ?? "";
		const scientific = shown.match(/^(-?[\d.]+)\s*×\s*10([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)$/);
		if (scientific === null) {
			w.result(label, shown, expected);
		} else {
			const exponent = [...scientific[2]].map((c) => (c === "⁻" ? "-" : String("⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)))).join("");
			// Four significant figures are all the Outcome shows of a large objective.
			w.result(`${label} (shown as ${shown})`, `${scientific[1]}e${exponent}`, expected, 5e-4);
			await w.finding(
				"#2754",
				"The Solve page shows an objective of a million or more to four significant figures only, as 2.227 × 10⁶",
				async () => !(await outcome.innerText()).includes(expected.toLocaleString("en-GB")),
			);
		}
		return outcome;
	}

	// From the solve page, the results version's Generators grid, then the series page
	// that the p column's series count opens.
	async function toResults() {
		await main.getByRole("link", { name: "View results" }).click();
		await toType("generators");
		await expect(banner.getByRole("button", { name: /Optimize run of v\d+/ })).toBeVisible();
	}

	async function toResultSeries(attribute: string) {
		await toResults();
		await main.locator('.ag-header-cell[col-id="p"]').getByRole("link", { name: /series$/ }).click();
		await chooseAttribute(attribute);
	}

	async function chooseAttribute(attribute: string) {
		const picker = main.getByRole("combobox", { name: "Attribute" });
		await expect(picker).toBeVisible();
		// The trigger's text ends in its arrow, ▼.
		if ((await picker.innerText()).replace(/\W+$/, "") !== attribute) {
			await picker.click();
			await page.getByRole("option", { name: attribute, exact: true }).click();
		}
		await expect(picker).toHaveText(new RegExp(`^${attribute}\\W*$`));
		await expect(values().getByRole("gridcell").nth(1)).toContainText(/\d/);
	}

	const values = () => main.getByRole("grid", { name: "Values" });

	async function statCell(component: string, column: string) {
		const table = main.getByRole("region", { name: "Built-in statistics" });
		const header = table.getByRole("columnheader", { name: new RegExp(`^${column}\\b`) });
		await expect(header).toBeVisible();
		const index = await header.getAttribute("aria-colindex");
		const row = table.getByRole("row").filter({ has: page.getByRole("gridcell", { name: component, exact: true }) });
		return row.locator(`[aria-colindex="${index}"]`).first();
	}

	async function stat(component: string, column: string) {
		const target = await statCell(component, column);
		await expect(target).toContainText(/\d/, { timeout: 60_000 });
		return (await target.innerText()).trim();
	}

	async function download(): Promise<Record<string, number[]>> {
		const [file] = await Promise.all([
			page.waitForEvent("download"),
			main.getByRole("button", { name: "Download CSV", exact: true }).click(),
		]);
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
		for (const [component, want] of Object.entries(expected)) {
			const shown = read[component] ?? [];
			const worst =
				shown.length === want.length
					? Math.max(...want.map((value, index) => Math.abs((shown[index] ?? Number.NaN) - value)))
					: Number.NaN;
			if (tie !== undefined) {
				await w.finding(
					tie,
					`${network}: ${component} ${attribute} is [${shown.join(", ")}], PyPSA's is [${want.join(", ")}], at the same objective`,
					async () => !(worst <= 1e-6),
				);
				continue;
			}
			w.result(`${network}: ${component} ${attribute} [${shown.join(", ")}], largest difference`, String(worst), 0, 1e-6);
		}
		return read;
	}

	const cutShort = (scope: Locator) =>
		scope.evaluateAll((roots) =>
			roots
				.flatMap((root) => [root, ...root.querySelectorAll("*")])
				.some((e) => {
					const style = getComputedStyle(e);
					if (style.textOverflow !== "ellipsis" || e.textContent === "") {
						return false;
					}
					const range = document.createRange();
					range.selectNodeContents(e);
					const room = e.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
					return range.getBoundingClientRect().width > room + 0.5;
				}),
		);

	// 1. Create the project
	w.step(
		"Create the project",
		"Close the welcome dialog with **Go to Home**. On **Home**, click **New project**. Name: `Unit commitment`. Click **Create project**.",
	);
	await page.goto(new URL("/", page.url()).href);
	await page.getByRole("dialog", { name: "Welcome to Conductor" }).getByRole("button", { name: "Go to Home" }).click();
	await main.getByRole("button", { name: "New project" }).click();
	const projectDialog = page.getByRole("dialog", { name: "New project" });
	await projectDialog.getByLabel("Name").fill(PROJECT);
	const createProject = projectDialog.getByRole("button", { name: "Create project" });
	await w.shot("01-new-project", createProject);
	await createProject.click();
	await expect(main.getByRole("heading", { name: PROJECT, level: 1 })).toBeVisible();

	// 2. Minimum part load: create the network
	w.step(
		"Minimum part load: create the network",
		"On the project page, click **New network**. Name: `Minimum part load`. Under **Time axis**, choose **Define**: from 1 Jan 2026 00:00, for 4 hours, hourly. Click **Create network**.",
	);
	await createNetwork("Minimum part load", 4, "02-new-network");

	// 3. Add the components
	w.step(
		"Add the components",
		"Open **Components**. For each type, **More ways to add → Add in a panel…** opens a form; fill in the values in the table and click **Add to draft**. **committable** is a switch in the form's **Unit commitment** section.",
	);
	await add({ type: "buses", name: "bus" });
	await add({ type: "loads", name: "load" });
	await add(
		{ type: "generators", name: "coal", values: { p_nom: "10000", marginal_cost: "20", p_min_pu: "0.3" }, switches: ["committable"] },
		{
			afterFill: async (form) => {
				await w.finding("#1711", "A long unit is cut off in the Add form: marginal_cost_quadratic's currency/MW²h", async () => {
					const field = form
						.getByRole("textbox", { name: "marginal_cost_quadratic", exact: true })
						.locator("xpath=ancestor::*[.//*[contains(text(),'currency/MW')]][1]");
					return field.evaluate((el) => [el, ...el.querySelectorAll("*")].some((e) => e.scrollWidth > e.clientWidth + 1));
				});
				await w.finding(
					"#1798",
					"committable and the unit commitment fields are only under Show all fields",
					async () => (await form.getByRole("region", { name: "Unit commitment" }).count()) === 0,
				);
				await w.finding(
					"unfiled-34",
					"Min Up Time and the like are in snapshots, where the rest of the UI says timesteps",
					async () => /snapshots/.test(await form.innerText()),
				);
				await w.finding(
					"#1806",
					"No initial_status field",
					async () =>
						(await form.getByRole("textbox", { name: /initial_status/i }).count()) === 0 &&
						(await form.getByRole("switch", { name: /initial_status/i }).count()) === 0,
				);
				const committable = form.getByRole("switch", { name: "committable", exact: true });
				await committable.scrollIntoViewIfNeeded();
				await w.shot("03-add-coal", committable);
			},
		},
	);
	await add({
		type: "generators",
		name: "gas",
		values: { p_nom: "1000", marginal_cost: "70", p_min_pu: "0.1" },
		switches: ["committable"],
	});
	await w.shot("04-generators", grid("generators"));

	// 4. Save the draft
	w.step(
		"Save the draft",
		"The version chip reads Draft · 4 changes. Click **Save version**, title it `Minimum part load`, and click **Save v2**.",
	);
	await expect(banner.getByRole("button", { name: /Draft · 4 changes/ })).toBeVisible();
	await saveVersion("Minimum part load", "05-draft");

	// 5. Type the demand series
	w.step(
		"Type the demand series",
		"Open **Loads**, point at load's p_set cell and click **Add series**. In the panel, click the first value, type `4000` and press Enter, which moves down; type 6000, 5000 and 800 the same way. Save the version as `Demand`.",
	);
	{
		const panel = await openPanel("loads", "load", "p_set", "06-add-series");
		await valueAt(panel, 0).click();
		await page.keyboard.type("4000", { delay: 150 });
		const editor = page.locator("input:focus");
		await expect(editor).toHaveCount(1);
		await w.finding(
			"#1783",
			"Typing into a selected cell of the series panel drops the keys: the editor opens on the old value",
			async () => (await editor.inputValue()) !== "4000",
		);
		await page.keyboard.press("Escape");
		await w.finding("#1779", "Escape in a series panel cell closes the whole panel instead of cancelling the edit", async () => {
			await expect(page.locator("input:focus")).toHaveCount(0);
			return !(await panel.isVisible());
		});
		await typeValues(panel, [4000, 6000, 5000, 800]);
		await w.shot("07-typed-series", panel);
		await panel.getByRole("button", { name: "Close" }).click();
	}
	await saveVersion("Demand", "08-save-series");

	// 6. Solve
	w.step(
		"Solve",
		"Click **Solve**. The Method is **Optimize**, the Solver HiGHS and the Algorithm Default. Click **Solve**: the Solve page follows the run, which succeeds with objective 356,000.",
		{ clip: true },
	);
	{
		await main.getByRole("button", { name: "Solve", exact: true }).click();
		const dialog = page.getByRole("dialog", { name: `Solve ${network}?` });
		await dialog.getByRole("combobox", { name: "Method" }).click();
		const methods = await page.getByRole("option").allInnerTexts();
		await w.shot("09-solve-methods", page.getByRole("option").first());
		await page.keyboard.press("Escape");
		await w.finding("#1413", "No rolling horizon method", async () => !methods.some((m) => /rolling/i.test(m)));
		await expect(dialog).toBeVisible();
		const go = dialog.getByRole("button", { name: "Solve", exact: true });
		await w.shot("10-solve-dialog", go);
		await go.click();
		await settle(356000, "11-solve-succeeded");
		await w.finding("#2105", "On a run's page, the run id's Copy button wraps onto a line of its own", async () => {
			const run = main.getByRole("region", { name: "Run" });
			const id = run.getByText(/^[0-9a-f]{8}$/).first();
			const copy = run.getByRole("button", { name: "Copy the run id" });
			const idBox = await id.boundingBox();
			const copyBox = await copy.boundingBox();
			if (idBox === null || copyBox === null) {
				throw new Error("run id or its Copy button not found");
			}
			return copyBox.y > idBox.y + idBox.height / 2;
		});
		const log = main.getByRole("log", { name: "Solver log" });
		// The solving report's last lines end the log.
		await expect(log).toContainText("(objective)", { timeout: 60_000 });
		await w.finding(
			"#2762",
			"The Default algorithm passes solver=hipo, and a unit commitment solve logs that HiGHS ignores it",
			async () => /hipo" is not available for MIP/.test(await log.innerText()),
		);
	}

	// 7. Read the commitment
	w.step(
		"Read the commitment",
		"Click **View results**, open **Generators**, open the columns menu (it reads **Default**) and tick status, start_up and shut_down. Click the p column's **2 series** link: the series page shows each generator's output over time, and the attribute in its breadcrumb, **p**, is a picker that switches to status and start_up.",
	);
	await toResults();
	{
		await main.getByRole("button", { name: "Columns" }).click();
		const status = page.getByRole("checkbox", { name: "Show Status", exact: true });
		await expect(status).toBeVisible();
		await w.finding(
			"#1713",
			"Status, Start-up and Shut-down are off in the default columns",
			async () => !(await status.isChecked()),
		);
		await status.scrollIntoViewIfNeeded();
		await w.shot("12-columns", status);
		for (const name of ["Show Status", "Show Start-up", "Show Shut-down"]) {
			await page.getByRole("checkbox", { name, exact: true }).check();
		}
		await page.keyboard.press("Escape");
		const statusHeader = main.locator('.ag-header-cell[col-id="status"]');
		await statusHeader.scrollIntoViewIfNeeded();
		await expect(statusHeader).toBeVisible();
		await w.finding(
			"#2118",
			"A committable generator's status comes after every other output",
			async () => {
				const order = await main.locator(".ag-header-cell[col-id]").evaluateAll((cells) => cells.map((c) => c.getAttribute("col-id")));
				return order.indexOf("status") > order.indexOf("p") + 12;
			},
		);
		await w.finding("#2767", "start_up and shut_down read 1 when they carry no cost, with no note", async () => {
			const header = main.locator('.ag-header-cell[col-id="start_up"]');
			if ((await header.count()) === 0) {
				throw new Error("the start_up header is not rendered");
			}
			return !/Not events/.test((await header.innerText()) + ((await header.getAttribute("title")) ?? ""));
		});
		await w.shot("13-status-columns", statusHeader);
		await main.locator('.ag-header-cell[col-id="p"]').getByRole("link", { name: /series$/ }).click();
		await chooseAttribute("p");
	}
	await compare("p", { coal: [4000, 6000, 5000, 0], gas: [0, 0, 0, 800] });
	await compare("status", { coal: [1, 1, 1, 0], gas: [0, 0, 0, 1] });
	await w.finding("#2108", "The breadcrumb cuts the network and type names short", async () =>
		cutShort(page.getByRole("navigation", { name: /breadcrumb/i }).or(banner)),
	);
	await w.finding("#2109", "A series chart clips its last time-axis label at the right edge", async () => {
		throw new Error("judged from the status shot");
	});
	await w.finding("unfiled-29", "Series charts join the points with slopes, not steps", async () => {
		throw new Error("judged from the status shot");
	});
	await w.shot("14-status", values());
	await chooseAttribute("start_up");
	{
		const read = await download();
		await w.shot("15-start-up", values());
		w.result(
			"Minimum part load: coal start_up, which PyPSA also sets to 1 with no cost",
			read.coal?.join(", ") === "0, 1, 1, 1" ? "1" : "0",
			1,
		);
	}

	// 8. Minimum up time
	w.step(
		"Minimum up time",
		"In the **Network menu**, click **Make a copy…**, name it `Minimum up time`. In **Generators**, right-click gas, click **Edit…**, set stand_by_cost 50, up_time_before 0 and min_up_time 3, and click **Apply to draft**. In load's p_set panel, type 4000, 800, 5000, 3000. Save once and solve: objective 306,150.",
	);
	await makeCopy("Minimum part load", "Minimum up time", "16-make-copy");
	await edit("generators", "gas", { stand_by_cost: "50", up_time_before: "0", min_up_time: "3" }, [], "17-edit-gas");
	{
		const panel = await openPanel("loads", "load", "p_set");
		await typeValues(panel, [4000, 800, 5000, 3000]);
		const kept = await valueAt(panel, 2).innerText();
		const edited = await valueAt(panel, 3).innerText();
		await w.finding(
			"#1784",
			"An edited series cell reads 3000 while the saved cells beside it read 5,000",
			async () => kept.includes(",") !== edited.split("\n")[0].includes(","),
		);
		await w.shot("18-edit-series", panel);
		await panel.getByRole("button", { name: "Close" }).click();
		await w.finding(
			"#1095",
			"Series edits are not held with the component draft and saved with it",
			async () => !(await banner.getByRole("button", { name: /Draft · 2 changes/ }).isVisible()),
		);
	}
	await saveVersion("Minimum up time", "19-save-both");
	await solve(306150);
	await toResultSeries("status");
	await compare("status", { coal: [1, 0, 1, 1], gas: [1, 1, 1, 0] });
	await compare("p", { coal: [3900, 0, 4900, 3000], gas: [100, 800, 100, 0] });

	// 9. Minimum down time
	w.step(
		"Minimum down time",
		"**Make a copy…** of `Minimum part load`, named `Minimum down time`. Edit coal: min_down_time 2, down_time_before 1; gas: p_nom 4000. Type the load as 3000, 800, 3000, 8000, save and solve: objective 486,000. Coal is off for the first two timesteps.",
	);
	await makeCopy("Minimum part load", "Minimum down time");
	await edit("generators", "coal", { min_down_time: "2", down_time_before: "1" });
	await edit("generators", "gas", { p_nom: "4000" });
	await typeSeries("loads", "load", "p_set", [3000, 800, 3000, 8000]);
	await saveVersion("Minimum down time");
	await solve(486000);
	await toResultSeries("status");
	await compare("status", { coal: [0, 0, 1, 1], gas: [1, 1, 0, 0] });
	await w.shot("20-down-time-status", values());
	await compare("p", { coal: [0, 0, 3000, 8000], gas: [3000, 800, 0, 0] });

	// 10. Start-up and shut-down costs
	w.step(
		"Start-up and shut-down costs",
		"**Make a copy…** of `Minimum down time`, named `Start-up and shut-down costs`. Edit coal: down_time_before 0, start_up_cost 5000; gas: shut_down_cost 25. Solve: objective 491,025. Open **Statistics** and, beside **Group by**, choose **Component**.",
	);
	await makeCopy("Minimum down time", "Start-up and shut-down costs");
	await edit("generators", "coal", { down_time_before: "0", start_up_cost: "5000" });
	await edit("generators", "gas", { shut_down_cost: "25" });
	await saveVersion("Start-up and shut-down costs");
	await solve(491025);
	await toResultSeries("start_up");
	await compare("start_up", { coal: [0, 0, 1, 0] });
	await compare("shut_down", { coal: [1, 0, 0, 0], gas: [0, 0, 1, 0] });
	{
		await toTab("Statistics");
		await expect(main.getByRole("heading", { name: "Statistics", level: 1 })).toBeVisible();
		await main.getByRole("button", { name: "Component", exact: true }).click();
		const builtIn = main.getByRole("region", { name: "Built-in statistics" });
		await expect(builtIn.getByRole("columnheader", { name: /^component\b/ })).toBeVisible();
		await w.finding("#1804", "Built-in opex mixes start-up and shut-down costs with fuel cost", async () =>
			(await builtIn.getByRole("columnheader", { name: /^start_up_opex\b/ }).count()) === 0,
		);
		const coalStartUp = await stat("coal", "start_up_opex");
		const gasShutDown = await stat("gas", "shut_down_opex");
		const coalOpex = await stat("coal", "opex");
		const gasOpex = await stat("gas", "opex");
		await w.finding("#2104", "Statistics cut off their headers", async () =>
			builtIn
				.locator(".ag-header-cell, .ag-header-cell *")
				.evaluateAll((els) => els.some((e) => e.scrollWidth > e.clientWidth + 1)),
		);
		const startUpCell = await statCell("coal", "start_up_opex");
		await startUpCell.scrollIntoViewIfNeeded();
		await w.shot("21-statistics", startUpCell);
		w.result("Start-up and shut-down costs: coal start-up opex", coalStartUp, 5000);
		w.result("Start-up and shut-down costs: gas shut-down opex", gasShutDown, 25);
		w.result("Start-up and shut-down costs: coal opex", coalOpex, 225000);
		w.result("Start-up and shut-down costs: gas opex", gasOpex, 266025);
	}

	// 11. Count the start-ups with a custom statistic
	w.step(
		"Count coal's start-ups",
		"Under **Custom statistics**, click **Add custom statistic**. Name: `coal_start_ups`. Expression: `sum(Generator[\"coal\"].start_up)`. The value reads 1. Click **Save**.",
	);
	{
		const before = await banner.innerText();
		const addStatistic = main.getByRole("button", { name: "Add custom statistic" });
		await addStatistic.scrollIntoViewIfNeeded();
		await w.shot("22-add-custom-statistic", addStatistic);
		await addStatistic.click();
		const statistic = page.getByRole("dialog", { name: "Add custom statistic" });
		await statistic.getByRole("textbox", { name: "name", exact: true }).fill("coal_start_ups");
		await statistic.getByRole("textbox", { name: "expression", exact: true }).fill('sum(Generator["coal"].start_up)');
		const value = statistic.getByRole("region", { name: "Value" }).getByRole("status");
		await expect(value).toHaveText(/\d/, { timeout: 60_000 });
		w.result("Start-up and shut-down costs: coal_start_ups", await value.innerText(), 1);
		const save = statistic.getByRole("button", { name: "Save", exact: true });
		await w.shot("23-coal-start-ups", save);
		await save.click();
		await expect(statistic).toBeHidden();
		const saved = main.getByText("coal_start_ups", { exact: true }).first();
		await expect(saved).toBeVisible();
		await saved.evaluate((el) => el.scrollIntoView({ block: "center" }));
		await w.shot("24-custom-statistics", saved);
		await w.finding("#2106", "Adding a statistic saves a version titled replace derived values", async () =>
			/replace derived values/.test(await banner.innerText()),
		);
	}

	// 11. Time-varying start-up and shut-down costs
	w.step(
		"Time-varying start-up and shut-down costs",
		"New network `Time-varying start-up costs`, 5 hours, with a bus, a load and two committable generators. Add series for the load's p_set and for cheap-committable's start_up_cost and shut_down_cost, and type them in. Solve: objective 40. cheap-committable starts where starting is free.",
	);
	await createNetwork("Time-varying start-up costs", 5);
	await add({ type: "buses", name: "bus" });
	await add({ type: "loads", name: "load" });
	await add({
		type: "generators",
		name: "cheap-committable",
		values: { p_nom: "10", marginal_cost: "0", p_min_pu: "0.01", stand_by_cost: "10", up_time_before: "0", down_time_before: "0" },
		switches: ["committable"],
	});
	await add({
		type: "generators",
		name: "expensive-fallback",
		values: { p_nom: "10", marginal_cost: "100", start_up_cost: "0.1", shut_down_cost: "0.1" },
		switches: ["committable"],
	});
	await saveVersion("Time-varying start-up costs");
	await typeSeries("loads", "load", "p_set", [0, 0.1, 10, 0.1, 0.1]);
	{
		const panel = await openPanel("generators", "cheap-committable", "start_up_cost");
		await typeValues(panel, [0, 0, 100, 100, 100]);
		await w.shot("25-start-up-cost-series", panel);
		await panel.getByRole("button", { name: "Close" }).click();
	}
	await typeSeries("generators", "cheap-committable", "shut_down_cost", [100, 100, 100, 100, 0]);
	await saveVersion("Demand and cost series", "26-save-cost-series");
	await solve(40);
	await toResultSeries("status");
	// The last hour is a tie: 10 of stand-by cost, or 0.1 MW from expensive-fallback at 100.
	await compare("status", { "cheap-committable": [0, 1, 1, 1, 1] }, "#2369");
	await compare("p", { "cheap-committable": [0, 0.1, 10, 0.1, 0.1] }, "#2369");
	await compare("start_up", { "cheap-committable": [1, 1, 0, 0, 0] });
	await compare("shut_down", { "cheap-committable": [0, 0, 0, 0, 1] });

	// 12. Ramp limits
	w.step(
		"Ramp limits",
		"New network `Ramp limits`, 6 hours. Neither generator is committable; coal has ramp_limit_up 0.1 and ramp_limit_down 0.2, in the form's **Operation** section. Type the load and solve: objective 950,000. Coal climbs 1,000 MW a timestep and falls 2,000 MW.",
	);
	await createNetwork("Ramp limits", 6);
	await add({ type: "buses", name: "bus" });
	await add({ type: "loads", name: "load" });
	await add({
		type: "generators",
		name: "coal",
		values: { p_nom: "10000", marginal_cost: "20", ramp_limit_up: "0.1", ramp_limit_down: "0.2" },
	});
	await add({ type: "generators", name: "gas", values: { p_nom: "4000", marginal_cost: "70" } });
	await saveVersion("Ramp limits");
	await typeSeries("loads", "load", "p_set", [4000, 7000, 7000, 7000, 7000, 3000]);
	await saveVersion("Demand");
	await solve(950000);
	await toResultSeries("p");
	await compare("p", { coal: [4000, 5000, 6000, 7000, 5000, 3000], gas: [0, 2000, 1000, 0, 2000, 0] });
	await w.shot("27-ramp-coal-p", values());

	// 13. Ramp limits with expansion
	w.step(
		"Ramp limits with expansion",
		"**Make a copy…** of `Ramp limits`, named `Ramp limits with expansion`. Edit coal: switch on p_nom_extendable, capital_cost 100, p_nom 0. Solve: the objective reads 1.675 × 10⁶, and coal's p_nom_opt is 5,000 MW.",
	);
	await makeCopy("Ramp limits", "Ramp limits with expansion");
	await edit("generators", "coal", { capital_cost: "100", p_nom: "0" }, ["p_nom_extendable"], "28-coal-extendable");
	await saveVersion("Coal extendable");
	await solve(1675000);
	{
		await toResults();
		const cell = await rowCell(grid("generators"), "coal", "p_nom_opt");
		await expect(cell).toContainText(/\d/);
		await w.shot("29-p-nom-opt", cell);
		w.result("Ramp limits with expansion: coal p_nom_opt", await cell.innerText(), 5000);
		await main.locator('.ag-header-cell[col-id="p"]').getByRole("link", { name: /series$/ }).click();
	}
	await compare("p", { coal: [4000, 4500, 5000, 5000, 4000, 3000] });

	// 14. Ramp limits at start-up and shut-down
	w.step(
		"Ramp limits at start-up and shut-down",
		"New network `Ramp limits at start-up and shut-down`, 7 hours. Coal is committable, with ramp_limit_start_up 0.1 and ramp_limit_shut_down 0.15. Type the load and solve: the objective reads 1.149 × 10⁶. Coal starts at 1,000 MW and holds 1,500 MW before it shuts down.",
	);
	await createNetwork("Ramp limits at start-up and shut-down", 7);
	await add({ type: "buses", name: "bus" });
	await add({ type: "loads", name: "load" });
	await add({
		type: "generators",
		name: "coal",
		values: {
			p_nom: "10000",
			marginal_cost: "20",
			p_min_pu: "0.05",
			ramp_limit_up: "0.2",
			ramp_limit_down: "0.25",
			ramp_limit_start_up: "0.1",
			ramp_limit_shut_down: "0.15",
		},
		switches: ["committable"],
	});
	await add({ type: "generators", name: "gas", values: { p_nom: "10000", marginal_cost: "70" } });
	await saveVersion("Ramp limits at start-up and shut-down");
	await typeSeries("loads", "load", "p_set", [0, 200, 7000, 7000, 7000, 2000, 0]);
	await saveVersion("Demand");
	await solve(1149000);
	await toResultSeries("p");
	await compare("p", { coal: [0, 0, 1000, 3000, 4000, 1500, 0], gas: [0, 200, 6000, 4000, 3000, 500, 0] });
	await w.shot("30-start-up-ramp-p", values());
	await compare("status", { coal: [0, 0, 1, 1, 1, 1, 0] });

	// 15. Rolling horizon
	w.step(
		"Rolling horizon",
		"New network `Rolling horizon`, 30 hours, with committable coal and gas as in the table. Type the load, 4000, 5000, 700, 800, 4000 six times, and solve: the objective reads 2.227 × 10⁶. The UI solves all 30 timesteps as one problem; upstream solves six overlapping windows.",
	);
	await createNetwork("Rolling horizon", 30);
	await add({ type: "buses", name: "bus" });
	await add({ type: "loads", name: "load" });
	await add({
		type: "generators",
		name: "coal",
		values: {
			p_nom: "10000",
			marginal_cost: "20",
			p_min_pu: "0.3",
			min_up_time: "3",
			min_down_time: "2",
			up_time_before: "1",
			ramp_limit_up: "1",
			ramp_limit_down: "1",
			ramp_limit_start_up: "1",
			ramp_limit_shut_down: "1",
			start_up_cost: "200",
			shut_down_cost: "150",
		},
		switches: ["committable"],
	});
	await add({
		type: "generators",
		name: "gas",
		values: {
			p_nom: "1000",
			marginal_cost: "70",
			p_min_pu: "0.1",
			min_up_time: "3",
			up_time_before: "2",
			start_up_cost: "50",
			shut_down_cost: "20",
		},
		switches: ["committable"],
	});
	await saveVersion("Rolling horizon");
	{
		const panel = await openPanel("loads", "load", "p_set");
		await typeValues(panel, ROLLING_LOAD);
		await w.shot("31-rolling-load", panel);
		await panel.getByRole("button", { name: "Close" }).click();
	}
	await saveVersion("Demand");
	await solve(2227450);
	await toResultSeries("status");
	await compare("status", { coal: ROLLING_COAL_STATUS });
	await w.shot("32-rolling-status", values());

	// 16. Solve again with a MIP gap
	w.step(
		"Solve again with a MIP gap",
		"On the solved `Rolling horizon`, **Solve** says the version is already solved with these options, and its **Solve** is off. Open **Advanced**, set **MIP gap** to 0.5, and **Solve** is on again. The log shows the 50% tolerance, and the objective still reads 2.227 × 10⁶.",
		{ clip: true },
	);
	{
		await main.getByRole("button", { name: "Solve", exact: true }).click();
		const dialog = page.getByRole("dialog", { name: `Solve ${network}?` });
		const go = dialog.getByRole("button", { name: "Solve", exact: true });
		const repeated = dialog.getByRole("status").filter({ hasText: /already solved/ });
		await expect(repeated).toBeVisible();
		await w.shot("33-already-solved", repeated);
		await dialog.getByRole("button", { name: "Advanced" }).click();
		await dialog.getByRole("button", { name: "PyPSA", exact: true }).click();
		const linearised = dialog.getByRole("switch", { name: "Linearised unit commitment" });
		await linearised.click();
		await w.finding(
			"unfiled-10",
			"Solve is off on a solved version, so Linearised unit commitment needs a copy",
			async () => !(await go.isEnabled()),
		);
		await linearised.click();
		await expect(go).toBeDisabled();
		await dialog.getByRole("button", { name: "HiGHS", exact: true }).click();
		const gap = dialog.getByRole("textbox", { name: "MIP gap", exact: true });
		await gap.fill("0.5");
		await expect(go).toBeEnabled();
		await gap.scrollIntoViewIfNeeded();
		await w.shot("34-mip-gap", gap);
		await go.click();
		await expect(dialog).toBeHidden();
		await settle(2227450, undefined, "Rolling horizon, MIP gap 0.5: objective");
		const log = main.getByRole("log", { name: "Solver log" });
		await expect(log).toContainText("tolerance: 50%", { timeout: 30_000 });
		const line = log.getByText("tolerance: 50%");
		await line.scrollIntoViewIfNeeded();
		await w.shot("35-mip-gap-log", line);
	}
}
