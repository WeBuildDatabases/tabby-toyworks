"""Merge per-seed heat-wave run files (from eval_closed_loop --out) into results/runs/heat_*.json."""
import json, glob, sys, pathlib
src = sys.argv[1] if len(sys.argv) > 1 else "/tmp/heat"
out = pathlib.Path("results/runs")
groups = {}
for f in sorted(glob.glob(f"{src}/*_*_*.json")):
    name = pathlib.Path(f).stem
    backend, rest = name.split("_", 1)
    ctrl, seed = rest.rsplit("_", 1)
    d = json.load(open(f))[ctrl]
    g = groups.setdefault((backend, ctrl), {"per_seed": [], "per_line": [], "seeds": [], "over_temp_stops": [], "fault_stops": [], "secs": []})
    for k in ("per_seed", "per_line", "seeds", "over_temp_stops", "fault_stops"): g[k] += d[k]
    g["secs"].append(d["secs"])
for (backend, ctrl), g in groups.items():
    order = sorted(range(len(g["seeds"])), key=lambda i: g["seeds"][i])
    for k in ("per_seed", "per_line", "seeds", "over_temp_stops", "fault_stops"): g[k] = [g[k][i] for i in order]
    g["mean"] = sum(g["per_seed"]) / len(g["per_seed"])
    json.dump({ctrl: g}, open(out / f"heat_{backend}_{ctrl}.json", "w"), indent=1)
    print(backend, ctrl, round(g["mean"]), [round(x) for x in g["per_seed"]], g["seeds"])
r = json.load(open(f"{src}/rules.json"))
r["fixed_service"] = json.load(open(f"{src}/rulesservice.json"))["fixed_service"]   # added baseline, see results/heat_design.md
json.dump(r, open(out / "heat_rules.json", "w"), indent=1)
print("rules", {k: round(v["mean"]) for k, v in r.items()})
