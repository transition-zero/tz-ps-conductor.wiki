import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Locator } from "@playwright/test";
import type { Walk } from "./runner.ts";

const PROJECT = "Quickstart 2";
const NETWORK = "Three-zone market";
// The page's generators.csv, which a user writes before step 4.
const GENERATORS = `name,bus,p_nom,marginal_cost
gen_A,zone_1,140,7.5
gen_B,zone_1,285,6
gen_C,zone_2,90,14
gen_D,zone_3,85,10
`;
const GENERATORS_CSV = resolve(import.meta.dirname, "generators.csv");

// runner.ts imports this script, so a value import from it would deadlock.
const number = (shown: string) =>
	Number(shown.replaceAll(",", "").replaceAll("\u2212", "-").match(/-?\d+(\.\d+)?/)?.[0]);

export default async function (w: Walk) {
	const { page, expect } = w;
	const main = page.getByRole("main");
	const banner = page.getByRole("banner");
	const heading = main.getByRole("heading", { name: NETWORK, level: 1 });
	const sidebar = page.getByRole("navigation", { name: "Projects" });

	async function toNetworkPage() {
		if (!(await heading.isVisible())) {
			const crumb = page
				.getByRole("navigation", { name: "breadcrumb" })
				.getByRole("link", { name: NETWORK, exact: true });
			// A run page's breadcrumb is Runs / <id>, so it goes through the sidebar.
			if ((await crumb.count()) > 0) {
				await crumb.click();
			} else {
				await sidebar.getByRole("link", { name: NETWORK, exact: true }).first().click();
			}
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

	async function addToDraft(sheet: Locator) {
		await sheet.getByRole("button", { name: /^Add .*to draft$/ }).click();
		await expect(sheet).toBeHidden();
	}

	async function field(sheet: Locator, name: string) {
		const box = sheet.getByRole("textbox", { name, exact: true });
		if ((await box.count()) === 0) {
			const showAll = sheet.getByRole("button", { name: /^Show all \d+ fields$/ });
			if ((await showAll.count()) > 0) {
				await showAll.click();
			}
		}
		return box;
	}

	// 1. Create the project and the network
	w.step(
		"Create the project and the network",
		"**Projects → New project.** Name: `Quickstart 2`. Then **New network**: Name `Three-zone market`, Framework PyPSA, and under **Time axis → Define** one hourly step from 1 Jan 2026 00:00. Click **Create network**.",
	);
	await page.goto(new URL("/projects", page.url()).href);
	const newProject = banner.getByRole("button", { name: "New project" });
	await expect(newProject).toBeVisible();
	await newProject.click();
	const projectDialog = page.getByRole("dialog", { name: "New project" });
	await projectDialog.getByLabel("Name").fill(PROJECT);
	await projectDialog.getByLabel("Name").press("Enter");
	await expect(
		main.getByRole("heading", { name: PROJECT, level: 1 }),
	).toBeVisible();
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
	await w.shot("01-new-network", create);
	await create.click();
	await expect(heading).toBeVisible();

	// 2. Add the buses
	w.step(
		"Add the three buses in one sheet",
		"**Add component → Bus.** Name: `zone_1`. Click **Add another name** twice; it fills in `zone_2` and `zone_3`. V Nom: `11`, which applies to all three. Click **Add 3 buses to draft**.",
	);
	let sheet = await openAdd("Bus", "02-add-component-menu");
	await sheet.getByRole("textbox", { name: "Name", exact: true }).fill("zone_1");
	const another = sheet.getByRole("button", { name: "Add another name" });
	for (const name of ["zone_2", "zone_3"]) {
		await another.click();
		await expect(page.locator("input:focus")).toHaveValue(name);
	}
	await (await field(sheet, "V Nom")).fill("11");
	const addBuses = sheet.getByRole("button", { name: /^Add 3 .*to draft$/ });
	await w.shot("03-add-three-buses", addBuses);
	await addToDraft(sheet);
	await w.finding(
		"unfiled-14",
		"Add to draft leaves the network page, so each new type needs the breadcrumb first",
		async () => {
			const shown = main.getByRole("heading", { level: 1 }).first();
			await expect(shown).toBeVisible();
			return (await shown.innerText()).trim() !== NETWORK;
		},
	);

	// 3. Add the loads
	w.step(
		"Add the loads",
		"**Add component → Load**, one sheet each: `load_1` on `zone_1` with P Set 50 MW, `load_2` on `zone_2` with 60 MW, and `load_3` on `zone_3` with 300 MW.",
	);
	for (const [name, bus, demand] of [
		["load_1", "zone_1", "50"],
		["load_2", "zone_2", "60"],
		["load_3", "zone_3", "300"],
	] as const) {
		sheet = await openAdd("Load");
		await sheet.getByRole("textbox", { name: "Name", exact: true }).fill(name);
		await pick(sheet, "Bus", bus);
		await (await field(sheet, "P Set")).fill(demand);
		if (name === "load_1") {
			await w.shot("04-add-load", sheet.getByRole("button", { name: /to draft$/ }));
		}
		await addToDraft(sheet);
	}
	await w.finding(
		"#1797",
		"Rows with different values need one sheet each: the three loads take three sheets",
		async () => {
			sheet = await openAdd("Load");
			await sheet.getByRole("textbox", { name: "Name", exact: true }).fill("probe");
			await sheet.getByRole("button", { name: "Add another name" }).click();
			const separateBus = await sheet
				.getByRole("button", { name: "Separate values for Bus" })
				.count();
			await page.keyboard.press("Escape");
			const discard = page.getByRole("button", { name: /^Discard/ });
			if (await discard.isVisible()) {
				await discard.click();
			}
			await expect(sheet).toBeHidden();
			return separateBus === 0;
		},
	);

	// 4. Import the generators
	w.step(
		"Import the generators from a CSV file",
		"Four generators with different buses and costs are quicker as a file. In the sidebar, open **+ empty types → Generator**, click **Import**, and choose `generators.csv`. The review lists 4 new rows. Click **Add 4**.",
	);
	await toNetworkPage();
	const generatorLink = sidebar.getByRole("link", { name: /^Generator\b/ }).first();
	if (!(await generatorLink.isVisible())) {
		await sidebar.getByText(/^\+ \d+ empty types?$/).first().click();
	}
	await generatorLink.click();
	await expect(main.getByRole("heading", { name: "Generator", level: 1 })).toBeVisible();
	const importButton = main.getByRole("button", { name: "Import", exact: true });
	await expect(importButton).toBeEnabled();
	await importButton.click();
	const importDialog = page.getByRole("dialog", { name: "Import Generator" });
	await writeFile(GENERATORS_CSV, GENERATORS);
	await importDialog.locator('input[type="file"]').setInputFiles(GENERATORS_CSV);
	const review = importDialog.getByRole("region", { name: "Import review" });
	await expect(review).toContainText("gen_D");
	await expect(importDialog.getByRole("status")).toHaveText(/4 new/);
	const apply = importDialog.getByRole("button", { name: /^Add 4/ });
	await w.shot("05-import-generators", apply);
	await w.finding(
		"unfiled-20",
		"Component import review lists names only, not the values it will write",
		async () => !/zone_1|285|7\.5/.test(await review.innerText()),
	);
	await apply.click();
	await expect(importDialog).toBeHidden();
	await expect(main.locator('[row-id="gen_D"]').first()).toBeVisible();
	await w.shot("06-generators-imported", main.locator('[row-id="gen_A"] [col-id="name"]'));

	// 5. Add the lines
	w.step(
		"Add the lines",
		"**Add component → Line**, one sheet each, with R 0.01 Ohm on all three: `line_1` from `zone_1` to `zone_2` with X 0.02 Ohm and S Nom 126 MVA; `line_2` from `zone_1` to `zone_3` with X 0.02 and S Nom 250; `line_3` from `zone_2` to `zone_3` with X 0.01 and S Nom 130.",
	);
	for (const [name, bus0, bus1, x, sNom] of [
		["line_1", "zone_1", "zone_2", "0.02", "126"],
		["line_2", "zone_1", "zone_3", "0.02", "250"],
		["line_3", "zone_2", "zone_3", "0.01", "130"],
	] as const) {
		sheet = await openAdd("Line");
		await sheet.getByRole("textbox", { name: "Name", exact: true }).fill(name);
		await pick(sheet, "Bus0", bus0);
		await pick(sheet, "Bus1", bus1);
		await (await field(sheet, "X")).fill(x);
		await (await field(sheet, "R")).fill("0.01");
		await (await field(sheet, "S Nom")).fill(sNom);
		if (name === "line_1") {
			await w.shot("07-add-line", sheet.getByRole("button", { name: /to draft$/ }));
		}
		await addToDraft(sheet);
	}

	// 6. Save
	w.step(
		"Save the draft",
		"The draft bar shows 13 unsaved changes. Click **Save version…**, give it the title `Quickstart 2: three-zone market`, and click **Save version**.",
	);
	await toNetworkPage();
	const draft = page.getByRole("region", { name: "Draft" });
	await expect(draft).toContainText("13");
	await w.finding(
		"unfiled-16",
		"The network page says No components yet with a draft of 13 changes",
		async () => main.getByText("No components yet.").isVisible(),
	);
	await w.finding(
		"#1712",
		"History shows a raw request id (request urn:uuid:…) under a version with no description",
		async () => /urn:uuid:/.test(await main.getByRole("region", { name: "History" }).innerText()),
	);
	const saveButton = draft.getByRole("button", { name: "Save version…" });
	await w.shot("08-draft", saveButton);
	await saveButton.click();
	const saveDialog = page.getByRole("dialog", { name: "Save a new version" });
	await saveDialog
		.getByRole("textbox", { name: "Title" })
		.fill("Quickstart 2: three-zone market");
	await saveDialog.getByRole("button", { name: "Save version" }).click();
	await expect(saveDialog).toBeHidden();
	await expect(draft).toBeHidden();

	async function openRun() {
		await toNetworkPage();
		const runButton = banner.getByRole("button", { name: "Run…" });
		await expect(runButton).toBeEnabled();
		await runButton.click();
		const dialog = page.getByRole("alertdialog", { name: `Run ${NETWORK}?` });
		await expect(dialog.getByRole("button", { name: "Run", exact: true })).toBeEnabled();
		return dialog;
	}

	async function chooseMethod(dialog: Locator, label: string, shot?: string) {
		await dialog.getByRole("combobox", { name: "Method" }).click();
		const option = page.getByRole("option", { name: label, exact: true });
		if (shot !== undefined) {
			await w.shot(shot, option);
		}
		await option.click();
		await expect(dialog.getByRole("combobox", { name: "Method" })).toContainText(label);
	}

	async function follow(dialog: Locator) {
		await dialog.getByRole("button", { name: "Run", exact: true }).click();
		const changed = dialog.getByText(/changed since this dialog was opened/);
		const started = page.getByRole("link", { name: /^(Queued|Running)/ }).first();
		await expect(changed.or(started)).toBeVisible();
		if (await changed.isVisible()) {
			await dialog.getByRole("button", { name: "Run the current version" }).click();
		}
		await expect(dialog).toBeHidden();
		await started.click();
		await expect(banner.getByText(/^(Succeeded|Failed)/).first()).toBeVisible({
			timeout: 180_000,
		});
		await expect(banner.getByText(/^Succeeded/).first()).toBeVisible();
		return new URL(page.url()).pathname.split("/").at(-1) ?? "";
	}

	// 7. Optimise
	w.step(
		"Optimise",
		"Click **Run…** in the header. Keep **Method: Optimize** and the other defaults, and click **Run**. Then click the **Running** link to follow the run until it succeeds, with objective 2,835.",
		{ clip: true },
	);
	let runDialog = await openRun();
	await expect(runDialog.getByRole("combobox", { name: "Method" })).toContainText("Optimize");
	await w.finding(
		"unfiled-33",
		"The run dialog's help for Solver says \"The solver linopy hands the model to.\"",
		async () => {
			const about = runDialog.getByRole("button", { name: "About Solver" });
			if ((await about.count()) === 0) {
				return (await runDialog.innerText()).includes("linopy");
			}
			await about.click();
			const said = (await runDialog.innerText()).includes("linopy");
			await about.click();
			return said;
		},
	);
	await runDialog.getByRole("button", { name: "About Method" }).click();
	await expect(page.getByRole("dialog", { name: "Method" })).toBeVisible();
	await w.shot("09-run-dialog", runDialog.getByRole("button", { name: "Run", exact: true }));
	const optimised = await follow(runDialog);
	const objective = main.getByRole("region", { name: "Objective" });
	await expect(objective).toContainText(/\d/);
	await w.shot("10-run-succeeded", objective);
	// The card shows the value rounded, then in full; the last number is the full one.
	w.result(
		"Objective",
		(await objective.innerText()).match(/-?[\d,]+(\.\d+)?/g)?.at(-1) ?? "",
		2835,
	);
	await w.finding(
		"unfiled-24",
		"The run log tells a UI user to run n.sanitize() or warns of undefined carriers",
		async () => {
			const text = await page.locator("body").innerText();
			const lines = text
				.split("\n")
				.filter((line) => /sanitize|carriers? .*(not defined|undefined)/i.test(line));
			console.log("run log advice:", JSON.stringify(lines));
			return lines.length > 0;
		},
	);
	await w.finding(
		"#1803",
		"No view of the optimisation model (n.model, Bus-nodal_balance)",
		async () => !/nodal_balance/.test(await page.locator("body").innerText()),
	);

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
	const reveal = async (row: string, column: string) => {
		const cell = main.locator(`[row-id="${row}"] [col-id="${column}"]`);
		if (!(await inView(row, column))) {
			await main.locator(`[row-id="${row}"] [col-id="name"]`).click();
			for (let i = 0; i < 80 && !(await inView(row, column)); i++) {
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
	async function outputsOnly() {
		await main.getByRole("button", { name: /^Columns/ }).click();
		await page.getByRole("button", { name: "Outputs only" }).click();
		await page.keyboard.press("Escape");
	}
	// The grid first shows the network's version from before the run, then the run's;
	// waiting on the header's run id waits for the second.
	const sidebarType = async (type: string, run: string) => {
		await sidebar
			.getByRole("link", { name: new RegExp(`^${type}\\b`) })
			.first()
			.click();
		await expect(main.getByRole("heading", { name: type, level: 1 })).toBeVisible();
		await expect(page.getByText(`Results of run ${run.slice(0, 8)}`)).toBeVisible();
		await expect(main.locator("[row-id]").first()).toBeVisible();
	};

	// 8. Read the optimisation results
	w.step(
		"Read the prices, dispatch and flows",
		"From the run page, open **Components**. On each of Bus, Generator and Line, click **Columns → Outputs only** to see Marginal Price and V Ang (degrees), P, and P0 and P1. line_1 is at its 126 MW limit.",
	);
	await main.getByRole("link", { name: "Components", exact: true }).click();
	await expect(main.locator('[row-id="zone_1"]').first()).toBeVisible();
	await outputsOnly();
	for (const [bus, price] of [
		["zone_1", 7.5],
		["zone_2", 11.25],
		["zone_3", 10],
	] as const) {
		w.result(`${bus} Marginal Price`, await read(bus, "marginal_price"), price, 1e-4);
	}
	await w.shot("11-bus-prices", main.locator('[row-id="zone_1"] [col-id="marginal_price"]'));
	for (const [bus, angle] of [
		["zone_1", 0.8996857918],
		["zone_2", -0.2935816777],
		["zone_3", -0.606104114],
	] as const) {
		w.result(`${bus} V Ang after optimising (degrees)`, await read(bus, "v_ang"), angle, 1e-5);
	}
	await w.finding(
		"#1805",
		"V Ang is shown in radians only; upstream shows degrees",
		async () => !/°|deg/i.test(await main.innerText()),
	);
	await sidebarType("Generator", optimised);
	await outputsOnly();
	await w.finding(
		"#1713",
		"Dispatch and flow (P, P0, P1) are off screen even with Columns → Outputs only",
		async () => !(await inView("gen_A", "p")),
	);
	for (const [gen, p] of [
		["gen_A", 50],
		["gen_B", 285],
		["gen_C", 0],
		["gen_D", 75],
	] as const) {
		w.result(`${gen} P after optimising`, await read(gen, "p"), p, 1e-4);
	}
	await w.shot("12-generator-dispatch", main.locator('[row-id="gen_A"] [col-id="p"]'));
	await sidebarType("Line", optimised);
	await outputsOnly();
	for (const [line, p0] of [
		["line_1", 126],
		["line_2", 159],
		["line_3", 66],
	] as const) {
		w.result(`${line} P0 after optimising`, await read(line, "p0"), p0, 1e-4);
		w.result(`${line} P1 after optimising`, await read(line, "p1"), -p0, 1e-4);
	}
	await w.shot("13-line-flows", main.locator('[row-id="line_1"] [col-id="p0"]'));

	// 9. Fix the optimal dispatch
	w.step(
		"Fix the optimal dispatch",
		"Click **Run…** in the header again. Choose **Method → Fix optimal dispatch** and click **Run**. The run writes a new version whose generator set-points are the dispatch just found.",
		{ clip: true },
	);
	runDialog = await openRun();
	await chooseMethod(runDialog, "Fix optimal dispatch", "14-method-menu");
	await w.shot("15-fix-dispatch", runDialog.getByRole("button", { name: "Run", exact: true }));
	await follow(runDialog);
	await w.shot("16-fix-succeeded", banner.getByText(/^Succeeded/).first());

	// 10. Run the power flow
	w.step(
		"Run the AC power flow",
		"Click **Three-zone market** in the sidebar, then **Run…**. Choose **Method → Power flow** and click **Run**. The dialog names v4, the version the fix wrote. The run page's Objective reads \"None for this method\".",
		{ clip: true },
	);
	runDialog = await openRun();
	await chooseMethod(runDialog, "Power flow");
	await w.finding(
		"#1777",
		"After a Fix optimal dispatch run, the network page and the Run dialog still name the version before it",
		async () => !/This runs v\d+ Fix optimal dispatch run of/.test(await runDialog.innerText()),
	);
	await w.shot("17-power-flow", runDialog.getByRole("button", { name: "Run", exact: true }));
	const flowed = await follow(runDialog);
	await expect(banner.getByText(/Fix optimal dispatch run of v\d+/).first()).toBeVisible();
	await expect(objective).toContainText("None for this method");
	await w.shot("18-pf-succeeded", objective);
	await w.finding(
		"#2105",
		"On a run's page, the run id's Copy button wraps onto a line of its own",
		async () => {
			const id = page.getByText(flowed, { exact: true }).first();
			const copy = id.locator("xpath=following-sibling::button[1]");
			const idBox = await id.boundingBox();
			const copyBox = await copy.boundingBox();
			if (idBox === null || copyBox === null) {
				throw new Error("run id or its Copy button not found");
			}
			return copyBox.y > idBox.y + idBox.height / 2;
		},
	);
	await w.finding(
		"#1793",
		"A power flow run's solver output shows only \"Running pf()\": no iterations, error or convergence",
		async () => {
			const log = page.getByText("Running pf()");
			await expect(log).toBeVisible();
			const text = await page.locator("body").innerText();
			return !/converged|n_iter|iteration/i.test(text);
		},
	);
	await w.finding(
		"unfiled-2",
		"No AC power flow: no losses, no reactive power, no voltage magnitude",
		async () => !(await objective.innerText()).includes("None for this method"),
	);

	// 11. Read the power flow results
	w.step(
		"Read the losses, reactive power and voltages",
		"Open **Components** from the run page. Generator: gen_A, the slack, now makes 53.861 MW, covering the losses. Line: P0 + P1 is no longer 0, and Q0 and Q1 carry reactive power. Bus: V Mag Pu and V Ang.",
	);
	await main.getByRole("link", { name: "Components", exact: true }).click();
	await expect(main.locator('[row-id="zone_1"]').first()).toBeVisible();
	await sidebarType("Generator", flowed);
	await outputsOnly();
	w.result("gen_A Q after power flow", await read("gen_A", "q"), 7.3793262813, 1e-4);
	w.result("gen_A P after power flow", await read("gen_A", "p"), 53.8607046647, 1e-4);
	w.result("gen_B P after power flow", await read("gen_B", "p"), 285, 1e-4);
	w.result("gen_D P after power flow", await read("gen_D", "p"), 75, 1e-4);
	await w.shot("19-pf-generators", main.locator('[row-id="gen_A"] [col-id="p"]'));
	await sidebarType("Line", flowed);
	await outputsOnly();
	let losses = 0;
	for (const [line, p0, p1, q0, q1] of [
		["line_1", 124.8431893433, -123.5548336655, -1.8115672744, 4.38827863],
		["line_2", 164.0175153214, -161.7872493828, 9.1908935557, -4.7303616786],
		["line_3", 63.5548336653, -63.2127506157, -4.3882786293, 4.7303616789],
	] as const) {
		// Q0 is empty in the optimisation's results, so reading it first waits out the
		// grid's moment on the earlier version's rows.
		w.result(`${line} Q0 after power flow`, await read(line, "q0"), q0, 1e-4);
		w.result(`${line} Q1 after power flow`, await read(line, "q1"), q1, 1e-4);
		const shownP0 = await read(line, "p0");
		const shownP1 = await read(line, "p1");
		w.result(`${line} P0 after power flow`, shownP0, p0, 1e-4);
		w.result(`${line} P1 after power flow`, shownP1, p1, 1e-4);
		losses += number(shownP0) + number(shownP1);
	}
	w.result("Losses, sum of P0 + P1 (MW)", losses.toFixed(6), 3.860704666, 1e-4);
	await w.shot("20-pf-lines", main.locator('[row-id="line_1"] [col-id="p0"]'));
	await sidebarType("Bus", flowed);
	await outputsOnly();
	for (const [bus, mag, angle] of [
		["zone_1", 1.0, 0.0],
		["zone_2", 0.9901999827, -1.2027647377],
		["zone_3", 0.9852781092, -1.5325288205],
	] as const) {
		w.result(`${bus} V Mag Pu after power flow`, await read(bus, "v_mag_pu"), mag, 1e-5);
		w.result(`${bus} V Ang after power flow (degrees)`, await read(bus, "v_ang"), angle, 1e-5);
	}
	await w.shot("21-pf-buses", main.locator('[row-id="zone_2"] [col-id="v_mag_pu"]'));
}
