"""Record one heat-wave shift for the floor page: four factories with the same seed and the same luck,
run by four controllers: adaptive TabPFN, frozen TabPFN, fixed speed and the hand-tuned rule.
Writes docs/heat.json. Run single-threaded so it repeats the benchmark exactly:
OMP_NUM_THREADS=1 python -m scripts.export_heat_trace --seed 103"""
import argparse, json, numpy as np, pandas as pd
from toyworks.config import LINES, MACHINES, SPEEDS, MICRO_STOP_MIN
from toyworks.data import log_run, sample_context
from toyworks.models import Pooled
from toyworks.controller import ModelPredictive, Fixed, Threshold
from toyworks.sim import Factory, TRIP_C, RESET_C, HEAT_PEAK, CAUSE_NAMES

ap = argparse.ArgumentParser()
ap.add_argument("--backend", default="tabpfn"); ap.add_argument("--checkpoint", default="checkpoints/tabpfn-v3.5-fast-20260909.safetensors")
ap.add_argument("--seed", type=int, default=103); ap.add_argument("--heat", type=int, default=360)
ap.add_argument("--log", default=None); ap.add_argument("--out", default="docs/heat.json")
a = ap.parse_args()

df = pd.read_parquet(a.log) if a.log else log_run(1, 20, motor_model=True)[1]
ctx = sample_context(df[(~df.test_line) & (df.day < 16)], 3000)
mk = lambda: Pooled(a.backend, checkpoint=a.checkpoint)
adaptive = ModelPredictive(mk(), "adaptive", rolling=True, explore=0.0, surprise_explore=False, roll_every=40, roll_max=3000)
adaptive.set_context(ctx)
frozen = ModelPredictive(mk(), "frozen"); frozen.set_context(ctx)
C = {"adaptive": adaptive, "frozen": frozen, "fixed": Fixed(), "rule": Threshold()}
F = {k: Factory(a.seed, 1, heat_at=a.heat) for k in C}
pred = {k: {"lost": [], "risk": [], "lost60": [], "stops": []} for k in ("adaptive", "frozen")}
stops = {k: [] for k in C}
for t in range(F["adaptive"].T):
    for k, c in C.items():
        s, st = c.act(F[k])
        if st: stops[k].append([t, [int(m) for m in st]])
        F[k].step(s, st)
    if t % adaptive.every == 0:
        for k in pred:
            lp = C[k].last_pred
            pred[k]["lost"].append(np.round(lp["lost"], 2).tolist())
            pred[k]["risk"].append(np.round(lp["risk"], 3).tolist())
            pred[k]["lost60"].append(np.round(lp["lost60"], 2).tolist())

r = lambda x, d=2: np.round(x, d).tolist()
def pack(f, k):
    return {"speed": r(f.l_speed, 3), "run": f.l_run.astype(int).tolist(), "good": r(f.l_good, 3), "toys": r(f.l_toys, 3),
            "state": f.h_state.tolist(), "cause": f.h_cause.tolist(), "fault": f.h_fault.astype(int).tolist(),
            "temp": r(f.h_temp, 1), "vib": r(f.h_vib), "mis": f.h_mis.astype(int).tolist(), "stops": stops[k],
            "good_after": round(float(f.l_good[a.heat:].sum()), 1)}
out = {
    "meta": {"lines": [{"name": l["name"], "rate": l["rate"], "toys": [n for n, _ in l["toys"]], "test_line": l["test_line"]} for l in LINES],
             "machines": [{"line": li, "name": n, "kind": k} for li, _, n, k in MACHINES],
             "heat_at": a.heat, "backend": a.backend, "seed": a.seed, "minutes": F["adaptive"].T,
             "trip_c": TRIP_C, "reset_c": RESET_C, "heat_peak": HEAT_PEAK, "speeds": SPEEDS, "causes": CAUSE_NAMES,
             "decide_every": adaptive.every, "service_min": MICRO_STOP_MIN, "sku": F["adaptive"].sku.tolist()},
    "ambient": r(F["adaptive"].ambient, 1),
    "run": {k: pack(F[k], k) for k in C},
    "pred": pred,      # per decision (every 2 min): per machine, per option [5 speeds + service stop]
}
json.dump(out, open(a.out, "w"), separators=(",", ":"))
print({k: out["run"][k]["good_after"] for k in C}, "calls", adaptive.calls)
