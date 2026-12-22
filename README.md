# Ghost Pond

**A pond for Kathmandu that only exists while it rains.**

Kathmandu used to have places where rain could wait. Ponds, paddy fields and low ground held a monsoon storm for a few hours and let it drain away slowly. The city has built over most of them. The rain still comes and still needs somewhere to wait, and now it waits on the road.

Maitighar is one of the places where you can see this. Runoff from the surrounding blocks meets in a drain that a July 2026 investigation reported narrowing from 900 mm to 600 mm on its way to the Tukucha. When the Tukucha rises, it pushes back up that drain. Water still coming down from above has nowhere to go, so it comes up through the road.

The buildings that replaced the ponds have roofs, and roofs can have tanks. Ghost Pond links a few of those tanks into a single pond spread across a neighbourhood. You can't see it from the street. You only notice it in the water that doesn't reach the road.

[The idea](#the-idea) · [Why it is harder than it sounds](#why-it-is-harder-than-it-sounds) · [What the model shows](#what-the-model-shows) · [Try the demo](#try-the-demo) · [First pilot](#first-pilot) · [Set up live mode](#set-up-live-mode-on-windows) · [Tests](#tests)

## The idea

A pond helps because it is low before a storm and fills during it. A rain tank usually works the other way round: it is already full when the storm arrives, so it does nothing. Ghost Pond makes the tanks act like the pond.

1. **Make room.** When a heavy-rain warning comes in, each tank releases water into the drain while the drain is still quiet. It never goes below a reserve its host chooses.
2. **Hold.** When the water in the Maitighar drain reaches 1.07 m, every tank shuts its valve. Roof water stays on the roof through the worst of the storm.
3. **Give it back.** When the drain falls, the valves open again and the tanks release their water slowly, at a time the drain can carry it.

The pond fills with the storm and empties after it. Between storms it isn't there at all, which is where the name comes from.

## Why it is harder than it sounds

The obvious versions of this idea don't work, and the project only came together once we understood why.

**A tank with a hole in it is already good.** A tank with a small fixed opening at the bottom smooths out a storm on its own, without any electronics. Any control scheme has to beat that, not just ordinary drainage.

**Releasing on a warning alone makes things worse.** Emptying the tanks as soon as the forecast says heavy rain sounds sensible. In the two-peak storm it does slightly worse than the fixed opening (31.8 m³ of overflow against 29.0 m³). The tanks are still pouring into the drain when the first peak arrives and the river is backing up. Making room only pays off if the tanks stop the moment the drain needs them to. In that storm, that one rule keeps 22,600 litres off the road.

**Forecasts are good at "how much" and bad at "when".** So the controller is never shown the shape of the storm. At minute zero it gets a single number: the rain expected over the next 90 minutes, the kind of total a weather service actually issues. We tested it with warnings 30% too low and 30% too high.

**The river decides when the drain is full.** Overflow at Maitighar depends on the Tukucha as much as on the rain. A storm that peaks ten minutes before the river behaves very differently from one that peaks ten minutes after. The tanks don't need to predict the river. They watch the depth at the junction, and the river's effect already shows up there.

**The water belongs to someone.** No school will lend its tank to the city if a stuck valve could drain its water supply. So each controlled outlet sits above the host's reserve, and gravity keeps that water in the tank whatever the valve does. In every run we made, no host lost any of its reserve.

**It works without a central coordinator.** The first version of Ghost Pond had one, sharing a release budget between the tanks. Over 648 held-out storms, independent tanks that all watch the same drain depth matched or beat it. So now each tank decides for itself from one shared reading. There is less to break, and a building can join or leave without changing the rules for anyone else.

## What the model shows

The first test site is three Maitighar properties: Thapathali Campus, St. Xavier's College and Trade Tower. Between them they cover 28 mapped building footprints. EPA's Storm Water Management Model (SWMM 5.2.4) routes their roofs, tanks and the rest of the catchment through the narrowing drain into a rising Tukucha.

With the tanks starting 48% full, the three sites hold 24,900 litres in reserve and have 45,200 litres of room for rain. In the two-peak storm, overflow at the Maitighar junction falls from **47,000 to 9,200 litres**.

The table shows the total volume that overflowed at Maitighar, with the river at its reference timing. All three tank cases use the same tanks, outlets and starting water. The two controlled cases also share the same warning and drain readings, and differ only in the shutoff. One cubic metre (m³) is 1,000 litres.

| How the roofs drain | Two-peak storm | Sustained rain |
|---|---:|---:|
| Ordinary drainage, straight to the drain | 47.05 m³ | 76.02 m³ |
| Passive tanks, fixed outlet opening | 29.03 m³ | 67.77 m³ |
| Warning control, shutoff off | 31.81 m³ | 69.68 m³ |
| Warning control, shutoff on | **9.23 m³** | **35.86 m³** |

**Storms it had never seen.** We ran four new synthetic storms across 108 cases. The cases varied the warning (30% low, exact or 30% high), the starting tank level and the river timing. 45 of them overflowed. In those 45, the shutoff **beat passive tanks every time** and cut their total overflow by **23.8%**. Against the same control without the shutoff, it won 43 of 45 and cut total overflow by **19.5%**. Results are the same at 1-second and 2-second solver steps. [Demo results](hydraulics/shutoff-grid.csv) · [All 108 comparisons](hydraulics/shutoff-fresh.csv)

**Real pipes and a bigger catchment.** We gave each site its own lateral pipe so its water takes time to reach the junction. The shutoff still cut total overflow by 38–42% against passive tanks and 67% against ordinary drainage. When the catchment grows from 2.9 to 10 hectares and more buildings join to match, each cubic metre of tank keeps about one cubic metre of water off the street. The idea scales with the number of roofs. [Robustness results](hydraulics/robustness.csv)

## Try the demo

**To explore the saved storms**, open [index.html](index.html) in Chrome or Edge. The map and all 27 scenarios work offline. **To run a new simulation** on the prepared Windows laptop, double-click [Start Ghost Pond.cmd](Start%20Ghost%20Pond.cmd) and leave its window open.

1. **Find the protected water.** Click **Present**. The gold line on each tank marks the top of the building's reserve. The controlled outlet sits above it, so the reserve stays put even if a valve loses power and stays open.
2. **Watch the drain.** Click **Backflow**. The arrow shows water moving from the Tukucha back toward Maitighar. Click **Shutoff** to jump to minute 56. The drain is 1.13 m deep, above the 1.07 m shutoff level.
3. **Compare the tanks at that minute.** Select **Shutoff off**, then **Shutoff on**, and watch all three tanks change from **RELEASE** to **HOLD**. The chart below tracks overflow across the full two-hour storm and recovery. Click or hover on the map for live readings at each site, and open **Evidence & stress test** for each tank's reason and flow rate.
4. **Change the storm.** In live mode, open **Storm settings**, set the Tukucha shift to **+6 minutes** or make the rain warning 30% wrong, and click **Run experiment**. The badge shows whether you are looking at a live calculation or a saved replay.

## First pilot

The July 2026 investigation into Maitighar flooding recommended adding storage. Ghost Pond proposes that storage without digging a new tank under a road. [Maitighar investigation](https://english.ratopati.com/story/71990/campaign-to-unblock-maitighars-sewerage-system-and-remove-encroachments-to-begin-from-saturday)

The first field step is to trace downspouts at three to five properties and confirm which roofs actually feed the bottleneck. Then one willing host, one tank and one depth sensor in the drain. The host picks its reserve. We measure rainfall, tank level, outlet flow and drain depth to see when a release reaches the junction, and whether the next building would help.

Ghost Pond fits alongside Kathmandu Metropolitan City's Recharge Kathmandu campaign. The campaign asks people to keep rooftop rain. Ghost Pond adds the timing: when to keep it and when to let it go. [Recharge Kathmandu campaign](https://english.onlinekhabar.com/kathmandu-metropolitan-city-to-launch-recharge-kathmandu-campaign-to-reduce-urban-flooding.html) · Map data [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

## Set up live mode on Windows

Install Python 3.11, open PowerShell in the project folder and run the following commands. After setup, double-click the launcher for future sessions.

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python -m pip install swmm-toolkit==0.17.0
.\.venv\Scripts\python server.py --open
```

## Tests

With Node.js installed and live mode set up, run the checks from the project folder. The last two rebuild the published studies (about a minute each).

```powershell
node --test model.test.js
.\.venv\Scripts\python -B hydraulics/test_recovery.py
.\.venv\Scripts\python -B hydraulics/shutoff_study.py
.\.venv\Scripts\python -B hydraulics/robustness.py
```

[Current hydraulic model](hydraulics/generate.py) · [Reference SWMM input](hydraulics/shutoff-reference.inp) · [Engineering guide and earlier studies (v1)](archive/v1/Ghost_Pond_Engineering.md)
