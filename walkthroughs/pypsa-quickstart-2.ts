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

export default async function (w: Walk) {
	const { page, expect } = w;
	const main = page.getByRole("main");
	const banner = page.getByRole("banner");

	async function openType(link: RegExp) {
		await main
			.getByRole("navigation", { name: "Component types" })
			.getByRole("link", { name: link })
			.click();
	}

	async function openPanel(plural: string, shot?: string) {
		await main.getByRole("button", { name: `More ways to add ${plural}` }).click();
		const item = page.getByRole("menuitem", { name: "Add in a panel…" });
		if (shot !== undefined) await w.shot(shot, item);
		await item.click();
		const form = page.getByRole("form", { name: `Add ${plural}` });
		await expect(form).toBeVisible();
		return form;
	}

	async function names(form: Locator, first: string, expected: string[]) {
		await form.getByRole("textbox", { name: "Name", exact: true }).fill(first);
		for (const [i, name] of expected.entries()) {
			await form.getByRole("button", { name: "Add another name" }).click();
			await expect(form.getByRole("textbox", { name: `Name ${i + 2}` })).toHaveValue(name);
		}
	}

	async function pick(box: Locator, name: string) {
		await box.fill(name);
		await page.getByRole("option", { name, exact: true }).click();
		await expect(box).toHaveValue(name);
	}

	async function addToDraft(form: Locator, count: number, plural: string) {
		await form.getByRole("button", { name: `Add ${count} ${plural} to draft` }).click();
		await expect(form).toBeHidden();
	}

	// The scroll fades are scroll-driven animations: their endTime is not Infinity, and
	// their `finished` never settles, so w.shot would wait on them for ever.
	const skipScrollDriven = () => {
		const all = document.getAnimations.bind(document);
		document.getAnimations = () =>
			all().filter((a) => a.timeline === null || a.timeline instanceof DocumentTimeline);
	};
	await page.addInitScript(skipScrollDriven);
	await page.evaluate(skipScrollDriven);

	// 1. Create the project and the network
	w.step(
		"Create the project and the network",
		"On **Home**, click **New project**, name it `Quickstart 2` and click **Create project**. Then click **New network**: Name `Three-zone market`, and under **Time axis → Define** start at 1 Jan 2026 00:00 for 1 hour. Click **Create network**.",
	);
	const newProject = page.getByRole("button", { name: "New project" });
	await expect(newProject).toBeVisible();
	await newProject.click();
	const projectDialog = page.getByRole("dialog", { name: "New project" });
	await projectDialog.getByLabel("Name").fill(PROJECT);
	await projectDialog.getByRole("button", { name: "Create project" }).click();
	await expect(main.getByRole("heading", { name: PROJECT, level: 1 })).toBeVisible();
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
	const create = networkDialog.getByRole("button", { name: "Create network" });
	await w.shot("01-new-network", create);
	await create.click();
	await expect(main.getByRole("heading", { name: NETWORK, level: 1 })).toBeVisible();

	// 2. Add the buses
	w.step(
		"Add the three buses in one panel",
		"Open **Components → Buses**, then **▾ → Add in a panel…**. Name: `zone_1`. Click **Add another name** twice; it fills in `zone_2` and `zone_3`. v_nom: `11`, which applies to all three. Click **Add 3 buses to draft**.",
	);
	await main.getByRole("navigation", { name: "Network" }).getByRole("link", { name: "Components" }).click();
	await openType(/^Buses/);
	let form = await openPanel("buses", "02-add-menu");
	await names(form, "zone_1", ["zone_2", "zone_3"]);
	await form.getByRole("textbox", { name: "v_nom" }).fill("11");
	await w.shot("03-add-three-buses", form.getByRole("button", { name: /^Add 3 buses/ }));
	await addToDraft(form, 3, "buses");

	// 3. Add the loads
	w.step(
		"Add the three loads in one panel",
		"Open **Loads**, then **▾ → Add in a panel…**. Name `load_1`, and **Add another name** twice. Click **Separate values** beside Bus and beside p_set, and fill in each load's bus and demand. Click **Add 3 loads to draft**.",
	);
	await openType(/^Loads/);
	form = await openPanel("loads");
	await names(form, "load_1", ["load_2", "load_3"]);
	await w.finding(
		"#1797",
		"Rows with different values need one sheet each: the three loads take three sheets",
		async () => (await form.getByRole("button", { name: "Separate values for Bus" }).count()) === 0,
	);
	await form.getByRole("button", { name: "Separate values for Bus" }).click();
	await form.getByRole("button", { name: "Separate values for Demand" }).click();
	for (const [load, bus, demand] of [
		["load_1", "zone_1", "50"],
		["load_2", "zone_2", "60"],
		["load_3", "zone_3", "300"],
	] as const) {
		await pick(form.getByRole("combobox", { name: `Bus for ${load}` }), bus);
		await form.getByRole("textbox", { name: `Demand for ${load}` }).fill(demand);
	}
	await w.shot("04-add-loads", form.getByRole("button", { name: /^Add 3 loads/ }));
	await addToDraft(form, 3, "loads");

	// 4. Import the generators
	w.step(
		"Import the generators from a CSV file",
		"Four generators with different buses and costs are quicker as a file. Open **Generators**, then **▾ → Import CSV…**, and choose `generators.csv`. The review lists 4 new rows. Click **Import**.",
	);
	await openType(/^Generators/);
	await main.getByRole("button", { name: "More ways to add generators" }).click();
	await page.getByRole("menuitem", { name: "Import CSV…" }).click();
	const importDialog = page.getByRole("dialog", { name: "Import generators" });
	await writeFile(GENERATORS_CSV, GENERATORS);
	await importDialog.locator('input[type="file"]').setInputFiles(GENERATORS_CSV);
	const apply = importDialog.getByRole("button", { name: /^Import/ });
	await expect(apply).toBeEnabled();
	await w.shot("05-import-generators", apply);
	await apply.click();
	await expect(importDialog).toBeHidden();
	await w.shot("06-generators-imported");

	// 5. Add the lines
	w.step(
		"Add the three lines in one panel",
		"Open **Lines**, then **▾ → Add in a panel…**. Name `line_1`, and **Add another name** twice. r: `0.01` Ohm for all three. Click **Separate values** beside bus0, bus1, x and s_nom, and fill them in from the table. Click **Add 3 lines to draft**.",
	);
	await openType(/^Lines/);
	form = await openPanel("lines");
	await names(form, "line_1", ["line_2", "line_3"]);
	await form.getByRole("textbox", { name: "r", exact: true }).fill("0.01");
	for (const field of ["From bus", "To bus", "Series reactance", "Thermal rating"]) {
		await form.getByRole("button", { name: `Separate values for ${field}` }).click();
	}
	for (const [line, bus0, bus1, x, sNom] of [
		["line_1", "zone_1", "zone_2", "0.02", "126"],
		["line_2", "zone_1", "zone_3", "0.02", "250"],
		["line_3", "zone_2", "zone_3", "0.01", "130"],
	] as const) {
		await pick(form.getByRole("combobox", { name: `From bus for ${line}` }), bus0);
		await pick(form.getByRole("combobox", { name: `To bus for ${line}` }), bus1);
		await form.getByRole("textbox", { name: `Series reactance for ${line}` }).fill(x);
		await form.getByRole("textbox", { name: `Thermal rating for ${line}` }).fill(sNom);
	}
	await w.shot("07-add-lines", form.getByRole("button", { name: /^Add 3 lines/ }));
	await addToDraft(form, 3, "lines");

	// 6. Save
	w.step(
		"Save the version",
		"The version chip reads **V1 · Draft · 13 changes**. Click **Save version**, give it the title `Quickstart 2: three-zone market`, and click **Save v2**.",
	);
	const chip = banner.getByRole("button", { name: /Draft · 13 changes/ });
	await expect(chip).toBeVisible();
	const saveButton = main.getByRole("button", { name: "Save version", exact: true });
	await w.shot("08-draft", saveButton);
	await saveButton.click();
	const saveDialog = page.getByRole("dialog", { name: "Save a new version" });
	await expect(saveDialog).toBeVisible();
	await saveDialog.getByRole("textbox", { name: "Title" }).fill("Quickstart 2: three-zone market");
	await saveDialog.getByRole("button", { name: /^Save (v2|version)$/ }).click();
	await expect(saveDialog).toBeHidden();
	await expect(banner.getByRole("button", { name: /^V2/ })).toBeVisible();

	// The grid renders a few cells either side of its viewport, and pins columns over
	// its left edge, so a rendered cell can still be hidden: this asks what is on top at
	// the cell's centre.
	const cellOf = (grid: string, row: string, column: string) =>
		main
			.getByRole("grid", { name: grid })
			.getByRole("row")
			.filter({ has: page.getByRole("gridcell", { name: row, exact: true }) })
			.locator(`.ag-cell[col-id="${column}"]`)
			.first();
	const inView = async (cell: Locator) =>
		(await cell.count()) > 0 &&
		cell.evaluate((el) => {
			const r = el.getBoundingClientRect();
			const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
			return top !== null && el.contains(top);
		});
	const read = async (grid: string, row: string, column: string) => {
		const cell = cellOf(grid, row, column);
		if (!(await inView(cell))) {
			await cellOf(grid, row, "name").click();
			for (let i = 0; i < 80 && !(await inView(cell)); i++) {
				await page.keyboard.press("ArrowRight");
			}
		}
		await expect(cell).toContainText(/\d/);
		return (await cell.innerText()).trim();
	};
	// Columns → search, then tick each column the search finds.
	async function showColumns(...fields: string[]) {
		await main.getByRole("button", { name: "Columns" }).click();
		const search = page.getByRole("searchbox", { name: "Search columns" });
		for (const field of fields) {
			await search.fill(field);
			// Each column's label points at an id that ends in its field's name.
			const box = page.locator(`label[for$="-${field}"]`).getByRole("checkbox");
			await expect(box).toBeVisible();
			if ((await box.getAttribute("aria-checked")) !== "true") await box.click();
		}
		await page.keyboard.press("Escape");
	}

	// 7. Solve
	w.step(
		"Optimise",
		"Click **Solve** in the header. Keep **Method: Optimize** and the other defaults, and click **Solve**. The Solve page follows the run until it succeeds, with objective 2,835.",
		{ clip: true },
	);
	await main.getByRole("button", { name: "Solve", exact: true }).click();
	const solveDialog = page.getByRole("dialog", { name: `Solve ${NETWORK}?` });
	await expect(solveDialog.getByRole("combobox", { name: "Method" })).toHaveText(/Optimize/);
	await solveDialog.getByRole("button", { name: "About Method" }).click();
	await expect(page.getByRole("dialog", { name: "Method" })).toBeVisible();
	await w.shot("09-solve-dialog", solveDialog.getByRole("button", { name: "Solve", exact: true }));
	await solveDialog.getByRole("button", { name: "Solve", exact: true }).click();
	await expect(solveDialog).toBeHidden();
	const run = main.getByRole("region", { name: "Run" });
	await expect(run.getByText(/^Succeeded/).first()).toBeVisible({ timeout: 180_000 });
	const outcome = run.getByRole("region", { name: "Outcome" });
	await expect(outcome).toContainText(/Objective/);
	await w.shot("10-solve-succeeded", outcome);
	w.result(
		"Objective",
		(await outcome.innerText()).match(/Objective\s*(-?[\d,.]+)/)?.[1] ?? "",
		2835,
		1e-4,
	);
	await w.finding(
		"#2105",
		"On a run's page, the run id's Copy button wraps onto a line of its own",
		async () => {
			const id = run.getByText(/^[0-9a-f]{8}$/).first();
			const idBox = await id.boundingBox();
			const copyBox = await run.getByRole("button", { name: "Copy the run id" }).boundingBox();
			if (idBox === null || copyBox === null) throw new Error("run id or its Copy button not found");
			return copyBox.y > idBox.y + idBox.height / 2;
		},
	);
	await w.finding(
		"#1803",
		"No view of the optimisation model (n.model, Bus-nodal_balance)",
		async () => !/nodal_balance/.test(await page.locator("body").innerText()),
	);

	// 8. Read the optimisation results
	w.step(
		"Read the prices, dispatch and flows",
		"Click **View results**: the Components tab opens on the version the solve wrote, with **Results** on. On Buses, **Columns**, search `v_ang` and tick it. Generators show p, and Lines p0 and p1. line_1 is at its 126 MW limit.",
	);
	await run.getByRole("link", { name: "View results" }).click();
	await expect(main.getByRole("switch", { name: "Results" })).toBeChecked();
	await expect(cellOf("Buses", "zone_1", "marginal_price")).toContainText(/\d/);
	await w.finding(
		"#2742",
		"With Results on, the bus voltage results v_ang and v_mag_pu stay hidden, filed under Electrical rather than Results",
		async () => (await main.locator('.ag-header-cell[col-id="v_ang"]').count()) === 0,
	);
	await showColumns("v_ang");
	for (const [bus, price] of [
		["zone_1", 7.5],
		["zone_2", 11.25],
		["zone_3", 10],
	] as const) {
		w.result(`${bus} marginal_price`, await read("Buses", bus, "marginal_price"), price, 1e-4);
	}
	// Upstream prints the angles in degrees; the UI shows PyPSA's radians.
	const RADIANS = Math.PI / 180;
	for (const [bus, degrees] of [
		["zone_1", 0.8996857918],
		["zone_2", -0.2935816777],
		["zone_3", -0.606104114],
	] as const) {
		w.result(
			`${bus} v_ang after optimising (radians)`,
			await read("Buses", bus, "v_ang"),
			degrees * RADIANS,
			1e-5,
		);
	}
	await w.finding(
		"#2743",
		"v_ang is shown in radians only; upstream shows degrees",
		async () => Math.abs(Number(await read("Buses", "zone_1", "v_ang")) - 0.0157) < 1e-3,
	);
	await w.shot("11-bus-prices", cellOf("Buses", "zone_1", "marginal_price"));
	await openType(/^Generators/);
	await expect(cellOf("Generators", "gen_A", "p")).toContainText(/\d/);
	await w.finding(
		"#2741",
		"Dispatch and flow (p, p0, p1) are off screen to the right with Results on, and there is no Outputs only view",
		async () => !(await inView(cellOf("Generators", "gen_A", "p"))),
	);
	for (const [gen, p] of [
		["gen_A", 50],
		["gen_B", 285],
		["gen_C", 0],
		["gen_D", 75],
	] as const) {
		w.result(`${gen} p after optimising`, await read("Generators", gen, "p"), p, 1e-4);
	}
	await w.shot("12-generator-dispatch", cellOf("Generators", "gen_A", "p"));
	await openType(/^Lines/);
	await expect(cellOf("Lines", "line_1", "p0")).toContainText(/\d/);
	for (const [line, p0] of [
		["line_1", 126],
		["line_2", 159],
		["line_3", 66],
	] as const) {
		w.result(`${line} p0 after optimising`, await read("Lines", line, "p0"), p0, 1e-4);
		w.result(`${line} p1 after optimising`, await read("Lines", line, "p1"), -p0, 1e-4);
	}
	await w.shot("13-line-flows", cellOf("Lines", "line_1", "p0"));

	// The Solve page has its own Solve button in its form; the header's comes first.
	async function openSolve() {
		await main.getByRole("button", { name: "Solve", exact: true }).first().click();
		const dialog = page.getByRole("dialog", { name: `Solve ${NETWORK}?` });
		await expect(dialog.getByRole("combobox", { name: "Method" })).toBeVisible();
		return dialog;
	}
	async function chooseMethod(dialog: Locator, label: string, shot?: string) {
		await dialog.getByRole("combobox", { name: "Method" }).click();
		const option = page.getByRole("option", { name: label, exact: true });
		if (shot !== undefined) await w.shot(shot, option);
		await option.click();
		await expect(dialog.getByRole("combobox", { name: "Method" })).toContainText(label);
	}
	// The Solve page's Run card shows the newest run; its id changes when the new one lands.
	async function solve(dialog: Locator) {
		const before = (await run.count()) > 0 ? await run.innerText() : "";
		await dialog.getByRole("button", { name: "Solve", exact: true }).click();
		await expect(dialog).toBeHidden();
		await expect(async () => {
			const text = await run.innerText();
			expect(text).not.toBe(before);
			expect(text).toMatch(/^Run\s+Succeeded|\bSucceeded\b/);
		}).toPass({ timeout: 180_000 });
		await expect(run.getByText(/^Succeeded/).first()).toBeVisible();
	}

	// 9. Fix the optimal dispatch
	w.step(
		"Fix the optimal dispatch",
		"Click **Solve** again. Choose **Method → Fix optimal dispatch** and click **Solve**. The run writes v4, whose generator set-points are the dispatch just found.",
		{ clip: true },
	);
	let dialog = await openSolve();
	await chooseMethod(dialog, "Fix optimal dispatch", "14-method-menu");
	await w.shot("15-fix-dispatch", dialog.getByRole("button", { name: "Solve", exact: true }));
	await solve(dialog);
	await w.shot("16-fix-succeeded", run.getByText(/^Succeeded/).first());
	await w.finding(
		"#2744",
		"After a Fix optimal dispatch run succeeds, the Solve page's Solver card still holds that method and shows an error",
		async () =>
			/This version holds no results/.test(
				await main.getByRole("region", { name: "Solver" }).innerText(),
			),
	);

	// 10. Run the power flow
	w.step(
		"Run the AC power flow",
		"Click **Solve** again. The dialog names v4, the version the fix wrote. Choose **Method → Power flow** and click **Solve**.",
		{ clip: true },
	);
	dialog = await openSolve();
	await chooseMethod(dialog, "Power flow");
	await w.finding(
		"#1777",
		"After a Fix optimal dispatch run, the Solve dialog still names the version before it",
		async () => !/This solves v4\b/.test(await dialog.innerText()),
	);
	await w.shot("17-power-flow", dialog.getByRole("button", { name: "Solve", exact: true }));
	await solve(dialog);
	await w.shot("18-pf-succeeded", run.getByRole("region", { name: "Outcome" }));
	await w.finding(
		"#2745",
		"A power flow run's Solve time reads \"None for this method\" though the run took seconds",
		async () =>
			/Solve time\s*None for this method/.test(
				await run.getByRole("region", { name: "Outcome" }).innerText(),
			),
	);
	await w.finding(
		"#1793",
		"A power flow run's solver output shows only \"Running pf()\": no iterations, error or convergence",
		async () => !/converged/.test(await run.getByRole("log", { name: "Solver log" }).innerText()),
	);

	// 11. Read the power flow results
	w.step(
		"Read the losses, reactive power and voltages",
		"Click **View results**. Generators: gen_A, the slack, now makes 53.861 MW, covering the losses; **Columns** adds q. Lines: p0 + p1 is no longer 0, and **Columns** adds q0 and q1. Buses: **Columns** adds v_mag_pu beside v_ang.",
	);
	await run.getByRole("link", { name: "View results" }).click();
	await expect(banner.getByRole("button", { name: /^V5/ })).toBeVisible();
	await openType(/^Generators/);
	await expect(cellOf("Generators", "gen_A", "p")).toContainText(/\d/);
	await showColumns("q");
	w.result("gen_A p after power flow", await read("Generators", "gen_A", "p"), 53.8607046647, 1e-4);
	w.result("gen_A q after power flow", await read("Generators", "gen_A", "q"), 7.3793262813, 1e-4);
	w.result("gen_B p after power flow", await read("Generators", "gen_B", "p"), 285, 1e-4);
	w.result("gen_D p after power flow", await read("Generators", "gen_D", "p"), 75, 1e-4);
	await w.shot("19-pf-generators", cellOf("Generators", "gen_A", "p"));
	await openType(/^Lines/);
	await expect(cellOf("Lines", "line_1", "p0")).toContainText(/\d/);
	await showColumns("q0", "q1");
	let losses = 0;
	for (const [line, p0, p1, q0, q1] of [
		["line_1", 124.8431893433, -123.5548336655, -1.8115672744, 4.38827863],
		["line_2", 164.0175153214, -161.7872493828, 9.1908935557, -4.7303616786],
		["line_3", 63.5548336653, -63.2127506157, -4.3882786293, 4.7303616789],
	] as const) {
		const shownP0 = await read("Lines", line, "p0");
		const shownP1 = await read("Lines", line, "p1");
		w.result(`${line} p0 after power flow`, shownP0, p0, 1e-4);
		w.result(`${line} p1 after power flow`, shownP1, p1, 1e-4);
		w.result(`${line} q0 after power flow`, await read("Lines", line, "q0"), q0, 1e-4);
		w.result(`${line} q1 after power flow`, await read("Lines", line, "q1"), q1, 1e-4);
		losses += Number(shownP0.replaceAll(",", "")) + Number(shownP1.replaceAll(",", ""));
	}
	w.result("Losses, sum of p0 + p1 (MW)", losses.toFixed(6), 3.860704666, 1e-4);
	await w.shot("20-pf-lines", cellOf("Lines", "line_1", "p0"));
	await openType(/^Buses/);
	await expect(cellOf("Buses", "zone_1", "v_nom")).toContainText(/\d/);
	await showColumns("v_mag_pu", "v_ang");
	for (const [bus, mag, degrees] of [
		["zone_1", 1.0, 0.0],
		["zone_2", 0.9901999827, -1.2027647377],
		["zone_3", 0.9852781092, -1.5325288205],
	] as const) {
		w.result(`${bus} v_mag_pu after power flow`, await read("Buses", bus, "v_mag_pu"), mag, 1e-5);
		w.result(
			`${bus} v_ang after power flow (radians)`,
			await read("Buses", bus, "v_ang"),
			degrees * RADIANS,
			1e-5,
		);
	}
	await w.shot("21-pf-buses", cellOf("Buses", "zone_2", "v_mag_pu"));
}
