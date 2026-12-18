# Closed-loop results

Good toys made, 1 sim-day per seed, same seeds for every controller (same random luck).
TabPFN 3.5 Fast, local CPU, context 3,000 machine-rows x 3 outputs, decision every 2 sim-minutes.

## Normal weather (whole day)

Five seeds, single-threaded. Seeds 100 and 101 reproduce the earlier two-seed table exactly.

| Controller | Seed 100 | Seed 101 | Seed 102 | Seed 103 | Seed 104 | Mean |
|---|---|---|---|---|---|---|
| Fixed nameplate speed | 74,525 | 74,047 | 72,994 | 74,872 | 74,132 | 74,114 |
| Hand-tuned threshold rule | 76,525 | 76,095 | 75,090 | 75,803 | 76,893 | 76,081 |
| TabPFN controller | 75,326 | 74,346 | 72,878 | 75,419 | 75,961 | 74,786 |

### Held-out line: Aurora Sleds (normal weather, 5 seeds)

Aurora Sleds never appears in the starting context, so in these frozen runs TabPFN controls it zero-shot from the other four lines' rows. Mean good toys per line:

| Line | Fixed speed | Threshold rule | TabPFN | TabPFN vs fixed |
|---|---|---|---|---|
| Four trained lines | 67,474 | 69,026 | 67,954 | +0.7% |
| Aurora Sleds (held out) | 6,640 | 7,055 | 6,832 | +2.9% (better on 4 of 5 seeds) |

TabPFN does at least as well on the line it never saw as on the lines it was given; the rule still leads on both.

## Cold Snap at 10:00 (good toys from the snap to end of day)

Five seeds, each TabPFN run single-threaded (`OMP_NUM_THREADS=1`) so it repeats exactly; see [replay_vs_benchmark.md](replay_vs_benchmark.md). Rolling context: `--roll_every 40 --roll_max 3000`, no exploration.

| Controller | Seed 100 | Seed 101 | Seed 102 | Seed 103 | Seed 104 | Mean |
|---|---|---|---|---|---|---|
| Fixed nameplate speed | 42,302 | 43,910 | 42,523 | 43,460 | 42,201 | 42,879 |
| Hand-tuned threshold rule | 43,558 | 44,454 | 44,111 | 44,436 | 43,772 | 44,066 |
| TabPFN, frozen context (ghost twin) | 38,837 | 36,030 | 42,140 | 36,148 | 35,414 | 37,714 |
| TabPFN, rolling context (live) | 40,731 | 44,058 | 42,297 | 43,242 | 43,889 | 42,844 |

- Rolling beats frozen on all five seeds, by 157 to 8,476 good toys (mean 5,130, about 14%; standard error about 1,700).
- Rolling is level with fixed speed on average (42,844 vs 42,879) and behind the hand-tuned rule on four of five seeds.
- Seeds 100 and 101 are the runs published earlier; seeds 102 to 104 were added on 18 Dec 2026.


## Same controller, TabPFN swapped for LightGBM (Cold Snap, 5 seeds)

Everything else identical: the same 3,000-row context, the same pooled table, the same controller, the same rolling memory (`--roll_every 40 --roll_max 3000`). LightGBM is refit on the table whenever TabPFN's context would change (300 trees, learning rate 0.05, 31 leaves, not tuned for this task). Single-threaded.

| Plant model | Seed 100 | Seed 101 | Seed 102 | Seed 103 | Seed 104 | Mean |
|---|---|---|---|---|---|---|
| LightGBM, frozen | 33,622 | 35,957 | 34,953 | 33,520 | 33,352 | 34,281 |
| LightGBM, rolling | 33,744 | 36,222 | 40,469 | 35,854 | 37,520 | 36,762 |
| TabPFN, frozen | 38,837 | 36,030 | 42,140 | 36,148 | 35,414 | 37,714 |
| TabPFN, rolling | 40,731 | 44,058 | 42,297 | 43,242 | 43,889 | 42,844 |

- TabPFN beats LightGBM on every seed, frozen and rolling. With rolling memory the gap is 6,082 good toys on average (about 17%).
- Adding live rows helps both models, TabPFN more: +5,130 against +2,481 for LightGBM.
- Command: `OMP_NUM_THREADS=1 python -m scripts.eval_closed_loop --backend lgbm --days 1 --cold 240 --seeds 100 101 102 103 104 --controllers model rolling_noexplore --roll_every 40 --roll_max 3000`. Raw output in `results/runs/`.

## Forecast error as live rows arrive (offline)

`scripts/adaptation_curve.py`: start from the benchmark context, let the first N post-snap rows from a fresh cold day replace N base rows, and score forecasts on that day's rows from 13:00 on (1,296 rows; 2 days, seeds 7 and 8). Mean over the two days:

| Live rows N | 0 | 50 | 100 | 200 | 400 |
|---|---|---|---|---|---|
| TabPFN, 1-hour lost output MAE | 3.92 | 3.86 | 3.74 | 3.77 | 3.66 |
| LightGBM, 1-hour lost output MAE | 3.99 | 3.92 | 3.85 | 3.80 | 3.71 |
| TabPFN, 10-min fault Brier | 0.100 | 0.094 | 0.094 | 0.094 | 0.089 |
| LightGBM, 10-min fault Brier | 0.099 | 0.095 | 0.094 | 0.091 | 0.088 |

Offline, the two models are close: TabPFN is slightly ahead on the one-hour forecast and level on fault risk. The closed-loop gap above is much larger than these averages suggest; we have not yet traced which decisions produce it. This check covers only two days and was not tuned.
