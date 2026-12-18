# Closed-loop results

Good toys made, 1 sim-day per seed, same seeds for every controller (same random luck).
TabPFN 3.5 Fast, local CPU, context 3,000 machine-rows x 3 outputs, decision every 2 sim-minutes.

## Normal weather (whole day)

| Controller | Seed 100 | Seed 101 | Mean |
|---|---|---|---|
| Fixed nameplate speed | 74,525 | 74,047 | 74,286 |
| Hand-tuned threshold rule | 76,525 | 76,095 | 76,310 |
| TabPFN controller | 75,326 | 74,346 | 74,836 |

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

The normal-weather table still has two seeds only.
