# Heat-wave experiment: design, fixed before any controller comparison

Written 1 Jan 2027, before running fixed speed, the rule or any TabPFN controller on the heat scenario.
The only runs used to set these numbers were physics checks with a random-speed driver (no controller).

## Scenario
- One shift, 06:00-22:00, seeds 100-104. At 12:00 the roof vents stick during a heat wave: the floor warms over
  60 minutes to about 42 C and stays hot to the end of the shift. Scored window: 12:00-22:00.
- The controllers read machine tags only (no room thermometer), as in the cold-snap experiment.
- TabPFN's starting examples come from 20 normal days (floor 18-25 C) with the same motor model, days 0-15, four lines.

## Motor heat (toyworks/sim.py, on only for this experiment)
- Winding temperature, first order: steady rise above the room = 70 K x load^2; load = speed x (1 + 0.2 x bearing wear).
  Time constant 25 min running (shaft fan), 60 min stopped (no fan).
- Thermal overload trips at 140 C. The motor restarts only after cooling to 100 C with no fan
  (60 min x ln((T - room) / (100 - room)), 5-90 min).
- Bearing wear speeds up by 2^((T_bearing - 52) / 15), T_bearing = room + 0.45 x (winding - room): grease life roughly
  halves per 15 C.
- Paint, glue and lacquer booths drift above setpoint by 0.03 C per minute per degree of room above 30 C.
- Motors report winding temperature (built-in sensor).

Physics check (random speeds, seeds 7-9): motor median 98 C in the morning; over-temperature stops after 12:00 were
1-3 on a normal day and 12-15 in the heat wave; bearing failures after 12:00 went from 4-10 to 10-12.

## Controllers (unchanged code unless noted)
- Fixed speed: nameplate (100%).
- Hand-tuned rule: the cold-snap rule plus motor-temperature alarms set from the trip point before any run:
  slow the line to 87.5% above 120 C, to 80% above 130 C.
- TabPFN frozen and adaptive (rolling memory, roll_every 40, roll_max 3000, no exploration), same controller as before.
- LightGBM adaptive in the same loop.
All single-threaded (OMP_NUM_THREADS=1). Results are reported as they come out.

## Which shift the page replays
Seed 103, chosen before any heat-wave controller result was seen (it is the seed the cold-snap page replayed).

## Added baseline (1 Jan 2027, after the first comparisons)
Fixed speed plus the hand-tuned rule's service stops (vibration and booth alarms), with the belt always at 100%.
It was added after seeing that fixed speed never services and lost 12 bearings in the replayed shift, to split
how much of TabPFN's lead over fixed speed comes from servicing and how much from choosing belt speeds.
Its result is reported whatever it shows. No other setting changed.

## Diagnostic (1 Jan 2027, after seeing the added baseline)
Fixed speed plus the rule's service stops made 46,620 good toys after noon (5 seeds), more than the rule (45,792)
and frozen TabPFN (43,530). To see whether TabPFN's service decisions or its speed choices cost it, one more copy
holds every belt at 100% and lets frozen TabPFN decide only the service stops (its one-hour forecast is read at the
nearest speed option, 102.5%). Reported whatever it shows.
