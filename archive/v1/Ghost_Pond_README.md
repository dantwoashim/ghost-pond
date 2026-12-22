# Ghost Pond

**A citywide pond made from rooftops.**

Kathmandu needs somewhere for rain to wait. At Maitighar, roads collect runoff just as a rising Tukucha makes it harder for the drains to empty. Ghost Pond tests how candidate rainwater tanks could serve that junction. Buildings can hold rain on site, time releases to available drainage capacity and keep water set aside for their own use. [KUKL on drainage at Maitighar](https://english.onlinekhabar.com/poor-drainage-system-to-blame-for-inundation-problem-in-kathmandu.html)

## Why fifteen minutes matter

Imagine a junction receiving **100 litres per second more than it can carry for 15 minutes**. That adds up to **90 cubic metres**. For scale, 250 rainwater tanks of 800 litres each, starting half full, have **100 cubic metres** of room between them. The engineering question is which roofs feed *that junction* and how much rain they can hold *during those minutes*. Ghost Pond puts those two quantities on the same clock.

## The Maitighar demo

**Open [index.html](index.html) in Chrome or Edge.** The demo runs offline from this folder. Select **Present** for fullscreen or **Open reference replay** to return to the recorded opening storm.

The map shows actual Maitighar streets and 28 building footprints. **Thapathali Campus** contributes **7,324 m²**, **St. Xavier’s College** **1,999 m²** and **Trade Tower** **1,305 m²** of mapped roof area, projected in UTM 45N. The three candidates have 36,000, 29,000 and 22,000 L of proposed storage. [OpenStreetMap data and attribution](https://www.openstreetmap.org/copyright)

EPA SWMM 5.2.4 routes water through a **900 → 600 → 900 mm** drain and a time-varying Tukucha outfall. The 600 mm restriction is based on local reporting. Connections, elevations, pipe lengths, tank dimensions and storm inputs define the modeled scenario. **Load run** switches among 27 cached storm, fill and river-timing combinations immediately. [Reported Maitighar drainage study](https://english.ratopati.com/story/71990/campaign-to-unblock-maitighars-sewerage-system-and-remove-encroachments-to-begin-from-saturday) · [EPA SWMM](https://www.epa.gov/water-research/storm-water-management-model-swmm)

| What to watch | What it tells you |
|---|---|
| **At the junction** | Compare flooding volume across the whole event. Ordinary drainage, passive tanks, Ghost Pond and independent control use the same storm and river boundary. |
| **At the outlets** | Scrub to a minute to see each tank’s requested rate, shared grant and realized SWMM flow. Watch for reversal through the constriction as river stage rises. |
| **After the storm** | Read the litres retained for the hosts and the room available for the next downpour. Change starting fill or river timing, then load that solver run. |

In the reference storm, active control cuts modeled junction flooding by **about 78% compared with passive tanks**. Ordinary drainage gives **47.05 m³**, passive tanks **29.03 m³**, independent active control **6.58 m³**, and Ghost Pond’s shared control **6.43 m³**. At minute 56, after the second rain peak, Ghost Pond trims Thapathali’s release and holds the other two tanks as the junction level rises. [Reference and forecast-lag results](hydraulics/benchmark.csv)

## From one junction to a citywide network

Start with roof-connected rainwater harvesting tanks at schools, campuses and offices. A host commits a detention volume and chooses the reserve it keeps. SmartPaani reports rainwater harvesting installations at **20 public schools in Kathmandu Valley**. Forecast-responsive tanks are also in service at South East Water’s Aquarevo development in Australia. Ghost Pond brings those two ideas to a drainage problem Kathmandu engineers already recognize. [SmartPaani school installations](https://smartpaani.com/the-potential-of-rainwater-harvesting-in-urban-schools/) · [South East Water’s Aquarevo program](https://southeastwater.com.au/faults-and-works/works/projects/aquarevo/welcome-to-aquarevo/project/)

**Our first pilot starts with one drain.** We propose surveying three to five institutions in the Maitighar–Thapathali corridor, tracing their downspouts to verify which sites can discharge upstream of the restriction, then instrumenting one consenting site and its receiving junction. In the proposed partnership, the municipal drainage team sponsors the retrofit and its servicing. The host appoints a facilities contact and keeps its water reserve. The same process can be repeated at each constrained outlet. Captured rain also supports Kathmandu’s wider water-conservation effort through reuse and, at suitable sites, groundwater recharge. [Recharge Kathmandu announcement](https://english.onlinekhabar.com/kathmandu-metropolitan-city-to-launch-recharge-kathmandu-campaign-to-reduce-urban-flooding.html)

**Catalyst · Saturday, 28 November 2026 · Sunway College Kathmandu, Maitidevi**
