# Why the floor-page replay and the benchmark differ (seed 100)

Good toys from the Cold Snap (10:00, minute 240) to the end of the shift, seed 100:

| Run | Adaptive (rolling context) | Frozen (ghost twin) |
|---|---|---|
| Published benchmark, `results/closed_loop.md` | 40,731 | 38,837 |
| Floor-page replay, `docs/trace.json` (sum of the stored per-minute values) | 43,165 | 38,900 |

Neither set of numbers was changed. This note explains the gap.

## Cause

Both runs use the same code, the same 20-day log, the same 3,000-row context, the same seed and the same controller settings (rolling context, no exploration, `roll_every 40`, `roll_max 3000`). The only difference is the number of CPU threads:

- The benchmark ran with `OMP_NUM_THREADS=1`.
- `docs/trace.json` was exported with the default thread count.

Different thread counts change the order of floating-point additions inside TabPFN, so the predictions differ in the last digits. In this recording the stop-risk forecasts differ by at most 0.006 before 11:42. At minute 342 (11:42) one of those small differences flips a belt-speed decision for the adaptive controller. The closed loop then feeds the changed outcome back into the next decisions, so the two runs drift apart. The frozen controller's first flipped decision comes much later, at minute 878 (20:38), which is why its totals stay close.

## Checks (18 Dec 2026, CPU, TabPFN 3.5 Fast, `tabpfn==10.2.0`)

| Command (seed 100, cold snap at 240, log = `log_run(1, 20)`) | Threads | Adaptive | Frozen |
|---|---|---|---|
| `eval_closed_loop --controllers rolling_noexplore --roll_every 40 --roll_max 3000` | 1 | 40,731 | |
| `eval_closed_loop --controllers model` | 1 | | 38,837 |
| `export_trace` | 1 | 40,731 | 38,837 |
| `export_trace` | default (4) | 43,195 | 38,921 |

- The default-thread export is byte-for-byte identical to the committed `docs/trace.json`.
- The single-thread export matches the published benchmark exactly. Its first speed decision that differs from `docs/trace.json` is at minute 342.
- `export_trace` prints totals from unrounded values (43,195 and 38,921). The page sums the values stored in `trace.json`, which are rounded to 0.1 toys per line per minute, so it shows 43,165 and 38,900.
- `eval_closed_loop` with its default `--roll_every 30 --roll_max 1500` gives 39,051 for the adaptive controller, so the README command now passes `--roll_every 40 --roll_max 3000` to reproduce the published number.

## What this means for the results

The run-to-run spread from thread count alone (40,731 vs 43,165 for the adaptive controller on one seed) is about 6%. That is why the benchmark now runs every TabPFN seed single-threaded and uses five seeds. Across those five seeds, adaptive beats frozen on every seed (mean +5,130 good toys, about 14%), so the direction holds; the size varies a lot by seed (157 to 8,476).

## Reproduce

```bash
OMP_NUM_THREADS=1 python -m scripts.export_trace --seed 100 --out /tmp/trace_1thread.json   # matches the benchmark
python -m scripts.export_trace --seed 100 --out /tmp/trace_default.json                      # matches docs/trace.json on a 4-core CPU
```

The default-thread result can depend on the machine's core count.

## Update, 18 Dec 2026: the floor page now replays seed 103

`docs/trace.json` was re-recorded single-threaded for seed 103 (the median of the five seeds by adaptive-over-frozen gap), with TabPFN's per-speed predictions included for the page's "What TabPFN expects" panel. `export_trace` printed 43,242 adaptive and 36,148 frozen, matching the benchmark for seed 103 exactly. The page sums the stored per-minute values, rounded to 0.1 toys, and shows 43,218 and 36,132.
