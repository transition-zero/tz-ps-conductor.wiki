import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Locator } from "@playwright/test";
import type { Walk } from "./runner.ts";

const PROJECT = "Capacity expansion, single node";
const NETWORK = "Electricity and hydrogen";
// The inputs sit beside the script: `time-series-3h.csv` (upstream's file cut to every
// third row by `cut_every_third.py`) and `carriers.csv`.
const HERE = dirname(fileURLToPath(import.meta.url));
const SERIES_FILE = join(HERE, "time-series-3h.csv");
const CARRIERS_FILE = join(HERE, "carriers.csv");

function readNumber(shown: string) {
	return Number(shown.replaceAll(",", "").match(/-?\d+(\.\d+)?/)?.[0] ?? Number.NaN);
}

export default async function (w: Walk) {
	const { page, expect } = w;
	const main = page.getByRole("main");
	const banner = page.getByRole("banner");
	const heading = main.getByRole("heading", { name: NETWORK, level: 1 });
	const dump = async (name: string) =>
		writeFile(join(HERE, `aria-${name}.txt`), await page.locator("body").ariaSnapshot());

	try {
		await walk();
	} catch (error) {
		await dump("failed").catch(() => {});
		throw error;
	}

	async function toNetworkPage() {
		if (!(await heading.isVisible())) {
			await page
				.getByRole("navigation", { name: "breadcrumb" })
				.getByRole("link", { name: NETWORK, exact: true })
				.or(
					page
						.getByRole("navigation", { name: "Projects" })
						.getByRole("link", { name: NETWORK, exact: true }),
				)
				.first()
				.click();
		}
		await expect(heading).toBeVisible();
	}

	async function pick(sheet: Locator, field: string, name: string) {
		await sheet.getByRole("combobox", { name: field, exact: true }).click();
		await page.getByRole("combobox", { name: `Find a name for ${field}` }).fill(name);
		await page.getByRole("option", { name, exact: true }).click();
		await expect(sheet.getByRole("combobox", { name: field, exact: true })).toHaveText(
			new RegExp(name),
		);
	}

	async function openAdd(type: string) {
		await toNetworkPage();
		await main.getByRole("button", { name: "Add component" }).click();
		await page.getByRole("menuitem", { name: type, exact: true }).click();
		const sheet = page.getByRole("dialog", { name: /^Add / });
		await expect(sheet).toBeVisible();
		return sheet;
	}

	async function fill(sheet: Locator, field: string, value: string) {
		await sheet.getByRole("textbox", { name: field, exact: true }).fill(value);
	}

	async function tick(sheet: Locator, field: string) {
		const box = sheet.getByRole("checkbox", { name: new RegExp(`^${field}\\b`) });
		await box.click();
		await expect(box).toBeChecked();
	}

	async function addToDraft(sheet: Locator) {
		await sheet.getByRole("button", { name: "Add to draft" }).click();
		await expect(sheet).toBeHidden();
	}

	// The grid renders cells either side of its viewport and pins its actions over the
	// right edge, so a rendered cell can still be hidden: this asks what is on top at the
	// cell's centre.
	async function inView(row: string, column: string) {
		const cell = main.locator(`[row-id="${row}"] [col-id="${column}"]`);
		return (
			(await cell.count()) > 0 &&
			cell.first().evaluate((el) => {
				const r = el.getBoundingClientRect();
				const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
				return top !== null && el.contains(top);
			})
		);
	}

	// Walking right from the name with the keyboard scrolls the grid as a user's arrow keys do.
	async function reveal(row: string, column: string) {
		const cell = main.locator(`[row-id="${row}"] [col-id="${column}"]`).first();
		await expect(main.locator(`[row-id="${row}"] [col-id="name"]`).first()).toBeVisible();
		if (!(await inView(row, column))) {
			await main.locator(`[row-id="${row}"] [col-id="name"]`).first().click();
			for (let i = 0; i < 80 && !(await inView(row, column)); i++) {
				await page.keyboard.press("ArrowRight");
			}
		}
		return cell;
	}

	async function toType(type: string) {
		await toNetworkPage();
		await main
			.getByRole("region", { name: "Components" })
			.getByRole("link", { name: new RegExp(`^${type}\\b`) })
			.click();
		await expect(main.getByRole("heading", { name: type, level: 1 })).toBeVisible();
	}

	async function editCell(row: string, column: string, value: string) {
		const cell = await reveal(row, column);
		await cell.dblclick();
		await expect(main.locator("input:focus")).toBeVisible();
		await page.keyboard.press("ControlOrMeta+A");
		await page.keyboard.type(value);
		await page.keyboard.press("Enter");
		await expect(cell).toContainText(Number(value).toLocaleString("en-GB").slice(0, 5));
		return cell;
	}

	async function runAndWait() {
		await toNetworkPage();
		await banner.getByRole("button", { name: "Run…" }).click();
		const runDialog = page.getByRole("alertdialog", { name: `Run ${NETWORK}?` });
		const go = runDialog.getByRole("button", { name: "Run", exact: true });
		await expect(go).toBeEnabled();
		await go.click();
		await page.getByRole("link", { name: /^(Queued|Running)/ }).click();
		await expect(banner.getByText(/^(Succeeded|Failed)/).first()).toBeVisible({ timeout: 600_000 });
		await expect(banner.getByText(/^Succeeded/).first()).toBeVisible();
		const objective = main.getByRole("region", { name: "Objective" });
		await expect(objective).toContainText(/\d/);
		return objective;
	}

	async function walk() {
		// 1. Create the project
		w.step(
			"Create the project",
			"**Projects → New project.** Name: `Capacity expansion, single node`. Press Enter.",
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
			"Create the network with the time axis from the series file",
			"**New network.** Name: `Electricity and hydrogen`, Framework: PyPSA. Under **Time axis**, choose **Upload CSV** and pick `time-series-3h.csv`. It reads 2,920 timesteps. Click **Create network**.",
		);
		await banner.getByRole("button", { name: "New network" }).click();
		const networkDialog = page.getByRole("dialog", { name: "New network" });
		await networkDialog.getByLabel("Name").fill(NETWORK);
		await expect(networkDialog.getByRole("combobox", { name: "Framework" })).toHaveText(/PyPSA/);
		const axis = networkDialog.getByRole("group", { name: "Time axis" });
		await axis.getByRole("tab", { name: "Upload CSV" }).click();
		await axis.getByLabel("Timestep labels").setInputFiles(SERIES_FILE);
		await expect(axis.getByRole("status")).toContainText("2,920 timesteps");
		const create = networkDialog.getByRole("button", { name: "Create network" });
		await w.finding(
			"unfiled-5",
			"Create network is off screen after a CSV time axis is read",
			async () => {
				const box = await create.boundingBox();
				const view = page.viewportSize();
				return box === null || view === null || box.y + box.height > view.height;
			},
		);
		await w.shot("02-new-network", create);
		await create.click();
		await expect(heading).toBeVisible();
		const timeAxis = main.getByRole("region", { name: "Time axis" });
		await expect(timeAxis).toContainText("Every 3 hours");
		await w.finding(
			"#1782",
			"The time axis shows timestep labels with :00 seconds (2019-01-01 00:00:00)",
			async () => /\d\d:\d\d:00\b/.test(await timeAxis.innerText()),
		);
		await w.finding(
			"#1712",
			"History shows a raw request id (request urn:uuid:…) under a version with no description",
			async () => /urn:uuid:/.test(await main.getByRole("region", { name: "History" }).innerText()),
		);
		await w.shot("03-network-page", timeAxis);
		await w.finding(
			"#1789",
			"An empty network lists no component types, so a type's Import is out of reach until one component is added by hand",
			async () =>
				(await main.getByRole("region", { name: "Components" }).getByRole("link").count()) === 0 &&
				(await page.getByRole("navigation", { name: "Projects" }).getByRole("button", { name: /empty types/ }).count()) === 0,
		);

		// 3. Carriers
		w.step(
			"Add the carriers",
			"**Add component → Carrier.** Name: `electricity`, Color: `grey`. Click **Add to draft**. The network page now lists Carrier: open it, click **Import**, choose `carriers.csv`, and click **Add 8**.",
		);
		let sheet = await openAdd("Carrier");
		await fill(sheet, "Name", "electricity");
		await fill(sheet, "Color", "grey");
		await w.shot("04-add-carrier", sheet.getByRole("button", { name: "Add to draft" }));
		await addToDraft(sheet);
		await w.finding(
			"unfiled-14",
			"Add to draft moves you to that type's grid",
			async () => !(await heading.isVisible()),
		);
		await w.finding(
			"unfiled-16",
			"The network page ignores the draft: No components yet with unsaved changes",
			async () => main.getByText("No components yet.").isVisible(),
		);
		const components = main.getByRole("region", { name: "Components" });
		const carrierLink = components.getByRole("link", { name: /^Carrier\b/ });
		await w.shot("05-carrier-in-draft", carrierLink);
		await carrierLink.click();
		await expect(main.getByRole("heading", { name: /^Carrier/, level: 1 })).toBeVisible();
		const importButton = main.getByRole("button", { name: "Import", exact: true });
		await expect(importButton).toBeEnabled();
		await importButton.click();
		const importDialog = page.getByRole("dialog", { name: /^Import / });
		await importDialog.getByLabel("File").setInputFiles(CARRIERS_FILE);
		const apply = importDialog.getByRole("button", { name: /^Add \d+/ });
		await expect(apply).toBeVisible();
		await w.finding(
			"unfiled-20",
			"Component import review lists names only, not the values it will write",
			async () => !/dodgerblue/.test(await importDialog.innerText()),
		);
		await w.shot("06-import-carriers", apply);
		await apply.click();
		await expect(importDialog).toBeHidden();

		// 4. Buses, load and generators
		w.step(
			"Add the buses, the load and the generators",
			"**Add component**, one sheet each, with the values in the table. Type Capital Cost straight in: the cost calculator would scale it to 2,920 of 8,760 hours.",
		);
		for (const [name, carrier] of [
			["electricity", "electricity"],
			["hydrogen", "hydrogen"],
		] as const) {
			sheet = await openAdd("Bus");
			await fill(sheet, "Name", name);
			await pick(sheet, "Carrier", carrier);
			await addToDraft(sheet);
		}
		sheet = await openAdd("Load");
		await fill(sheet, "Name", "demand");
		await pick(sheet, "Bus", "electricity");
		await addToDraft(sheet);
		sheet = await openAdd("Generator");
		await fill(sheet, "Name", "load shedding");
		await pick(sheet, "Bus", "electricity");
		await pick(sheet, "Carrier", "load shedding");
		await fill(sheet, "P Nom", "10901.16");
		await fill(sheet, "Marginal Cost", "2000");
		await addToDraft(sheet);
		for (const [name, cost] of [
			["wind", "128306.33032200082"],
			["solar", "64560.14335577917"],
		] as const) {
			sheet = await openAdd("Generator");
			await fill(sheet, "Name", name);
			await pick(sheet, "Bus", "electricity");
			await pick(sheet, "Carrier", name);
			await tick(sheet, "P Nom Extendable");
			await fill(sheet, "Capital Cost", cost);
			if (name === "wind") {
				await w.finding(
					"#1711",
					"A long unit is cut off in the Add sheet: Marginal Cost Quadratic reads currency/MW…",
					async () => {
						const quadratic = page.getByRole("textbox", { name: "Marginal Cost Quadratic", exact: true });
						const unit = sheet
							.getByRole("group")
							.filter({ has: quadratic })
							.last()
							.getByRole("group")
							.last();
						return unit.evaluate((el) =>
							[el, ...el.querySelectorAll("*")].some((e) => e.scrollWidth > e.clientWidth),
						);
					},
				);
				await w.shot("07-add-wind", sheet.getByRole("textbox", { name: "Capital Cost", exact: true }));
				await sheet.getByRole("button", { name: "Calculate Capital Cost" }).click();
				const calculator = page.getByRole("dialog", { name: "Cost calculator" });
				await expect(calculator).toBeVisible();
				await w.finding(
					"unfiled-7-fom",
					"The cost calculator has no field for fixed operating cost (FOM)",
					async () => (await calculator.getByRole("textbox", { name: "FOM" }).count()) === 0,
				);
				await w.finding(
					"#1795",
					"A capital cost with several parts cannot be entered: the calculator takes one overnight cost and one lifetime",
					async () => (await calculator.getByRole("textbox", { name: "Lifetime" }).count()) === 1,
				);
				await w.finding(
					"unfiled-28",
					"The calculator takes the discount rate in %, the Discount Rate field in per unit",
					async () => !(await calculator.getByRole("textbox", { name: /per unit/ }).count()),
				);
				await w.shot("08-cost-calculator", calculator.getByText(/PyPSA counts each timestep as one hour/));
				await page.keyboard.press("Escape");
				await expect(calculator).toBeHidden();
				await expect(sheet.getByRole("textbox", { name: "Capital Cost", exact: true })).toHaveValue(cost);
			}
			await addToDraft(sheet);
		}

		// 5. Battery
		w.step(
			"Add the battery",
			"**Add component → StorageUnit.** Name `battery storage`, Bus `electricity`, Carrier `battery storage`. Tick **P Nom Extendable** and **Cyclic State Of Charge**. Max Hours `3`, Capital Cost `80056.73865830776`, Efficiency Store `0.96`, Efficiency Dispatch `0.96`.",
		);
		sheet = await openAdd("StorageUnit");
		await fill(sheet, "Name", "battery storage");
		await pick(sheet, "Bus", "electricity");
		await pick(sheet, "Carrier", "battery storage");
		await tick(sheet, "P Nom Extendable");
		await tick(sheet, "Cyclic State Of Charge");
		await fill(sheet, "Max Hours", "3");
		await fill(sheet, "Capital Cost", "80056.73865830776");
		await fill(sheet, "Efficiency Store", "0.96");
		await fill(sheet, "Efficiency Dispatch", "0.96");
		await w.shot("09-add-battery", sheet.getByRole("button", { name: "Add to draft" }));
		await addToDraft(sheet);

		// 6. Hydrogen chain
		w.step(
			"Add the hydrogen chain",
			"**Add component → Link** for the electrolysis and the turbine, and **Store** for the hydrogen storage, with the values in the table.",
		);
		for (const [name, bus0, bus1, efficiency, cost] of [
			["electrolysis", "electricity", "hydrogen", "0.6217", "237278.87451815803"],
			["turbine", "hydrogen", "electricity", "0.41", "146916.38859501746"],
		] as const) {
			sheet = await openAdd("Link");
			await fill(sheet, "Name", name);
			await pick(sheet, "Bus0", bus0);
			await pick(sheet, "Bus1", bus1);
			await pick(sheet, "Carrier", name);
			await tick(sheet, "P Nom Extendable");
			await fill(sheet, "Efficiency", efficiency);
			await fill(sheet, "Capital Cost", cost);
			if (name === "electrolysis") {
				await w.shot("10-add-electrolysis", sheet.getByRole("button", { name: "Add to draft" }));
			}
			await addToDraft(sheet);
		}
		sheet = await openAdd("Store");
		await fill(sheet, "Name", "hydrogen storage");
		await pick(sheet, "Bus", "hydrogen");
		await pick(sheet, "Carrier", "hydrogen storage");
		await tick(sheet, "E Nom Extendable");
		await tick(sheet, "E Cyclic");
		await fill(sheet, "Capital Cost", "187.40297262504282");
		await w.shot("11-add-store", sheet.getByRole("button", { name: "Add to draft" }));
		await addToDraft(sheet);

		// 7. Save
		w.step(
			"Save the components",
			"The draft holds 19 changes. Click **Save version…**, give it the title `Components as upstream writes them`, and click **Save version**.",
		);
		await main.getByRole("region", { name: "Components" }).getByRole("link", { name: /^Load\b/ }).click();
		await w.finding(
			"#1095",
			"Add series is disabled for a component that is only in the draft",
			async () => main.getByRole("button", { name: "Add series for p_set of demand" }).isDisabled(),
		);
		await toNetworkPage();
		const draft = page.getByRole("region", { name: "Draft" });
		await expect(draft).toContainText("19");
		const saveButton = draft.getByRole("button", { name: "Save version…" });
		await w.finding(
			"#1788",
			"With unsaved changes, the sidebar breaks the network's name mid-word (Electricit / y and hydroge / n)",
			async () =>
				page
					.getByRole("navigation", { name: "Projects" })
					.getByRole("link", { name: new RegExp(`^${NETWORK}`) })
					.first()
					.evaluate((el) => {
						const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
						for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
							const text = node.textContent ?? "";
							for (const match of text.matchAll(/\S+/g)) {
								const range = document.createRange();
								range.setStart(node, match.index);
								range.setEnd(node, match.index + match[0].length);
								const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
								if (tops.size > 1) {
									return true;
								}
							}
						}
						return false;
					}),
		);
		await w.shot("12-draft", saveButton);
		await saveButton.click();
		const saveDialog = page.getByRole("dialog", { name: "Save a new version" });
		await saveDialog.getByRole("textbox", { name: "Title" }).fill("Components as upstream writes them");
		await saveDialog.getByRole("button", { name: "Save version" }).click();
		await expect(saveDialog).toBeHidden({ timeout: 30_000 });
		await expect(draft).toBeHidden();

		// 8. Series
		w.step(
			"Load the three series from the same file",
			"Each series is one column of `time-series-3h.csv`. On the row, click **Add series** in the cell, then **Load from CSV**, choose the file and pick the **Value column**. The fit reads \"Same resolution, so nothing is filled\". Click **Load 2,920 values**.",
		);
		const historyBefore = await main.getByRole("region", { name: "History" }).getByRole("listitem").count();
		for (const [type, row, field, column] of [
			["Load", "demand", "p_set", "load_mw"],
			["Generator", "wind", "p_max_pu", "wind_pu"],
			["Generator", "solar", "p_max_pu", "pv_pu"],
		] as const) {
			await toNetworkPage();
			await main.getByRole("region", { name: "Components" }).getByRole("link", { name: new RegExp(`^${type}\\b`) }).click();
			await expect(main.getByRole("heading", { name: type, level: 1 })).toBeVisible();
			await reveal(row, field);
			const addSeries = main.getByRole("button", { name: `Add series for ${field} of ${row}` });
			await addSeries.click();
			const panel = page.getByRole("dialog", { name: `${row} · ${field}` });
			await panel.getByRole("button", { name: "Load from CSV" }).click();
			const load = page.getByRole("dialog", { name: `Load ${field} for ${row}` });
			await load.getByLabel("File").first().setInputFiles(SERIES_FILE);
			await load.getByRole("combobox", { name: "Value column" }).click();
			await page.getByRole("option", { name: column, exact: true }).click();
			await expect(load.getByRole("combobox", { name: "Value column" })).toHaveText(new RegExp(`^${column}\\b`));
			await expect(load.getByText("Same resolution, so nothing is filled.")).toBeVisible();
			const go = load.getByRole("button", { name: "Load 2,920 values" });
			if (row === "wind") {
				await w.shot("13-load-series-csv", go);
			}
			await go.click();
			await expect(load).toBeHidden({ timeout: 60_000 });
			if (row === "wind") {
				await expect(panel).toContainText("2,920");
				await w.shot("14-series-loaded", panel);
			}
			const done = panel.getByRole("button", { name: "Done" });
			if (await done.count()) {
				await done.click();
			} else {
				await page.keyboard.press("Escape");
			}
			await expect(panel).toBeHidden();
		}
		await toNetworkPage();
		await w.finding(
			"#1095",
			"Each CSV series load saves its own version at once, outside the draft",
			async () =>
				(await main.getByRole("region", { name: "History" }).getByRole("listitem").count()) >= historyBefore + 3 ||
				/v5\b/.test(await main.getByRole("region", { name: "History" }).innerText()),
		);

		// 9. Run as written
		w.step(
			"Run the model as upstream writes it",
			"Click **Run…** in the header. Keep Method **Optimize** and the defaults, and click **Run**. Follow the run until it succeeds.",
			{ clip: true },
		);
		const runButton = banner.getByRole("button", { name: "Run…" });
		await w.shot("15-run-button", runButton);
		await runButton.click();
		const runDialog = page.getByRole("alertdialog", { name: `Run ${NETWORK}?` });
		const go = runDialog.getByRole("button", { name: "Run", exact: true });
		await expect(go).toBeEnabled();
		await w.shot("16-run-dialog", go);
		await w.finding(
			"unfiled-33",
			"The run dialog says The solver linopy hands the model to",
			async () => {
				const about = runDialog.getByRole("button", { name: "About Solver" });
				await about.click();
				const note = runDialog.getByRole("note");
				await expect(note).toBeVisible();
				const shown = /linopy/.test(await note.innerText());
				await about.click();
				return shown;
			},
		);
		await expect(runDialog).toBeVisible();
		await expect(go).toBeEnabled();
		await go.click();
		await page.getByRole("link", { name: /^(Queued|Running)/ }).click();
		await expect(banner.getByText(/^(Succeeded|Failed)/).first()).toBeVisible({ timeout: 600_000 });
		await expect(banner.getByText(/^Succeeded/).first()).toBeVisible();
		const objective = main.getByRole("region", { name: "Objective" });
		await expect(objective).toContainText(/\d/);
		await w.shot("17-run-as-written", objective);
		// The card shows the value rounded, then in full; the last number is the full one.
		const asWritten = (await objective.innerText()).match(/-?[\d,]+(\.\d+)?/g)?.at(-1) ?? "";
		w.result("Objective as written, weight 1 (PyPSA at weight 1)", asWritten, 7859735241.617269);

		// 10. Why
		w.step(
			"Why the answer is wrong",
			"The time axis says \"Every 3 hours\", but the model counts every timestep as one hour, so it holds one third of the year's energy against a full year of capacity costs. Upstream weights each timestep 3 hours. There is no field for that, and nothing on the run warns.",
		);
		await w.finding(
			"#1526",
			"No snapshot weighting: the time axis reads Every 3 hours but every timestep counts 1 hour, and the run succeeds with a wrong answer and no warning",
			async () => Math.abs(Number(asWritten.replaceAll(",", "")) - 10132586933.38) / 10132586933.38 > 1e-3,
		);
		await w.finding(
			"#1526",
			"The wrong answer is silent: the run page says nothing about 3-hour timesteps counted as 1 hour",
			async () => !/weight|3 hours|one hour/i.test(await main.innerText()),
		);
		await toNetworkPage();
		await w.shot("18-time-axis-step", main.getByRole("region", { name: "Time axis" }).getByText("Every 3 hours"));

		// 11. Rescale
		w.step(
			"Rescale the model to one-hour timesteps",
			"Scale each cost per MWh by 3 and each energy size by 1/3: set load shedding's Marginal Cost to `6000`, the battery's Max Hours to `1` and the store's Capital Cost to `562.2089178751285`. Double-click a cell to edit it. Save the draft as `Workaround for 3-hour timesteps`.",
		);
		await toType("Generator");
		const shedding = await reveal("load shedding", "marginal_cost");
		const sheddingPanel = page.getByRole("dialog", { name: "load shedding · marginal_cost" });
		await w.finding(
			"unfiled-21",
			"Double-click on a series-capable number cell opens the series panel, not the editor",
			async () => {
				await shedding.dblclick();
				const editing = main.locator("input:focus");
				await expect(editing.or(sheddingPanel).first()).toBeVisible();
				const opened = await sheddingPanel.isVisible();
				await page.keyboard.press("Escape");
				await expect(sheddingPanel).toBeHidden();
				await expect(editing).toBeHidden();
				return opened;
			},
		);
		await w.finding(
			"#1790",
			"Enter on a series-capable number cell opens the series panel, not the editor",
			async () => {
				await shedding.click();
				await page.keyboard.press("Enter");
				// The editor opens first, and the panel slides in after it.
				const opened = await sheddingPanel
					.waitFor({ state: "visible", timeout: 3000 })
					.then(() => true)
					.catch(() => false);
				if (opened) {
					await expect(sheddingPanel.getByRole("button", { name: "Done" })).toBeInViewport();
					await expect(sheddingPanel).toHaveCSS("opacity", "1");
					await w.shot("19-enter-opens-series", sheddingPanel.getByRole("button", { name: "Done" }));
					await sheddingPanel.getByRole("button", { name: "Done" }).click();
				} else {
					await page.keyboard.press("Escape");
				}
				await expect(sheddingPanel).toBeHidden();
				return opened;
			},
		);
		const sheddingCell = await editCell("load shedding", "marginal_cost", "6000");
		await w.shot("20-edit-marginal-cost", sheddingCell);
		await toType("StorageUnit");
		await editCell("battery storage", "max_hours", "1");
		await toType("Store");
		await editCell("hydrogen storage", "capital_cost", "562.2089178751285");
		await toNetworkPage();
		const draft2 = page.getByRole("region", { name: "Draft" });
		await expect(draft2).toContainText("3");
		await draft2.getByRole("button", { name: "Save version…" }).click();
		const saveDialog2 = page.getByRole("dialog", { name: "Save a new version" });
		await saveDialog2.getByRole("textbox", { name: "Title" }).fill("Workaround for 3-hour timesteps");
		await w.shot("21-save-workaround", saveDialog2.getByRole("button", { name: "Save version" }));
		await saveDialog2.getByRole("button", { name: "Save version" }).click();
		await expect(saveDialog2).toBeHidden({ timeout: 30_000 });
		await expect(draft2).toBeHidden();

		// 12. Run again
		w.step(
			"Run again",
			"**Run… → Run**, and follow the run until it succeeds.",
			{ clip: true },
		);
		const objective2 = await runAndWait();
		await w.shot("22-run-workaround", objective2);
		const rescaled = (await objective2.innerText()).match(/-?[\d,]+(\.\d+)?/g)?.at(-1) ?? "";
		w.result("Objective, rescaled (upstream)", rescaled, 10132586933.378593, 1e-9);

		// 13. Sizes
		w.step(
			"Read the sizes",
			"From the run page, open **Components**, then each type in the sidebar: P Nom Opt and E Nom Opt hold the sizes. Reload a grid you opened before this run, or it shows the first run's sizes. The store's size is in rescaled units; multiply it by 3.",
		);
		await main.getByRole("link", { name: "Components", exact: true }).click();
		await expect(main.getByRole("heading", { name: "Bus", level: 1 })).toBeVisible();
		const sidebarType = async (type: string) => {
			await page
				.getByRole("navigation", { name: "Projects" })
				.getByRole("link", { name: new RegExp(`^${type}\\b`) })
				.first()
				.click();
			await expect(main.getByRole("heading", { name: type, level: 1 })).toBeVisible();
			await expect(main.getByRole("switch", { name: "Results" })).toBeChecked();
		};
		const read = async (row: string, column: string) => {
			const cell = await reveal(row, column);
			await expect(cell).toContainText(/\d/);
			return (await cell.innerText()).trim();
		};
		await sidebarType("Generator");
		const windBefore = await read("wind", "p_nom_opt");
		await w.shot("23-generator-capacity-stale", main.locator('[row-id="wind"] [col-id="p_nom_opt"]').first());
		await page.reload();
		await expect(main.getByRole("heading", { name: "Generator", level: 1 })).toBeVisible();
		await expect(main.getByRole("switch", { name: "Results" })).toBeChecked();
		const windAfter = await read("wind", "p_nom_opt");
		await w.finding(
			"#1775",
			"After a second run, a grid opened before it shows the first run's outputs under the new run's name, until the page is reloaded",
			async () => windBefore !== windAfter,
		);
		w.result("Wind P Nom Opt (MW)", windAfter, 32583.318314);
		w.result("Solar P Nom Opt (MW)", await read("solar", "p_nom_opt"), 26089.521123);
		await w.shot("24-generator-capacity", main.locator('[row-id="wind"] [col-id="p_nom_opt"]').first());
		await sidebarType("StorageUnit");
		await page.reload();
		await expect(main.getByRole("switch", { name: "Results" })).toBeChecked();
		w.result("Battery P Nom Opt (MW)", await read("battery storage", "p_nom_opt"), 14047.946668);
		await w.shot("25-battery-capacity", main.locator('[row-id="battery storage"] [col-id="p_nom_opt"]').first());
		await sidebarType("Link");
		w.result("Electrolysis P Nom Opt (MW)", await read("electrolysis", "p_nom_opt"), 3118.498489);
		w.result("Turbine P Nom Opt (MW)", await read("turbine", "p_nom_opt"), 9692.63366);
		await w.shot("26-link-capacity", main.locator('[row-id="turbine"] [col-id="p_nom_opt"]').first());
		await sidebarType("Store");
		await page.reload();
		await expect(main.getByRole("switch", { name: "Results" })).toBeChecked();
		const storeShown = await read("hydrogen storage", "e_nom_opt");
		w.result("Hydrogen store E Nom Opt × 3 (MWh)", (readNumber(storeShown) * 3).toLocaleString("en-GB", { minimumFractionDigits: 6, maximumFractionDigits: 6 }), 3672190.854893);
		await w.shot("27-store-capacity", main.locator('[row-id="hydrogen storage"] [col-id="e_nom_opt"]').first());

		// 14. Statistics
		w.step(
			"Costs, energy and prices",
			"On the network page, click **Open statistics**. Capex and opex are right as they stand. Supply and withdrawal are one third of the real energy: the load reads 22.088696 TWh for a 66.27 TWh year.",
		);
		await toNetworkPage();
		await main.getByRole("link", { name: "Open statistics" }).click();
		const builtIn = main.getByRole("region", { name: "Built-in statistics" });
		await expect(builtIn.getByRole("table").or(builtIn.getByRole("grid")).first()).toBeVisible({ timeout: 60_000 });
		await expect(builtIn).toContainText(/\d/, { timeout: 60_000 });
		await w.finding(
			"#1800",
			"Built-in statistics: Capex and Opex are past the right edge at 1440 px",
			async () => {
				const header = builtIn.getByRole("columnheader", { name: /^Capex/ });
				if ((await header.count()) === 0) {
					return true;
				}
				return header.evaluate((el) => {
					const r = el.getBoundingClientRect();
					// Its label is right-aligned, so the right edge is where the text is.
					const x = r.right - 2;
					if (x > window.innerWidth) {
						return true;
					}
					for (let a = el.parentElement; a !== null; a = a.parentElement) {
						const style = getComputedStyle(a);
						if (style.overflowX !== "visible") {
							const box = a.getBoundingClientRect();
							if (x > box.right || x < box.left) {
								return true;
							}
						}
					}
					return false;
				});
			},
		);
		await w.finding(
			"unfiled-25-headings",
			"Built-in statistics headings are attribute names (optimal_capacity, supply)",
			async () => /optimal_capacity|\bsupply\b/.test(await builtIn.innerText()),
		);
		const storeRow = builtIn.getByRole("row", { name: /^Store hydrogen storage/ });
		await w.finding(
			"#1539",
			"A Store's Optimal Capacity reads — in the built-in statistics",
			async () => (await storeRow.getByRole("gridcell").nth(2).innerText()).trim() === "—",
		);
		const measure = async (row: string, column: number) =>
			(await builtIn.getByRole("row", { name: new RegExp(`^${row}\\b`) }).getByRole("gridcell").nth(column).innerText()).trim();
		w.result("Capex wind (G)", await measure("Generator wind", 6), 4.180646);
		w.result("Capex solar (G)", await measure("Generator solar", 6), 1.684343);
		w.result("Capex battery (G)", await measure("StorageUnit battery storage", 6), 1.124633);
		w.result("Capex electrolysis (G)", await measure("Link electrolysis", 6), 0.739954);
		w.result("Capex turbine (G)", await measure("Link turbine", 6), 1.424007);
		w.result("Capex hydrogen store (G)", await measure("Store hydrogen storage", 6), 0.688179);
		w.result("Opex load shedding (M)", await measure("Generator load shedding", 7), 290.824885);
		await w.finding(
			"#1526",
			"Every energy statistic is in timestep units: the load reads 22.088696 TWh for a 66.27 TWh year",
			async () => /^22\.08/.test(await measure("Load demand", 5)),
		);
		await w.finding(
			"#1801",
			"No energy balance chart, and no sum of one attribute across components over time",
			async () => !/balance/i.test(await main.innerText()),
		);
		await w.shot("28-statistics", storeRow);

		w.step(
			"Count the hours and work out the price",
			"Click **Add custom statistic** twice: `hours_covered` with Expression `total_timestep_weight()`, and `electricity_price` in `currency/MWh` with Expression `mean(Bus[\"electricity\"].marginal_price) / 3`. The panel previews each value. Click **Save**.",
		);
		const custom = main.getByRole("region", { name: "Custom statistics" });
		for (const [name, unit, expression, expected] of [
			["hours_covered", "", "total_timestep_weight()", 2920],
			["electricity_price", "currency/MWh", 'mean(Bus["electricity"].marginal_price) / 3', 139.501934],
		] as const) {
			const panel = page.getByRole("dialog", { name: "Add custom statistic" });
			await expect(async () => {
				await main.getByRole("button", { name: "Add custom statistic" }).click();
				await expect(panel).toBeVisible({ timeout: 2000 });
			}).toPass({ timeout: 30_000 });
			await panel.getByRole("textbox", { name: "Name" }).fill(name);
			if (unit !== "") {
				await panel.getByRole("textbox", { name: "Unit (optional)" }).fill(unit);
			}
			await panel.getByLabel("Expression").fill(expression);
			await panel.getByRole("textbox", { name: "Name" }).click();
			await expect(panel).toBeVisible();
			const previewed = panel.getByRole("region", { name: "Value" }).locator("p").last();
			await expect(previewed).toHaveText(/^-?[\d,.]+/, { timeout: 60_000 });
			const shown = (await previewed.innerText()).split("\n")[0] ?? "";
			if (name === "electricity_price") {
				await w.shot("29-price-statistic", previewed);
			}
			await panel.getByRole("button", { name: "Save" }).click();
			await expect(panel).toBeHidden({ timeout: 60_000 });
			await expect(custom).toContainText(name, { timeout: 60_000 });
			if (name === "electricity_price") {
				w.result("Mean electricity price, ÷ 3 (currency/MWh)", shown, expected);
			} else {
				expect(shown).toBe(expected.toLocaleString("en-GB"));
			}
		}
		await expect(custom).toContainText("139.5", { timeout: 60_000 });
		await w.shot("30-custom-statistics", custom);
		await toNetworkPage();
		const history = main.getByRole("region", { name: "History" });
		await expect(history).toContainText("v7");
		const firstHistory = await history.innerText();
		await w.finding(
			"#1776",
			"After a custom statistic is saved, the network page's History shows Unknown version until the page is reloaded",
			async () => /Unknown version/.test(firstHistory),
		);
		await w.shot("31-history", history);
		await w.finding(
			"unfiled-17-statistics",
			"Each custom statistic saves a version at once (replace derived values), outside the draft",
			async () => {
				await page.reload();
				await expect(history).toContainText("v7");
				return /replace derived values/.test(await history.innerText());
			},
		);

		w.step(
			"Read the price and the hydrogen level",
			"Open the **Bus** grid and click the electricity row's Marginal Price chip: its mean divided by 3 is the price. Then open the **Store** grid and click the hydrogen storage row's E chip: the store fills from February to October.",
		);
		await toType("Bus");
		await reveal("electricity", "marginal_price");
		await main.getByRole("button", { name: "Open the marginal_price series of electricity" }).click();
		const pricePanel = page.getByRole("dialog", { name: "electricity · marginal_price" });
		await expect(pricePanel).toContainText(/Mean/i, { timeout: 60_000 });
		await w.shot("32-electricity-price", pricePanel);
		await w.finding(
			"unfiled-32",
			"The series table prints full float precision while grids round",
			async () => /\d\.\d{9,}/.test(await pricePanel.innerText()),
		);
		await pricePanel.getByRole("button", { name: "Done" }).or(pricePanel.getByRole("button", { name: "Close" })).first().click();
		await expect(pricePanel).toBeHidden();
		await toType("Store");
		await reveal("hydrogen storage", "e");
		await main.getByRole("button", { name: "Open the e series of hydrogen storage" }).click();
		const levelPanel = page.getByRole("dialog", { name: "hydrogen storage · e" });
		await expect(levelPanel).toContainText(/Mean/i, { timeout: 60_000 });
		await w.shot("33-hydrogen-level", levelPanel.getByRole("img", { name: "e of hydrogen storage over time" }));
	}
}
