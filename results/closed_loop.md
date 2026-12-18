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

| Controller | Seed 100 | Seed 101 | Mean |
|---|---|---|---|
| Fixed nameplate speed | 42,302 | 43,910 | 43,106 |
| Hand-tuned threshold rule | 43,558 | 44,454 | 44,006 |
| TabPFN, frozen context (ghost twin) | 38,837 | 36,030 | 37,434 |
| TabPFN, rolling context (live) | 40,731 | 44,058 | 42,395 |

Two seeds only; treat as preliminary.
