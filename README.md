# Tabby Toyworks

**A heat wave hits a toy factory. TabPFN learns when to service a shaking machine with no rules written, though a simple hand-set alarm still does slightly better. It should not be trusted with belt speed.**

A simulated toy factory (5 lines, 18 PLCs) is run by TabPFN. Every 2 sim-minutes, **one TabPFN predict call** scores 108 options: 18 machines × (5 belt speeds + "service it now"). The controller picks each line's speed and which machine to service. At noon a heat wave takes the room to 42 °C. Motors heat with load and a safety switch cuts them out at 140 °C; heat thins bearing grease, so worn bearings break sooner. TabPFN's examples come from 20 normal days; it has never seen a heat wave and cannot see the room thermometer. Nothing is retrained.

Built for the Prior Labs "Give Tabby Limbs" challenge. **[Open the page](https://webuilddatabases.github.io/tabby-toyworks/)**: a 5-step story with a guess, breakdown cards, and a replay of the whole shift. Open TabPFN 3.5 weights on a 4-core CPU, no GPU, no API credits.

## What we found in the heat wave (good toys after noon, 5 shifts, single-threaded)

| Controller | Mean | Shifts 100 / 101 / 102 / 103 / 104 | Heat stops | All unplanned stops |
|---|---|---|---|---|
| Fixed speed + vibration alarm for service (added baseline) | **46,620** | 46,826 / 45,808 / 47,211 / 46,488 / 46,766 | 0.0 | 9.6 |
| TabPFN deciding only service stops, belts at 100% (diagnostic) | 46,137 | 45,675 / 46,257 / 46,163 / 45,818 / 46,772 | 0.0 | 11.0 |
| Expert's rule (speed limits + service alarms) | 45,792 | 45,375 / 45,279 / 46,596 / 45,896 / 45,816 | 0.0 | 7.6 |
| TabPFN deciding speed and service | 43,530 | 42,863 / 42,532 / 44,355 / 43,362 / 44,538 | 3.4 | 15.8 |
| Fixed speed, no servicing | 38,045 | 36,682 / 37,215 / 39,766 / 39,722 / 36,842 | 11.0 | 31.2 |

1. **TabPFN learned the service decision from examples.** From 20 normal days, with no thresholds written by anyone, its service stops came within 1% of a hand-set vibration alarm (ahead in 2 of 5 shifts). With belts held at 100% it also edged the expert's rule by under 1% (3 of 5 shifts).
2. **The simple alarm still finished first.** Servicing any machine that shakes above 2.2, with belts at 100%, made the most good toys.
3. **Belt speed is where it fails.** In a heat wave it never saw, TabPFN ran belts above 100% for about half the afternoon (replayed shift), every motor cut-out there came at 102.5% or 110%, and it lost about 2,600 good toys per shift (6%) against its own service-only version. With belts held at 100%, no motor cut out in any shift.
4. **Learning during the shift did not help here.** A copy that adds each outcome to its examples as it goes did worse than the frozen one in the 4 of 5 shifts finished so far (40,346 against 43,278 on the same four; `results/runs/heat_tabpfn_rolling_noexplore.json`).

The scenario and its physics were fixed before any controller ran ([results/heat_design.md](results/heat_design.md), with sources). The alarm baseline and the service-only diagnostic were added after the first comparisons; the design note says why and when. Per-shift files: `results/runs/heat_*.json`.

### Earlier experiment: the cold snap

Before the heat wave, a cold snap iced the belts at 10 a.m. There, writing live outcomes into TabPFN's context repaired a stale model (+14% over frozen, level with fixed speed), and TabPFN beat LightGBM in the same loop on every seed. That page is kept at [docs/cold-snap/](https://webuilddatabases.github.io/tabby-toyworks/cold-snap/), with results in [results/closed_loop.md](results/closed_loop.md).

## What TabPFN does in the loop

```
PLC tags (vib, current, temp, misfits, counters) ──► 108 rows: 18 machines × {5 speeds, service now}
                                                         │  one TabPFN predict call (≈0.4 s, CPU)
                                                         ▼
          lost output next 10 min · fault risk next 10 min · lost output next hour
                                                         │
          pick the speed with the most expected good toys per line; service a machine
          when an hour of predicted losses outweighs stopping now
                                                         │
          outcomes 10 and 60 minutes later ──► appended to TabPFN's context (no retraining)
```

`toyworks/models.py` and `toyworks/controller.py`:

1. **Context.** The simulator logs 20 days with dithered speeds and occasional exploratory micro-stops. Speed dither keeps "what if I ran faster" learnable. 3,000 machine-rows are sampled from the first 16 days of the 4 training lines. Sampling picks unusual states, never by label, so predictions stay unbiased.
2. **Outputs.** There are 3 targets per row: production lost in the next 10 minutes, fault in the next 10 minutes, and production lost in the next hour. They are pooled into one table with an output-id column, which is the trick from the [control-loop notebook](https://docs.priorlabs.ai/cookbook/tabpfn_in_the_control_loop) and duckpfn.
3. **Decision.** Every 2 sim-minutes the controller builds 108 rows, makes one `predict` call, and picks the speed with the most expected good toys for each line, moving at most one step per decision. It micro-stops a machine when servicing it now is predicted to lose less over the next hour than running on.
4. **Memory.** Live rows join the context as soon as their outcome is known. The 10-minute outputs join after 10 minutes and the 1-hour output after an hour. New rows push out the oldest. The context table is the factory's memory, and the only place the cold shows up.

TabPFN settings: `tabpfn==10.2.0`, TabPFN 3.5 Fast checkpoint, `n_estimators=1` and `fit_mode="fit_with_cache"`.

## What didn't work, or isn't done

- The hand-tuned rule still wins. Its limits were set by someone who knows how this simulator fails; TabPFN was not tuned per line.
- The controller uses TabPFN's mean prediction only; its predictive uncertainty is unused.
- Results depend on CPU thread count: the same seed recorded with 4 threads instead of 1 changed the adaptive total by about 6%. All benchmark numbers are single-threaded so they repeat exactly.
- Offline, TabPFN's forecasts are only slightly better than LightGBM's on the same rows; the much larger closed-loop gap has not been traced to specific decisions yet.

## Run it

```bash
pip install -r requirements.txt
python scripts/download_weights.py                      # open weights, no token needed
OMP_NUM_THREADS=1 python -m scripts.eval_closed_loop --days 1 --seeds 100 101 102 103 104 --controllers fixed threshold model
OMP_NUM_THREADS=1 python -m scripts.eval_closed_loop --days 1 --cold 240 --seeds 100 101 102 103 104 --controllers fixed threshold model rolling_noexplore --roll_every 40 --roll_max 3000
OMP_NUM_THREADS=1 python -m scripts.eval_closed_loop --backend lgbm --days 1 --cold 240 --seeds 100 101 102 103 104 --controllers model rolling_noexplore --roll_every 40 --roll_max 3000
OMP_NUM_THREADS=1 python -m scripts.eval_closed_loop --days 1 --heat 360 --seeds 100 101 102 103 104 --controllers fixed fixed_service threshold model service_only
OMP_NUM_THREADS=1 python -m scripts.export_heat_trace --seed 103   # writes docs/heat.json (the replayed heat-wave shift)
python -m scripts.build_page                              # assembles docs/index.html from docs/src/ and results/runs/heat_*.json
python -m scripts.adaptation_curve                        # offline forecast error vs live rows
OMP_NUM_THREADS=1 python -m scripts.export_trace --seed 103 --out docs/cold-snap/trace.json   # the cold-snap replay
cd docs && python -m http.server 8000                   # open http://localhost:8000
```

On CPU, a 1-day closed-loop run takes about 4 minutes for a frozen controller and about 10 minutes with the rolling context. A GPU is much faster. To develop without the weights, pass `--backend lgbm`, which swaps in LightGBM as a stand-in plant model.

## Floor page

`docs/index.html` replays a recorded run from `docs/trace.json`. It runs no inference in the browser.

- **Factory floor**: pick one line for a close view (machines, stop-risk forecast, toys, Misfit bin, packing arm) or switch to all five lines with PLC cards and OEE bars. A table lists each machine's sensor readings and TabPFN's stop-risk forecast.
- The page opens with a **1-minute tour**: the whole shift in about a minute, fast through the quiet morning and slow around the Cold Snap. Or play at 1×, 4× or 16× (1, 4 or 16 shift minutes per second), scrub the shift, click the 10:00 marker on the timeline, or jump to 5 minutes before the Cold Snap. "Baseline" toggles the frozen twin's toys.
- **Watch a decision** plays the 8 shift minutes before the selected line's first recorded speed change after the snap and pauses on it. **Next speed change** steps to the following one. During Watch a decision, five plain-language callouts explain what is happening: the cold nobody measures, the sensor card, the forecast, the decision, and how the frozen copy's forecast differs. They end with a check of both controllers' forecasts against the recorded outcomes after 10:00, computed from the trace. The panel shows one sensor reading for context (the controller sees every machine's readings), TabPFN's forecast of good toys over the next 10 minutes at the chosen speed, and the recorded belt speed change.
- Each Misfit shows its cause: wobbly for bearings, squashed for jams, droopy for heat or cold. Each moving toy stands for several real toys; counts are exact.
- Under the line, "What TabPFN expects" plots the predicted good toys over the next 10 minutes at each belt speed for the adaptive and frozen controllers, with the speed each chose. After the snap the adaptive curve bends down at high speed; the frozen one does not.
- The replay is seed 103, the median of the five seeds by adaptive-over-frozen gap, recorded single-threaded.
- **How it works** explains the control loop. **Results** quotes the benchmark from `results/closed_loop.md`.

## The factory

| Line | Machines (one PLC each) | Toys (1-3 a day) |
|---|---|---|
| Nutcracker Row | Lathe, Paint booth, Drying tunnel, Palletizer | Red Guard, Blue Drummer, Gold Captain |
| Jingle Junction | Bell press, Axle press, Palletizer | Bell pull-duck, Bell pony |
| Snowdrift Plush | Fabric cutter, Stuffer, Seam sewer, Eye-glue station, Palletizer | Teddy, Snow Owl, Polar Cub |
| Gingerbread Blocks | Block molder, Palletizer | 24-block set, 48-block set |
| Aurora Sleds (**held out**: never in the training context) | Router, Runner bender, Lacquer booth, Palletizer | Mini sled, Racer sled |

Each PLC reports:

- state and stop cause
- speed
- good count and Misfit count
- motor current, vibration and temperature

The simulator has four failure modes:

- **Bearing wear.** Vibration and current creep up, then the motor faults.
- **Heat drift.** Glue or lacquer runs hot, Misfits rise, then the machine stops on over-temperature.
- **Speed jams.** The faster the belt runs, the more often it jams.
- **Cold.** Icy belts jam at high speed. The PLCs have no dock thermometer, so the cold leaves no trace in the tags until a jam happens.

OEE is computed per line as Availability × Performance × Quality (`toyworks/oee.py`).

## Layout

```
toyworks/config.py      lines, machines, speeds, horizons
toyworks/sim.py         the factory simulator and PLC tag features
toyworks/data.py        logging policy, targets, context sampling
toyworks/models.py      pooled TabPFN (or LightGBM) plant model
toyworks/controller.py  fixed, threshold and TabPFN model-predictive controllers
toyworks/oee.py         OEE per line
scripts/                weights download, closed-loop evaluation, trace export
docs/                   floor page (served by GitHub Pages)
```
