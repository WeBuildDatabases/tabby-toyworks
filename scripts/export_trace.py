"""Record one sim-day for the floor page: the live factory (rolling context) and its ghost twin
(same seed, frozen context), with a Cold Snap. Writes docs/trace.json.
Usage: python -m scripts.export_trace [--backend lgbm|tabpfn] [--checkpoint PATH]"""
import argparse, json, numpy as np, pandas as pd
from toyworks.config import LINES, MACHINES
from toyworks.data import log_run, sample_context
from toyworks.models import Pooled
from toyworks.controller import ModelPredictive
from toyworks.sim import Factory, N_MACHINES
from toyworks.oee import oee_table

ap = argparse.ArgumentParser()
ap.add_argument("--backend", default="tabpfn"); ap.add_argument("--checkpoint", default="checkpoints/tabpfn-v3.5-fast-20260909.safetensors")
ap.add_argument("--seed", type=int, default=100); ap.add_argument("--cold", type=int, default=240)
ap.add_argument("--log", default=None); ap.add_argument("--out", default="docs/trace.json")
a = ap.parse_args()

df = pd.read_parquet(a.log) if a.log else log_run(1, 20)[1]
ctx = sample_context(df[(~df.test_line) & (df.day < 16)], 3000)
mk = lambda: Pooled(a.backend, checkpoint=a.checkpoint)
live = ModelPredictive(mk(), "live", rolling=True, explore=0.0, surprise_explore=False, roll_every=40, roll_max=3000); live.set_context(ctx)
ghost = ModelPredictive(mk(), "ghost"); ghost.set_context(ctx)
F = {k: Factory(a.seed, 1, cold_snap_at=a.cold) for k in ("live", "ghost")}
C = {"live": live, "ghost": ghost}
risk = {k: np.zeros(N_MACHINES) for k in F}
rec = {"risk": [], "ghost_good": [], "ghost_mis": [], "explore": [], "pred_live": [], "pred_ghost": [], "live_rows": []}
for t in range(F["live"].T):
    for k in F:
        s, st = C[k].act(F[k]); F[k].step(s, st)
        if C[k].last_pred is not None:
            lp = C[k].last_pred
            risk[k] = np.array([lp["risk"][m, min(range(5), key=lambda j: abs([0.8, .875, .95, 1.025, 1.1][j] - lp["speeds"][MACHINES[m][0]]))] for m in range(N_MACHINES)])
    rec["risk"].append(np.round(risk["live"], 3).tolist())
    rec["explore"].append(int(t < live.exploring_until))
    # what TabPFN predicted this decision: 10-min lost output per machine for each speed + a service stop
    if t % live.every == 0:
        for k in F: rec["pred_" + k].append(np.round(C[k].last_pred["lost"], 2).tolist())
    rec["live_rows"].append(int(min(live.roll_max, sum(len(b) for b in live.buffer))) if live.buffer else 0)
f, g = F["live"], F["ghost"]
r = lambda x, d=2: np.round(x, d).tolist()
out = {
    "meta": {"lines": [{"name": l["name"], "rate": l["rate"], "toys": [n for n, _ in l["toys"]], "test_line": l["test_line"]} for l in LINES],
             "machines": [{"line": li, "name": n, "kind": k} for li, _, n, k in MACHINES],
             "cold_at": a.cold, "backend": a.backend, "seed": a.seed, "minutes": f.T},
    "speed": r(f.l_speed, 3), "run": f.l_run.astype(int).tolist(), "co": f.l_co.astype(int).tolist(),
    "good": r(f.l_good, 1), "toys": r(f.l_toys, 1), "sku": f.sku.tolist(), "ambient": r(f.ambient, 1),
    "state": f.h_state.tolist(), "cause": f.h_cause.tolist(), "mis": f.h_mis.astype(int).tolist(), "look": f.h_look.tolist(),
    "vib": r(f.h_vib), "temp": r(f.h_temp, 1), "risk": rec["risk"], "explore": rec["explore"],
    "pred_live": rec["pred_live"], "pred_ghost": rec["pred_ghost"], "live_rows": rec["live_rows"], "decide_every": live.every,
    "ghost_good": r(g.l_good, 1), "ghost_mis": r(g.h_mis.sum(1), 0), "ghost_speed": r(g.l_speed, 3),
    "oee_live": oee_table(f).round(3).to_dict("records"), "oee_ghost": oee_table(g).round(3).to_dict("records"),
}
json.dump(out, open(a.out, "w"), separators=(",", ":"))
print("live good after snap", f.l_good[a.cold:].sum().round(), "ghost", g.l_good[a.cold:].sum().round(), "calls", live.calls)
