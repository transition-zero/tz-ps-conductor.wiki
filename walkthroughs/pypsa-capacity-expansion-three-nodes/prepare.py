import csv, math, sys
from pathlib import Path
up = Path(sys.argv[1]); out = Path(sys.argv[2])
def annuity(r, n): return r / (1 - 1 / (1 + r) ** n)
R = ["VIC", "SA", "NSW"]
XY = {"VIC": (145.01, -37.81), "SA": (138.63, -34.93), "NSW": (151.2, -33.87)}
rows = list(csv.reader(open(up / "australia-example-p_set.csv")))
w = csv.writer(open(out / "australia-p_set-3h.csv", "w", newline=""))
w.writerow(["snapshot"] + [f"{r} load" for r in rows[0][1:]])
for row in rows[1:][::3]: w.writerow(row)
peak = {r: max(float(row[i + 1]) for row in rows[1:]) for i, r in enumerate(rows[0][1:])}
rows = list(csv.reader(open(up / "australia-example-p_max_pu.csv")))
w = csv.writer(open(out / "australia-p_max_pu-3h.csv", "w", newline=""))
w.writerow(["snapshot"] + [f"{a} {'wind' if b == 'onwind' else b}" for a, b in zip(rows[0][1:], rows[1][1:])])
for row in rows[2:][::3]: w.writerow(row)
def write(name, header, data):
    w = csv.writer(open(out / name, "w", newline="")); w.writerow(header); w.writerows(data)
CARRIERS = {"solar": "gold", "wind": "steelblue", "load shedding": "indianred", "battery charger": "lightgreen",
  "battery discharger": "lightgreen", "battery storage": "grey", "battery": "grey", "electrolysis": "violet",
  "turbine": "violet", "hydrogen storage": "orchid", "hydrogen": "orchid", "AC": "black", "HVDC": "lightseagreen", "load": "slategrey"}
write("cem3-carriers.csv", ["name", "color"], CARRIERS.items())
write("cem3-buses-1.csv", ["name", "x", "y"], [[r, *XY[r]] for r in R])
write("cem3-loads.csv", ["name", "bus", "carrier"], [[f"{r} load", r, "load"] for r in R])
g = []
for r in R: g.append([f"{r} wind", r, "wind", "", "true", repr(annuity(0.05, 30) * 2_000_000), 0.5])
for r in R: g.append([f"{r} solar", r, "solar", "", "true", repr(annuity(0.05, 30) * 700_000), ""])
for r in R: g.append([f"{r} load shedding", r, "load shedding", repr(peak[r]), "", "", 3000])
write("cem3-generators.csv", ["name", "bus", "carrier", "p_nom", "p_nom_extendable", "capital_cost", "marginal_cost"], g)
b = []
for r in R: b += [[f"{r} hydrogen", "hydrogen", *XY[r]], [f"{r} battery", "battery", *XY[r]]]
write("cem3-buses-2.csv", ["name", "carrier", "x", "y"], b)
l = []
for r in R:
    l += [[f"{r} electrolysis", r, f"{r} hydrogen", "electrolysis", "true", 0.7, repr(annuity(0.05, 25) * 2_500_000)],
          [f"{r} turbine", f"{r} hydrogen", r, "turbine", "true", 0.4, repr(annuity(0.05, 25) * 2_000_000)],
          [f"{r} battery charger", r, f"{r} battery", "battery charger", "true", 0.95, repr(annuity(0.05, 10) * 300_000)],
          [f"{r} battery discharger", f"{r} battery", r, "battery discharger", "true", 0.95, ""]]
write("cem3-links-2.csv", ["name", "bus0", "bus1", "carrier", "p_nom_extendable", "efficiency", "capital_cost"], l)
s = []
for r in R:
    s += [[f"{r} hydrogen storage", f"{r} hydrogen", "hydrogen storage", "true", "true", repr(annuity(0.05, 30) * 80)],
          [f"{r} battery storage", f"{r} battery", "battery storage", "true", "true", repr(annuity(0.05, 25) * 250_000)]]
write("cem3-stores.csv", ["name", "bus", "carrier", "e_nom_extendable", "e_cyclic", "capital_cost"], s)
write("cem3-links-3.csv", ["name", "bus0", "bus1", "carrier", "p_nom_extendable", "p_min_pu", "capital_cost"],
      [[f"{a}-{b}", a, b, "HVDC", "true", -1, repr(annuity(0.05, 40) * 1000 * km)] for a, b, km in [("VIC", "NSW", 700), ("VIC", "SA", 650), ("NSW", "SA", 1150)]])
