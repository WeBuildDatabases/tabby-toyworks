"""How fast does each plant model recover after the Cold Snap, given N live rows?

Offline check, separate from the closed-loop benchmark. Start from the benchmark's 3,000-row
context (normal weather). Log a new cold-snap day with the random logging policy. Let the
first N post-snap rows replace N random base rows, as the rolling controller does, and score
forecasts on later post-snap rows (13:00 onward). TabPFN only appends rows to its context;
LightGBM is refit on the same table each time.

Usage: python -m scripts.adaptation_curve [--seeds 7 8] [--out results/adaptation_curve.json]
"""
import argparse, json, time, numpy as np
from toyworks.data import log_run, sample_context
from toyworks.models import Pooled

ap = argparse.ArgumentParser()
ap.add_argument("--checkpoint", default="checkpoints/tabpfn-v3.5-fast-20260909.safetensors")
ap.add_argument("--seeds", type=int, nargs="+", default=[7, 8])
ap.add_argument("--ns", type=int, nargs="+", default=[0, 50, 100, 200, 400, 800])
ap.add_argument("--cold", type=int, default=240)
ap.add_argument("--out", default="results/adaptation_curve.json")
a = ap.parse_args()

base = log_run(1, 20)[1]
ctx0 = sample_context(base[(~base.test_line) & (base.day < 16)], 3000)   # the benchmark context
res = {"ns": a.ns, "seeds": a.seeds, "cold_at": a.cold, "runs": []}
for seed in a.seeds:
    shift = log_run(seed, 1, cold_snap_at=a.cold)[1]
    live = shift[(shift.t >= a.cold + 15) & (shift.t < 420)].sort_values(["t", "machine"])   # 10:15-13:00
    test = shift[shift.t >= 420]                                                          # 13:00 onward
    rng = np.random.default_rng(seed)
    for n in a.ns:
        if n > len(live): continue
        drop = rng.choice(len(ctx0), n, replace=False)
        ctx = ctx0.drop(ctx0.index[drop]).reset_index(drop=True)
        import pandas as pd
        ctx = pd.concat([ctx, live.iloc[:n][ctx0.columns]], ignore_index=True)
        for backend in ("tabpfn", "lgbm"):
            t0 = time.time()
            m = Pooled(backend, checkpoint=a.checkpoint).fit(ctx)
            P = m.predict(test[m.cols].values)
            err = dict(lost_mae=float(np.mean(np.abs(P[:, 0] - test.lost.values))),
                       lost60_mae=float(np.mean(np.abs(P[:, 2] - test.lost60.values))),
                       fault_brier=float(np.mean((P[:, 1] - test.fault.values) ** 2)))
            res["runs"].append(dict(seed=seed, n=n, backend=backend, n_live_available=len(live), n_test=len(test),
                                    secs=round(time.time() - t0, 1), **err))
            print(seed, n, backend, {k: round(v, 4) for k, v in err.items()}, flush=True)
json.dump(res, open(a.out, "w"), indent=1)
