# 3-minute video script (draft, heat wave)

About 400 spoken words. Screen = the story on the page unless noted. Every number comes from `results/runs/heat_*.json` and the replayed shift (seed 103); check them again before recording.

## 0:00–0:25 · Hook (story step 1)
**Screen:** Jingle Junction from 11:40; the room thermometer climbs after noon.
**Voice:** "Noon at Tinsel Ridge Toyworks. A heat wave hits and the cooling can't keep up. Motors run hotter, a safety switch cuts them out at 140 degrees, and hot grease wears bearings faster. The controller is TabPFN. It has never seen a heat wave: all it has is a table of examples from twenty normal days."

## 0:25–0:55 · The loop
**Screen:** README loop diagram, then `toyworks/controller.py` (`act`).
**Voice:** "Every two minutes, the controller builds 108 rows: eighteen machines, each at five belt speeds plus 'service it now'. One TabPFN predict call on a four-core CPU returns lost output and stop risk for each. It picks a speed per line, and stops a machine for service when an hour of predicted losses outweighs four minutes stopped."

## 0:55–1:45 · The guess (story step 2)
**Screen:** 15:34, the shaking Axle press; click "Stop it for service"; the reveal; then the fixed-speed copy's bearing breaking at 15:49, with the breakdown card.
**Voice:** "Here's the Axle press, shaking harder. We picked the first such moment after noon. Would you stop the line for four minutes? TabPFN did: its one-hour forecast said running on would cost more. In a copy of the factory where nobody services anything, the same machine breaks its bearing fifteen minutes later, and the line stands still for twenty-six minutes."

## 1:45–2:15 · Fair comparison (story step 3)
**Screen:** the bars.
**Voice:** "Is that clever? A plain alarm, set by hand at a vibration of 2.2, does the same job, and it finished first: 46,620 good toys against TabPFN's 46,137, over five shifts. The difference is that nobody told TabPFN which reading matters or where to set the limit."

## 2:15–2:40 · Where it goes wrong (story step 4)
**Screen:** the Block molder cutting out at 13:41, with its card.
**Voice:** "Belt speed is another story. In heat it had never seen, TabPFN ran belts above 100 percent for half the afternoon, and every motor cut-out came at those faster speeds. With TabPFN still deciding service stops but every belt held at 100 percent, no motor cut out in any shift. Letting it choose speeds cost six percent, and put it five percent behind the expert's rule."

## 2:40–3:00 · Close (story step 5, then the repo)
**Screen:** the race bars, then README "Run it".
**Voice:** "So: TabPFN can learn a maintenance decision from ordinary days with no rules written. Outside what it has seen, keep a human limit on the throttle. Everything runs on open TabPFN 3.5 weights, and every number here repeats exactly."

## Recording notes
- Record at 1440 × 900, 1× zoom. Use Replay on each step to get a clean take.
- Entries close Thu 7 Jan 2027, 23:59 CET.
