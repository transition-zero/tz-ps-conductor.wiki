import type { Locator } from "@playwright/test";
import type { Walk } from "./runner.ts";

const PROJECT = "Quick start";
const NETWORK = "Three-bus ring";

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

	// A field the panel does not list is found with its search box, which then shows
	// that field alone.
	async function findField(form: Locator, field: string) {
		await form.getByRole("searchbox", { name: "Add a field" }).fill(field);
		const box = form.getByRole("textbox", { name: field, exact: true });
		await expect(box).toBeVisible();
		return box;
	}

	async function addToDraft(form: Locator, button: RegExp) {
		await form.getByRole("button", { name: button }).click();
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

	// A first visit opens a welcome dialog over Home.
	await page.getByRole("dialog", { name: "Welcome to Conductor" }).getByRole("button", { name: "Go to Home" }).click();

	// 1. Create the project and the network
	w.step(
		"Create the project and the network",
		"On **Home**, click **New project**, name it `Quick start` and click **Create project**. Then click **New network**: Name `Three-bus ring`, and under **Time axis → Define** start at 1 Jan 2026 00:00 for 1 hour. Click **Create network**.",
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
		"Open **Components → Buses**, then **▾ → Add in a panel…**. Name: `My bus 0`. Click **Add another name** twice; it fills in `My bus 1` and `My bus 2`. v_nom: `20`, which applies to all three. Click **Add 3 buses to draft**.",
	);
	await main.getByRole("navigation", { name: "Network" }).getByRole("link", { name: "Components" }).click();
	await openType(/^Buses/);
	let form = await openPanel("buses", "02-add-menu");
	await names(form, "My bus 0", ["My bus 1", "My bus 2"]);
	await form.getByRole("textbox", { name: "v_nom" }).fill("20");
	await w.shot("03-add-three-buses", form.getByRole("button", { name: /^Add 3 buses/ }));
	await addToDraft(form, /^Add 3 buses to draft$/);

	// 3. Add the lines
	w.step(
		"Add the three lines in a ring",
		"Open **Lines**, then **▾ → Add in a panel…**. Name `My line 0`, and **Add another name** twice. x: `0.1` and r: `0.01` Ohm for all three. Click **Separate values** beside bus0 and bus1, and join each bus to the next, with the last line back to `My bus 0`. Click **Add 3 lines to draft**.",
	);
	await openType(/^Lines/);
	form = await openPanel("lines");
	await names(form, "My line 0", ["My line 1", "My line 2"]);
	await form.getByRole("textbox", { name: "x", exact: true }).fill("0.1");
	await form.getByRole("textbox", { name: "r", exact: true }).fill("0.01");
	for (const field of ["From bus", "To bus"]) {
		await form.getByRole("button", { name: `Separate values for ${field}` }).click();
	}
	for (const [line, bus0, bus1] of [
		["My line 0", "My bus 0", "My bus 1"],
		["My line 1", "My bus 1", "My bus 2"],
		["My line 2", "My bus 2", "My bus 0"],
	] as const) {
		await pick(form.getByRole("combobox", { name: `From bus for ${line}` }), bus0);
		await pick(form.getByRole("combobox", { name: `To bus for ${line}` }), bus1);
	}
	await w.shot("04-add-lines", form.getByRole("button", { name: /^Add 3 lines/ }));
	await addToDraft(form, /^Add 3 lines to draft$/);

	// 4. Add the generator
	w.step(
		"Add the generator at bus 0",
		"Open **Generators**, then **▾ → Add in a panel…**. Name `My gen`, bus `My bus 0`. The panel does not list p_set or control: type each name in **Add a field**, then give p_set `100` and control `PQ`. Click **Add to draft**.",
	);
	await openType(/^Generators/);
	form = await openPanel("generators");
	await form.getByRole("textbox", { name: "Name", exact: true }).fill("My gen");
	await pick(form.getByRole("combobox", { name: "bus", exact: true }), "My bus 0");
	await (await findField(form, "p_set")).fill("100");
	await w.shot("05-generator-p-set", form.getByRole("searchbox", { name: "Add a field" }));
	const control = await findField(form, "control");
	await control.fill("PQ");
	await w.finding(
		"#3471",
		"A generator's control is a free text box, not a choice of PQ, PV and Slack",
		async () => (await form.getByRole("combobox", { name: "control", exact: true }).count()) === 0,
	);
	await w.shot("06-generator-control", control);
	await form.getByRole("searchbox", { name: "Add a field" }).fill("");
	await w.shot("07-add-generator", form.getByRole("button", { name: /^Add (1 generator )?to draft$/ }));
	await addToDraft(form, /^Add (1 generator )?to draft$/);

	// 5. Add the load
	w.step(
		"Add the load at bus 1",
		"Open **Loads**, then **▾ → Add in a panel…**. Name `My load`, bus `My bus 1`, p_set `100`. Type `q_set` in **Add a field** and give it `100`. Click **Add to draft**.",
	);
	await openType(/^Loads/);
	form = await openPanel("loads");
	await form.getByRole("textbox", { name: "Name", exact: true }).fill("My load");
	await pick(form.getByRole("combobox", { name: "bus", exact: true }), "My bus 1");
	await form.getByRole("textbox", { name: "p_set", exact: true }).fill("100");
	await (await findField(form, "q_set")).fill("100");
	await form.getByRole("searchbox", { name: "Add a field" }).fill("");
	await w.shot("08-add-load", form.getByRole("button", { name: /^Add (1 load )?to draft$/ }));
	await addToDraft(form, /^Add (1 load )?to draft$/);

	// 6. Save
	w.step(
		"Save the version",
		"The version chip reads **V1 · Draft · 8 changes**. Click **Save version**, give it the title `Quick start: three-bus ring`, and click **Save v2**.",
	);
	const chip = banner.getByRole("button", { name: /Draft · 8 changes/ });
	await expect(chip).toBeVisible();
	const saveButton = main.getByRole("button", { name: "Save version", exact: true });
	await w.shot("09-draft", saveButton);
	await saveButton.click();
	const saveDialog = page.getByRole("dialog", { name: "Save a new version" });
	await expect(saveDialog).toBeVisible();
	await saveDialog.getByRole("textbox", { name: "Title" }).fill("Quick start: three-bus ring");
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

	// 7. Run the power flow
	w.step(
		"Run the power flow",
		"Click **Solve** in the header. Choose **Method → Power flow** and click **Solve**. The Solve page follows the run until it succeeds, and the run writes v3.",
		{ clip: true },
	);
	await main.getByRole("button", { name: "Solve", exact: true }).first().click();
	const dialog = page.getByRole("dialog", { name: `Solve ${NETWORK}?` });
	await dialog.getByRole("combobox", { name: "Method" }).click();
	const option = page.getByRole("option", { name: "Power flow", exact: true });
	await w.shot("10-method-menu", option);
	await option.click();
	await expect(dialog.getByRole("combobox", { name: "Method" })).toContainText("Power flow");
	await w.shot("11-power-flow", dialog.getByRole("button", { name: "Solve", exact: true }));
	await dialog.getByRole("button", { name: "Solve", exact: true }).click();
	await expect(dialog).toBeHidden();
	const run = main.getByRole("region", { name: "Run" });
	await expect(run.getByText(/^Succeeded/).first()).toBeVisible({ timeout: 180_000 });
	const outcome = run.getByRole("region", { name: "Outcome" });
	await w.shot("12-pf-succeeded", outcome);
	await w.finding(
		"#2745",
		"A power flow run's Solve time reads \"None for this method\" though the run took seconds",
		async () => /Solve time\s*None for this method/.test(await outcome.innerText()),
	);
	await w.finding(
		"#1793",
		"A power flow run's solver output shows only \"Running pf()\": no iterations, error or convergence",
		async () => !/converged/.test(await run.getByRole("log", { name: "Solver log" }).innerText()),
	);

	// 8. Read the results
	w.step(
		"Read the generator, the flows and the voltages",
		"The header now shows **V3**, the version the run wrote. Open **Components**. Generators: My gen makes 100.346 MW, the load and the lines' losses; **Columns** adds q. Lines: **Columns** adds q0 and q1 beside p0 and p1. Buses: **Columns** adds v_mag_pu and v_ang.",
	);
	await expect(banner.getByRole("button", { name: /^V3/ })).toBeVisible();
	await main.getByRole("navigation", { name: "Network" }).getByRole("link", { name: "Components" }).click();
	await openType(/^Generators/);
	await expect(cellOf("Generators", "My gen", "p")).toContainText(/\d/);
	await showColumns("q");
	w.result("My gen q (MVar)", await read("Generators", "My gen", "q"), 103.46230232, 1e-5);
	w.result("My gen p (MW)", await read("Generators", "My gen", "p"), 100.346230232, 1e-5);
	await w.shot("13-pf-generator", cellOf("Generators", "My gen", "p"));
	await openType(/^Lines/);
	await expect(cellOf("Lines", "My line 0", "p0")).toContainText(/\d/);
	await showColumns("q0", "q1");
	for (const [line, p0, p1, q0, q1] of [
		["My line 0", 66.897486821, -66.666666666, 68.974868213, -66.666666666],
		["My line 1", -33.333333333, 33.391038372, -33.333333333, 33.91038372],
		["My line 2", -33.391038372, 33.448743411, -33.91038372, 34.487434107],
	] as const) {
		w.result(`${line} p0 (MW)`, await read("Lines", line, "p0"), p0, 1e-5);
		w.result(`${line} p1 (MW)`, await read("Lines", line, "p1"), p1, 1e-5);
		w.result(`${line} q0 (MVar)`, await read("Lines", line, "q0"), q0, 1e-5);
		w.result(`${line} q1 (MVar)`, await read("Lines", line, "q1"), q1, 1e-5);
	}
	await w.shot("14-pf-lines", cellOf("Lines", "My line 0", "p0"));
	await openType(/^Buses/);
	await expect(cellOf("Buses", "My bus 0", "v_nom")).toContainText(/\d/);
	await showColumns("v_mag_pu", "v_ang");
	for (const [bus, mag, ang] of [
		["My bus 0", 1.0, 0.0],
		["My bus 1", 0.981198508, -0.015288022],
		["My bus 2", 0.990570316, -0.007571468],
	] as const) {
		w.result(`${bus} v_mag_pu`, await read("Buses", bus, "v_mag_pu"), mag, 1e-5);
		w.result(`${bus} v_ang (radians)`, await read("Buses", bus, "v_ang"), ang, 1e-5);
	}
	await w.shot("15-pf-buses", cellOf("Buses", "My bus 1", "v_mag_pu"));
}
