# Ghost Pond engineering and rehearsal guide

**Team working document · 24 November 2026.** The [project README](Ghost_Pond_README.md) contains the public project story. Section 12 specifies the main screen. Section 19 contains the spoken pitch. The engineering references support implementation and technical Q&A.

**Delivery decision.** The browser reads 108 completed EPA SWMM 5.2.4 dynamic-wave runs. Three storms, three starting fills and three Tukucha timing presets produce 27 comparisons with four policies each. The map uses OpenStreetMap vectors and the charts use the saved solver traces. Opening the demo requires a browser and the local files.

**Launch.** Open `index.html` in Chrome or Edge with this folder intact. Use `node --test model.test.js` to verify the four policies and the bundled replay. The app runs offline.

## Table of contents

1. [The story](#1-the-story)
2. [The challenge in Kathmandu](#2-the-challenge-in-kathmandu)
3. [What Ghost Pond actually is](#3-what-ghost-pond-actually-is)
4. [Our hypothesis and what would prove it](#4-our-hypothesis-and-what-would-prove-it)
5. [The operating system: hold, store, release, recharge](#5-the-operating-system-hold-store-release-recharge)
6. [Who benefits and why they would participate](#6-who-benefits-and-why-they-would-participate)
7. [Scope and product requirements](#7-scope-and-product-requirements)
8. [Data: available, missing, and assumed](#8-data-available-missing-and-assumed)
9. [Engineering model and mathematics](#9-engineering-model-and-mathematics)
10. [Control logic and optimization](#10-control-logic-and-optimization)
11. [Technical architecture and code structure](#11-technical-architecture-and-code-structure)
12. [The hackathon demo](#12-the-hackathon-demo)
13. [Delivery plan for Saturday](#13-delivery-plan-for-saturday)
14. [Testing, evaluation, and success criteria](#14-testing-evaluation-and-success-criteria)
15. [Recharge Kathmandu mode](#15-recharge-kathmandu-mode)
16. [Physical deployment roadmap](#16-physical-deployment-roadmap)
17. [Risks, assumptions, and honest limitations](#17-risks-assumptions-and-honest-limitations)
18. [What makes the idea different](#18-what-makes-the-idea-different)
19. [Submission text and presentation script](#19-submission-text-and-presentation-script)
20. [Open questions and decisions](#20-open-questions-and-decisions)
21. [Sources and further reading](#21-sources-and-further-reading)
22. [Definition of done](#22-definition-of-done)

---

## 1. The story

Every monsoon, Kathmandu gets a familiar reminder of how quickly rain can take over a road. Water gathers, traffic freezes, and people are left waiting for the drains to catch up. Yet much of that rain could be useful later.

The city once had more open ground, ponds, and low-lying areas where stormwater could pause. Development transformed many of those spaces. We began with a simple question: **Could the buildings that replaced some of that space give back part of its storage function?**

Picture a school, a campus, an office, and a few homes. Each has a roof. Some have a suitable rainwater system; others could eventually add one. On their own, the storage is modest. Together, and with the right timing, they could form a pond spread across the neighborhood.

A **ghost pond**: invisible from the street, visible in the way the water moves.

Ghost Pond is the software that plans and coordinates that system. The first step is a simulation with transparent assumptions. The long-term ambition is a carefully engineered, permission-based network of rainwater storage that can help reduce localized drainage overload.

### The 15-second explanation

**Storm approaching?** Find the available capacity.  
**River rising?** Hold suitable roof runoff for the critical period.  
**Downstream conditions improving?** Manage safe release while protecting water reserved for use.  
**Approved recharge site available?** Evaluate infiltration through the right treatment and soil conditions.  
**Judges ask whether it works?** Show a fair, same-capacity comparison.

### What we are building now

A **decision-support prototype** and a hydraulic comparison, focused on a small representative urban catchment. The hackathon system operates entirely in simulation. Real valves, tank installations, and recharge works require subsequent design reviews and approvals.

---

## 2. The challenge in Kathmandu

### 2.1 A real reason to begin at Maitighar

July 2026 reporting on a technical investigation of flooding around Maitighar described several overlapping causes:

- Natural low-lying storage space was built over as the area urbanized.
- A reported drainage alignment includes a constriction from around **900 mm to 600 mm** over part of its length. The precise geometry and connected network require field verification.
- High water levels in the **Tukucha River** can restrict the ability of local drains to discharge.
- Obstructions, encroachment, insufficient capacity, and older combined systems add pressure.

These findings matter because the challenge involves **both volume and timing**. Rain can arrive faster than an outlet can carry it. When the downstream river rises, the outlet may carry even less.

**References:** Ratopati's 28 July 2026 investigation summary [1]; reporting from OnlineKhabar/RSS on 17 July 2026 [2]. These are published accounts of the investigation. The team's original engineering drawings and verified outlet survey remain essential for a field deployment.

### 2.2 Why this aligns with Recharge Kathmandu

On 13 September 2026, Kathmandu Metropolitan City announced the Recharge Kathmandu campaign, with an emphasis on collecting rainwater and replenishing groundwater [3]. Ghost Pond brings an additional timing question into that discussion: **where should captured rainwater stay during a storm, and where can it go afterward?**

### 2.3 The real problem statement

> In neighborhoods where rainfall converges at constrained drainage outlets, can coordinated rooftop detention and carefully selected reuse or recharge options reduce peak drainage pressure more effectively than independently operated storage of the same total capacity?

This formulation gives the team a measurable engineering problem rather than a broad claim about solving all flooding.

### 2.4 The target problem

**First target:** localized road waterlogging driven by rainfall runoff and constrained stormwater or combined drainage.  
**Future targets:** other suitable Kathmandu catchments following detailed surveys.  
**Separate hazards:** major river inundation, unstable slopes, sewer pollution, and extreme floods need dedicated interventions alongside any roof-storage program.

---

## 3. What Ghost Pond actually is

Ghost Pond has three connected parts.

### Part A: The representative neighborhood model

A map of roofs, potential storage locations, representative drainage connections, a downstream outlet, and storm scenarios. The first version combines real building footprints where available with **clearly labeled hypothetical** storage and pipe parameters.

### Part B: The stormwater engine

A runoff and drainage model calculates the consequences of a given rainstorm under different downstream river levels. In the hydraulic engineering implementation, **EPA SWMM** handles hydrology and hydraulic routing, including the response to a high downstream water level [4].

### Part C: The coordination engine

A controller decides how modeled tank outlets behave through time. It considers river stage, available headroom, short-term rainfall, incoming roof runoff, and the volume reserved for reuse. For each scenario, it aims to reduce drainage stress while retaining valuable water.

### The flow

```mermaid
flowchart TD
    R[Rainfall time series] --> C[Roof catchments]
    C --> T[Distributed tanks]
    T --> V[Controlled outlets]
    V --> D[Drainage network]
    B[Roads and other roofs] --> D
    T -->|Unavoidable spill| D
    D --> J[Scored upstream junction]
    J --> O[Constriction and outfall]
    J --> F[Junction and network observations]
    O --> F
    M[Roof and map data] --> C
    S[Available storage + reserved water] --> T
    W[River stage and rainfall outlook] --> E[Decision engine]
    E --> V
    T --> U[Water reserved for reuse]
    T --> Q[Recharge option, after site screening]
    F --> E
```

The branches for reuse and recharge are **planning quantities in the first prototype**. Real sites require water-quality checks, physical connections, and approvals.

### The four operating choices

| Choice | What it means | When it makes sense |
|---|---|---|
| **HOLD** | Restrict release so runoff stays in the tank during a critical interval | River/outfall is high, drainage pressure is critical, sufficient tank headroom exists |
| **STAGGER** | Release from selected tanks at different moments | Network capacity varies by time and location; keeping some headroom could reduce later spill |
| **RETAIN** | Preserve collected water for legitimate use | Participating owner has reserved capacity and agreed water-use rules |
| **RECHARGE** | Direct suitable pretreated water to an approved infiltration system | Site, groundwater, soil, water quality, and design checks support infiltration |

**Important nuance:** A controller that simply closes every valve during every storm can cause tanks to fill early and overflow together. Ghost Pond explores **controlled timing**, including selective release during a storm where the receiving drain has capacity. This is a key point supported by the smart-tank literature [5, 6].

---

## 4. Our hypothesis and what would prove it

**Question.** Under which storm timings and starting tank levels does a shared release limit reduce modeled overflow at the junction upstream of the constriction? Can the same policy preserve owner reserves through the storm and its aftermath?

| Case | Water path and policy | What the comparison measures |
|---|---|---|
| A · Existing drainage | Participating roofs bypass the proposed tanks into their original receiving paths. Roads, other roofs and background flows also enter the network. | Reference condition for the proposed installation. |
| B · Passive detention | Give each tank a fixed, head-dependent gravity outlet above its protected reserve and a separate spill path. Select and document a plausible restriction before scoring scenarios. | A versus B measures the physical detention configuration. |
| C · Ghost Pond | Use B’s vessels, outlet hardware, maximum openings, initial fill, reserves and spills. Modulate the outlets with local requests and one shared downstream allowance. | B versus C measures the complete active-control policy. |
| I · Independent active control | Use C’s 30-minute forecast, four-minute drawdown request, outlet conversion, owner reserve and 13 cm shutoff. Each tank grants its own request. | I versus C isolates shared allocation in this model. |

Freeze roof paths, background inflow, weather, stage, numerical settings and the evaluation window across all cases. Start B, I and C with the same volume **in each tank**. Account for A’s different initial system inventory in its own water balance. Keep maximum outlet size identical across B, I and C. Freeze B’s passive setting on a design case and check a second plausible passive restriction in sensitivity testing. Record ties and regressions.

**Primary outcome.** Compare whole-event flooding volume (m³) at the preselected upstream junction in SWMM, alongside minutes above its declared depth threshold. Inspect all other modeled nodes for displaced flooding. In the conceptual engine the primary outcome is volume above assumed drain capacity (m³). Keep distinct metric IDs and labels. Full definitions and eligibility checks are in sections 11 and 14.

**Conservation outcome.** Report volume at rain end, at recovery end, and any shortfall relative to the owner’s reserve. The recharge extension estimates a quantity available for investigation. Evidence for infiltration or aquifer response requires field measurements.

---

## 5. The operating system: hold, store, release, recharge

### Step 1: Observe the storm

The demo offers a low-load storm, a two-peak event and sustained rain. Additional fixtures can exercise a concentrated cloudburst or a custom recorded series. The interface also sets a low, rising, or high downstream river stage.

### Step 2: Understand where rainwater comes from

Roofs become small catchments. Each has an area, runoff coefficient, and destination. Some buildings have a modeled detention tank, sized according to the scenario. Others feed the drainage network directly.

### Step 3: Find useful headroom

A tank with 1,000 L nominal capacity might already contain 400 L. The available headroom is then 600 L, subject to permitted operating levels. The project tracks **total tank volume**, **current stored water**, and **owner-reserved water** separately.

### Step 4: Check the bottleneck

The model represents a narrowing pipe section and an outfall exposed to time-varying downstream water levels. Under high Tukucha stages, the available hydraulic gradient changes. SWMM can represent this kind of backwater behavior [4, 7].

### Step 5: Coordinate releases

The controller schedules the modeled valves, respecting storage limits and downstream conditions. It may choose to hold one tank while allowing another to release into a less constrained period. Its goal is to spread outgoing flows more safely through time.

### Step 6: Preserve valuable water

Water reserved for reuse remains protected by an owner-defined minimum storage setting. Where a real system eventually includes a separate detention compartment, its capacity can be managed independently of domestic water supply.

### Step 7: Consider recharge

The planning system shows recharge as an option after suitability screening. Real infiltration requires appropriate pretreatment, a safe drainage arrangement, suitable soil and groundwater conditions, and institutional approval.

---

## 6. Who benefits and why they would participate

| Stakeholder | Immediate value | What they would need |
|---|---|---|
| Municipal engineers | Compare low-cost detention scenarios with drainage interventions | Credible maps, model assumptions, reproducible results |
| Schools and campuses | Understand roof water potential and storage choices | Site survey, maintenance plan, permission and cost clarity |
| Offices and public institutions | Explore rainwater capture and network contribution | Tank space, engineering review, operating ownership |
| Neighborhood residents | Potential reduction in nuisance waterlogging | Trust, water-use protection, demonstrated safety |
| Recharge planners | Screen candidate sites for additional investigation | Soil/geology/water-quality data and expert review |
| Researchers and student teams | Reproducible local stormwater experiments | Open model inputs, versioned scenarios, validation plan |

### Evidence for an institutional pilot

SmartPaani reports rainwater harvesting installations at 20 public schools in Kathmandu Valley. This supports the choice of a campus facilities team as a potential partner. Spare detention volume at Maitighar remains an open question. South East Water describes forecast-responsive rainwater release at its Aquarevo development in Australia. That operating precedent supports the hardware concept. Ghost Pond’s proposed allocation at a river-constrained junction needs its own test. [SmartPaani school installations](https://smartpaani.com/the-potential-of-rainwater-harvesting-in-urban-schools/) · [South East Water Aquarevo](https://southeastwater.com.au/faults-and-works/works/projects/aquarevo/welcome-to-aquarevo/project/)

### Why institutions first?

A pilot serving a handful of large institutions can simplify permissions and maintenance arrangements compared with individually enrolling hundreds of households. Sites around Maitighar, including public or educational buildings, are **candidates for assessment**. Their usable roofs, available storage, ownership permissions, and actual hydraulic connections require verification.

### Participation principle

**Water ownership and safety come first.** Start with dedicated stormwater space or voluntarily contributed surplus storage. Keep domestic supply reserved, allow an owner to opt out, and make the chosen rules understandable.

---

## 7. Scope and product requirements

### 7.1 Saturday deliverable

- One offline screen with three representative roof groups, one junction immediately upstream of a constriction, one receiving outfall, and a separate contribution from roads and nonparticipating roofs.
- A/B/C on one set of scenario inputs. Include I in the engineering results and on demand in the interface. Publish the actual engine, input provenance, reserve, settings, outcomes and warnings with each comparison.
- A two-peak storm, a sustained high-stage storm and a low-load control. Let a judge change starting fill and stage timing, rerun, and inspect one allocation decision and its consequence.
- A retained-water figure and one field-pilot decision. Keep recharge screening, detailed mapping and forecast optimization as extensions after the comparison works.

### 7.2 Implementation priority

The generator in `hydraulics/generate.py` advances SWMM every two seconds and updates the simulated valves every minute. Each roof group uses its projected footprint area. Both active policies see the same 30-minute synthetic rain forecast and aim to clear forecast excess in four minutes. Ghost Pond starts from the tanks’ current combined discharge and adjusts the shared allowance against junction head. Below the approach pipe’s crown, it targets 15 cm of freeboard. At the crown, it targets 18 cm and projects positive head rise forward by 15 seconds. The same 8 m² effective area converts head error to a one-minute correction. The 13 cm hard shutoff and owner reserves apply in both cases. SWMM resolves transient backwater and actual orifice discharge.

The shared allocator admits the full request when the combined demand from tanks other than the largest requester is at most 1 L/s. Immediately after a shutoff, it restores an allowance of at least 95% of current requests if the head has fallen by at least 1 cm in one minute and the constriction is carrying more water out than the junction is receiving. Both rules apply only below the hard shutoff. They use current hydraulic state and have no input for the scenario identifier or forecast lag.

The 900 mm approach, 600 mm constriction and 900 mm tail use assumed lengths of 130, 190 and 190 m and a common Manning roughness of 0.013. Assumed invert levels are 0.72, 0.55, 0.26 and 0.05 m in a local datum. The outfall uses a time series and permits reverse flow. The three tank outlets and spill weirs have flap gates. The 2.9 ha background subcatchment, tank geometry, junction rim and site connections are assumptions. The outfall marker is at the mapped Tukucha culvert transition and represents an illustrative outfall position.

**Rebuild the offline assets.** Install the pinned packages in `hydraulics/requirements.txt`. For the map, run `python hydraulics/footprints.py PATH_TO_OSM_XML` with the [OpenStreetMap API extract](https://api.openstreetmap.org/api/0.6/map?bbox=85.3140,27.6845,85.3290,27.7010) fetched for this version on 24 November 2026. The script projects polygons to EPSG:32645 and unions roof footprints within two mapped campus boundaries, plus the Trade Tower building polygon. The bundled `maitighar.js` preserves OSM way IDs and projected geometry under ODbL. Then run `python hydraulics/generate.py` and `node --test model.test.js`. The generator writes the replay archive and the coordinated reference INP and solver report. The INP defines geometry and forcing. Run the generator to apply the external control policy and reproduce the reported results.

### 7.3 Later capabilities

Surveyed topology, calibration, site-specific costs, owner agreements and measured trials enable operational decisions. A future operator would separately commission local hardware, manual override and independent overflow protection. The presentation app has simulation inputs and file outputs only.

---

## 8. Data: available, missing, and assumed

| Dataset | Planned source | Status and caveats |
|---|---|---|
| Building polygons | OpenStreetMap / Overpass or Geofabrik [8] | Source data where available; completeness and geometry need inspection |
| Roof area | Computed from projected building footprints | Approximation; confirm with site drawings or survey for deployment |
| Drainage alignments | Public reporting + hypothetical model layout | **Scenario representation** until survey drawings are obtained |
| Pipe narrowing | Reported 900-to-600 mm section near Maitighar [1] | Reported local feature; precise location, section type, and invert elevations need verification |
| Tukucha boundary stage | Adjustable synthetic time series | A scenario parameter until official water-level observations are obtained |
| Rainfall | Synthetic hyetographs; DHM records if authorized [9] | Event shape materially affects peak results |
| Rainfall satellite context | NASA GPM IMERG [10] | Around 0.1° / 30 minutes, useful regional context; too coarse alone for street-scale storm peaks |
| Tank capacities | User-defined scenarios | **Hypothetical** until inventories and permissions exist |
| Initial tank fill | User-defined scenario | Reflects available headroom, never assumed empty by default |
| Soil and groundwater | Published reports, later site tests | Recharge suitability remains conditional |
| Tank/valve prices | Supplier quotes during a later feasibility study | Deployment cost requires local procurement evidence |

### Data pipeline

1. Choose a small map boundary around the target problem.
2. Retrieve building polygons and clip to that boundary.
3. Transform latitude/longitude geometry to an appropriate **meter-based projected CRS** before calculating areas.
4. Create a reviewable table of roof IDs, footprint areas, and source tags.
5. Group roofs into a manageable number of hydraulic subcatchments.
6. Assign each catchment an explicitly hypothetical flow path or a surveyed connection if available.
7. Save all assumptions in a versioned `scenario.json`.
8. Label every data field as **observed**, **reported**, **estimated**, or **hypothetical**.

### Building footprint rule

An OSM building footprint gives a practical first approximation. A projected area can support a roof-catchment scenario. It says little about usable downspouts, structural suitability, tank availability, or the drainage outlet receiving that particular roof's water.

### Illustrative input fragment

```json
{
  "scenario_id": "maitighar-demo-01",
  "model_status": "illustrative",
  "catchment": {"name": "Maitighar representative catchment", "area_m2": 55000},
  "rainfall": {
    "source": "synthetic",
    "interval_minutes": 5,
    "depths_mm": [0, 1, 4, 9, 8, 5, 2, 1, 0]
  },
  "river_stage": {
    "source": "synthetic",
    "unit": "m_above_model_datum",
    "values": [0.8, 0.85, 1.1, 1.4, 1.7, 1.8, 1.55, 1.2, 0.9]
  },
  "tanks": [
    {"id": "T01", "roof_area_m2": 220, "runoff_coefficient": 0.9,
     "capacity_l": 2000, "initial_volume_l": 600,
     "owner_reserve_l": 400, "control_enabled": true},
    {"id": "T02", "roof_area_m2": 180, "runoff_coefficient": 0.9,
     "capacity_l": 1500, "initial_volume_l": 450,
     "owner_reserve_l": 300, "control_enabled": true}
  ],
  "network": {"source": "hypothetical", "downstream_stage_mode": "timeseries"}
}
```

This fragment illustrates field names and units. A runnable fixture additionally requires the clocks, third roof group, asset links, background catchment and recovery inputs in section 11. Values above are **illustrative**. The river-stage values use an internal model datum and represent a scenario, rather than measured Tukucha elevations. Sample rainfall depths total 30 mm.

### Mapping attribution

Where OSM is used, display **© OpenStreetMap contributors** visibly and provide the ODbL attribution link. Honor tile-server usage requirements and prepare offline demo assets lawfully [11].

---

## 9. Engineering model and mathematics

### 9.1 Water volume falling on roofs

For one roof:

```text
Gross roof rainfall volume (m³) = Roof area (m²) × Rainfall depth (mm) / 1000
Estimated roof runoff (m³)    = Gross volume × Runoff coefficient
```

Example for 250 identical roofs, each 100 m², under a 30 mm storm:

```text
Gross rooftop rainfall = 250 × 100 × 30 / 1000 = 750 m³
At runoff coefficient 0.90: estimated roof runoff = 675 m³
Tank capacity at 800 L each = 250 × 0.8 = 200 m³
Maximum instantaneous headroom, if every tank starts empty = 200 m³
Nominal capacity / roof runoff = 200 / 675 = 29.6%
```

**29.6% is a capacity ratio, not an expected percentage reduction in neighborhood flooding.** The surrounding roads, other roofs, drainage behavior, rainfall timing, and existing stored water all affect results.

A more realistic sensitivity comparison:

| Assumption | Aggregate available headroom | Headroom / 675 m³ rooftop runoff |
|---|---:|---:|
| Every 800 L tank empty | 200 m³ | 29.6% |
| Tanks 50% full | 100 m³ | 14.8% |
| Tanks 75% full | 50 m³ | 7.4% |

**Put that scale against a drain.** An illustrative excess inflow of 100 L/s for 15 minutes gives 0.100 × 900 = **90 m³**. The half-full tanks in this example offer **100 m³** of space. They could influence a bottleneck of that scale only to the extent that connected roofs supply runoff during the relevant interval and it can reach the tanks. Both numbers are illustrative. In the prototype, compute the actual overlap from the time series.

A roof can generate additional water after the tank fills. Controlled release during a storm can create renewed headroom, depending on the downstream conditions and the selected safety constraints.

### 9.2 Discrete tank mass balance

For tank `i` at time step `t`:

```text
S_i(t+1) = S_i(t) + I_i(t) - D_i(t) - U_i(t) - G_i(t) - Spill_i(t)
```

Storage is sampled in m³ at each step boundary. The other terms are volumes transferred during that step, in m³:

- `S`: water in the tank.
- `I`: captured roof runoff.
- `D`: controlled discharge to a suitable outlet.
- `U`: water taken for legitimate reuse.
- `G`: water delivered to a modeled **approved** infiltration facility.
- `Spill`: overflow when safe usable capacity is exceeded.

Constraints:

```text
0 <= S_i(t) <= Capacity_i
0 <= D_i(t) <= Outlet_capacity_i × Δt
Discretionary withdrawals <= max(0, available stored water - owner reserve)
G_i(t) <= Approved_infiltration_capacity_i × Δt
```

If a tank starts below its owner target, accept the initial shortfall and suspend discretionary withdrawals while it refills. Report inherited shortfall separately from any controller-caused depletion. Reconcile mass flow at every step. Overflow enters the modeled receiving path, according to the scenario's physical connections.

### 9.3 Flow vs. volume

- **m³** is a volume.
- **m³/s** is a rate of flow.
- **mm** is a rainfall depth over an area.
- **L** is a tank volume; `1000 L = 1 m³`.

The flood problem often depends heavily on **when** runoff arrives. Two scenarios can generate the same rainfall volume and very different peak flows.

### 9.4 Drainage hydraulic model

The implemented model uses EPA SWMM 5.2.4 with **dynamic-wave** routing, a modeled pipe constriction, roof subcatchments, tank storage nodes, outlet links, and a **time-series outfall stage** representing the downstream Tukucha boundary [4, 7].

Modeling checklist:

- [ ] Represent the bottleneck as a conduit with documented/assumed geometry and a suitable cross-section.
- [ ] Place tank storage upstream of the discharge connection.
- [ ] Model controlled outlets with orifices or other SWMM-supported regulated links.
- [ ] Set downstream outfall stage with a `TIMESERIES` boundary.
- [ ] Declare maximum junction depth and surcharge settings. Use external flooding with ponding disabled at the scoring junction for the initial comparison.
- [ ] Check continuity, flooding summaries, node head, control action, and routing stability.
- [ ] Record pipe dimensions and elevations in a transparent assumptions file.

**Engineering caveat:** In real drainage systems, a larger river stage can produce backwater, surcharge, and sometimes reverse flow depending on the hydraulic configuration. The causal connection needs a calibrated network with accurate outlet elevations. A slider alone demonstrates a modeled possibility.

### 9.5 Modeling street inundation

A SWMM node-flooding volume is a valuable engineering output. The depth of water across an actual road needs surveyed surface elevations, surface flow paths, and suitable inundation modeling. For the hackathon, show **schematic road waterlogging** or **model-node flooding** with honest labels.

---

## 10. Control logic and optimization

### The decision made at each control tick

The controller receives tank levels, last realized outlet flows, river stage, and the forecast issued by that time. SWMM also supplies junction depth. The conceptual engine uses the previous interval’s junction excess as its overload signal and does not synthesize depth. The scenario runner separately owns the future weather used to drive the engine. A forecast record has an issue time, valid times and expiry. The controller can use a declared persistence forecast when a rain forecast expires. A missing or stale critical level invalidates discretionary release in the simulation. Continue routing inflow and spills and mark the interval degraded.

**1. Request.** For each tank, estimate incoming roof volume over the forecast horizon and the empty space before spill. Convert the positive difference into a requested rate over a declared drawdown interval. Limit that rate by the outlet’s attainable flow and the withdrawable volume above reserve per decision interval. Include an explicit normal drawdown target for the recovery phase. Exclude owner-protected volume from drawdown. During critical downstream conditions the simulation requests zero discretionary release. Use separate entry and exit thresholds for the available critical signals to prevent rapid cycling. I and C compute identical local requests for identical observed states.

**2. Budget.** The demonstration network has one receiving junction. Define a documented stage-dependent estimate of admissible inflow there. Deduct the expected **uncontrolled** arrivals (roads, other roofs, unavoidable tank spill and any modeled dry-weather inflow), previously committed releases still in transit, and an explicit uncertainty margin. Floor the remaining allowance at zero. Count each flow once. In the conceptual engine the stage-to-capacity curve is an input assumption. In SWMM it is a separate controller estimate tested against routed results. A measured outfall flow alone does not identify spare capacity.

For a buildable first policy, interpolate a monotone, nonincreasing service-rate curve between declared stage knots and clamp at the endpoints. If the depth or stage latch is critical, the discretionary allowance is zero. Calculate uncontrolled arrival estimates from current observations and the issued forecast. A test using a deliberately biased service curve should report the resulting overrun. A perfectly matched controller and conceptual drain is an idealized case and should be labeled as such.

**3. Allocate.** Use rates in m³/s and a fixed control interval in seconds. Under a constant forecast inflow approximation, predicted time to spill is free space divided by positive forecast inflow, with infinity for zero inflow. For a time-varying forecast, find the first cumulative inflow that fills available space. Reserve capacity in the interval when a release is expected to **arrive**. For the first scenario give all three paths the same documented delay, or use an explicit delay in whole control intervals per path. Prioritize tanks by predicted time to spill, with elapsed time since last grant and stable tank ID breaking ties. Grant the smaller of the local request and the remaining arrival allowance. Decrement the allowance before considering the next tank. Carry outstanding commitments forward once. Record request, arrival interval, budget before and after, grant, and reason for holding. If travel times span multiple intervals, reserve the corresponding shares in each arrival interval before enabling that topology.

**Worked decision.** A hypothetical arrival interval has 6 L/s available after background flow, commitments and margin. T01 requests 5 L/s and is closest to spilling. T02 requests 4 L/s. T03 requests zero. C grants 5, 1 and 0 L/s. I requests the full 9 L/s collectively. At a 60-second tick, the C grants authorize up to 0.36 m³. These are commanded flows. The next step records what actually moved and whether junction conditions improved. This fixture tests allocation without presupposing an improvement in the storm outcome.

The following executable acceptance example uses litres per second for readability. Its inputs are already validated, locally bounded requests in priority order for a single arrival interval. It also checks how a later committed arrival reduces the budget available to new requests.

```python
from math import isclose


def allocate_slot(requests_lps, service_lps, background_lps, committed_lps, margin_lps):
    remaining_lps = max(0, service_lps - background_lps - committed_lps - margin_lps)
    grants_lps = {}
    for tank_id, request_lps in requests_lps:
        grant_lps = min(request_lps, remaining_lps)
        grants_lps[tank_id] = grant_lps
        remaining_lps -= grant_lps
    return grants_lps


requests = [("T01", 5), ("T02", 4), ("T03", 0)]
grants = allocate_slot(requests, service_lps=12, background_lps=5,
                       committed_lps=0, margin_lps=1)
assert grants == {"T01": 5, "T02": 1, "T03": 0}
assert isclose(sum(grants.values()) * 60 / 1000, 0.36)
assert allocate_slot(requests, 12, 5, 4, 1) == {"T01": 2, "T02": 0, "T03": 0}
assert sum(allocate_slot(requests, 4, 5, 0, 1).values()) == 0
```

**4. Apply and reconcile.** In the conceptual model the grant limits discharge volume. In SWMM convert the grant to a bounded outlet opening using the modeled outlet rating and current head difference. An opening fraction is dimensionless. It cannot be used as a flow rate. Apply physical bounds, configured actuation delay and any opening slew limit. Account for residual discharge from a stuck or slowly closing outlet in the committed allowance before allocating new openings. At every routing step log applied setting, signed actual link flow, spill and node depth. Reconcile measured versus predicted arrival, flag an allowance overrun, and reduce subsequent discretionary grants if conditions deteriorate. The commanded budget is a controller invariant. The physical response, including unavoidable overflow, is an outcome to measure. PySWMM exposes the target setting. Verify command-to-flow timing on the pinned engine with a single-outlet step test, including any configured actuation delay. [PySWMM regulated link API](https://pyswmm.github.io/pyswmm/reference/api/api/pyswmm.links.Link.target_setting.html)

**5. Recover.** Continue the same routing after the last rainfall pulse. Draw down the agreed detention band only when the receiving path permits it. Measure delayed overflow and the space available for the next storm. If the river stays high through the declared horizon, publish the remaining storage and flag incomplete recovery. Never infer an eventual benefit from an unfinished drain-down.

### Future optimization

Use the rule-based allocator as a reproducible benchmark. A later look-ahead controller can minimize junction overflow across an ensemble of forecasts subject to the same reserve, actuation and receiving constraints. Evaluate on storms held out from tuning, with movement of risk to neighboring nodes and loss of reusable water as explicit rejection criteria. Adopt the added complexity only where its measured improvement warrants operating cost.

---

## 11. Technical architecture and code structure

### Deployment and boundaries for the post-demo system

Use one local Python application, a Streamlit interface, Plotly charts and a separate simulation worker process. Use local GeoJSON or a schematic for the map. A scenario is small enough to run cases sequentially. Each case gets a fresh engine instance and private scratch directory. Close the instance before the next case. This prevents solver state, SWMM report files and UI reruns from leaking across cases. A simulation crash should leave the presenter’s last complete comparison available.

```mermaid
flowchart LR
    UI[Offline controls and map] --> V[Validate and freeze scenario]
    V --> R[Comparison runner]
    R --> E[Selected engine and case]
    E -->|Timestamped observations| P[Policy and shared allocator]
    P -->|Requests and grants| E
    E --> L[Actual flows and water ledger]
    L --> Q[Metrics and quality checks]
    Q --> A[Atomic comparison bundle]
    A --> UI
```

| Proposed module | Owns | Interface and failure behavior |
|---|---|---|
| `schema.py` and versioned fixtures | Units, provenance, graph references, time coverage, boundary conditions | Return a frozen scenario or field-specific validation errors. Reject nonfinite data, duplicate IDs, unknown destinations, overlapping roof areas and incompatible datums. |
| `runner.py` | Deriving A/B/I/C, initializing state, snapshot identity, timeout and cancellation | Run one engine per comparison. Discard incomplete batches from the results view. Preserve diagnostic files under the failed attempt. |
| `controller.py` | Local requests, shared arrival budgets, reserve protection, recovery | Pure decision from the observable snapshot, forecast and explicit prior policy state. No file access, UI state, solver calls or future event samples. |
| `swmm_runner.py` and `conceptual.py` | Engine-specific runoff, actuators, transport and observations | Expose reset, observe, advance and finalize operations. Only one engine computes runoff and spill in any case. Emit capabilities, units and actual flows. |
| `metrics.py` | Water accounts, outcome calculation, comparison eligibility | Recompute scores from case records with asset IDs and windows. Emit unsupported metrics as unavailable. A failed quality check stays attached to the result. |
| `app.py` and `plots.py` | Scenario controls, map, access to results and replay | Show identical axes, engine name, source status and run identity. Mark unsaved slider changes. Clear stale claims when displayed inputs differ from the completed run. |

### Input contract and clocks

Every runnable scenario specifies schema version, engine settings, declared metric node and threshold, roof and road areas, contributing fractions, runoff representation, tank capacity and fill, reserve, outlet rating, spill destination, travel delay, control parameters, and source status per asset. Declare initial junction and conduit state, background inflow, and stage relative to the same datum as the invert elevations. Record which field values are observed, reported, estimated or hypothetical. Resolve graph references before a run. Permit only the model’s declared paths to discharge, including any emergency spill or external loss.

Use elapsed seconds from an explicit zoned start. Display Nepal time for observed series. Rainfall is interval depth in mm over half-open intervals; preserve the depth sum on resampling. Stage is an elevation in metres with declared interpolation between timestamped points. Forecasts have their own issue clock. Require boundary coverage through the common recovery end. Reject unsorted or ambiguous timestamps, gaps without a declared treatment, negative rainfall, reserves or starting fill outside tank capacity, and missing routing endpoints. A tank may start below its reserve target. One copy of each roof area contributes to runoff. A roof group represents a shared vessel or hydraulically equivalent tanks with proportional inflow, outlet area, capacity and fill. Otherwise simulate tanks separately and group them only for display. Aggregating unequal tanks into one large vessel can conceal local spill.

The control interval, hydraulic routing step, observation interval and chart interval are distinct. Apply a decision only after its inputs are available. Integrate volumes and threshold durations at solver resolution or use verified engine totals. Decimate only for display. Use a fixed, common start and end for scoring every case. Report rain-end state and terminal state separately. Extend **all** cases together when testing a longer recovery horizon.

### Engine contracts

**Hydraulic route.** Use SWMM dynamic-wave routing with separate roof and background subcatchments, storage depth–area relations, explicit overflow paths, regulated outlet links, and a time-series outfall stage. Model the documented or assumed flap-gate condition explicitly. Use the same network settings in every case except the declared tank bypass for A. For the initial experiment disable surface ponding at the scoring junction and record its externally lost flooding volume. A later ponding or surface-routing configuration requires a separately named result with an explicit re-entry ledger. Node depth can support minutes above a threshold. A surveyed road inundation depth requires surface topography and a calibrated surface model. [EPA SWMM and manuals](https://www.epa.gov/water-research/storm-water-management-model-swmm)

**Conceptual route.** Use a discrete tank balance, explicit travel queues and a stage-dependent drain service rate. At each step add roof inflow, apply allowed withdrawals once, cap storage and send excess to its declared spill path. Route actual outlet, spill and background contributions to the junction. For the first version assume zero transient junction storage. Pass the lesser of arrived flow and service capacity. Export the residual volume to the explicit excess ledger. This measures **volume above assumed drain capacity**. It supplies neither node depth nor hydraulic backwater. Include water left in transit at the horizon. In both engines keep infiltration and owner consumption at zero in the scored demo, so retained water is directly interpretable.

### Run records, replay and delivery for the post-demo system

Each comparison carries a digest of the canonical inputs, fixture and model bytes, engine and dependency versions, policy revision, metric definition and seed if used. Store case manifests with the allowed differences. Store interval values as typed records with case, asset ID, timestamp, timestep, variable and SI unit. Preserve flags for missing observations, degraded control, spill, solver warnings and numerical checks. Export a summary CSV, traces, frozen scenario, case settings, engine report and provenance together. Include signed absolute differences, baseline values and the whole evaluation window.

Write into a temporary run directory and publish the complete bundle by atomic rename on the same filesystem only after all requested cases finish and validate. A retry gets fresh scratch space. Competing identical requests may reuse a verified complete bundle with the same digest. Failures return an error plus logs. Switching engine starts a new comparison and changes the chart labels. A verified saved run is labeled **recorded replay** and displays its original settings, regardless of current slider positions.

The planned repository has `app.py` at the root, the modules above under `ghostpond/`, synthetic time series and the provenance ledger under `data/`, the SWMM input under `models/`, fixtures and regression tests under `tests/`, and completed bundles under `outputs/`. Pin the exact working environment after a clean installation test on the presentation laptop. Rehearse the local launch using `python -m streamlit run app.py`, the test run using `python -m pytest -q`, and a cold start with Wi-Fi disabled. Package the offline map, attribution, assets and reference run together.

---

## 12. The hackathon demo

**Opening view.** Title the screen **Ghost Pond · Maitighar storm simulation**. Draw campus, school and office roof groups feeding tanks, the shared drain and the Tukucha. Mark the reported narrowing on the schematic. Put three aligned event markers on the timeline: first downpour, river rise and second downpour. Use fixed chart scales across cases and text labels alongside color.

**What appears first.** Show one overlay for ordinary drainage, passive tanks and Ghost Pond, labeled **Water above modeled drain capacity (m³)**. Show **Water retained for hosts (L)** beside it. Put independent active control behind **Compare independent tanks**. Put assumptions, weather provenance, engine settings and conservation checks in **Engineering details**. Label a saved run **Replay** and retain its original settings.

**What a click reveals.** Scrubbing selects a recorded decision. Display its minute and stage trend, the remaining release allowance, and one row per host. In the section 10 worked example, the campus requests 5 L/s and receives 5, the school requests 4 and receives 1, and the office requests zero and holds. At 1 L/s the school is still releasing. Display requested, granted and actual discharge separately. Show the junction outcome from the routed trace. A 6 L/s grant limit alone says nothing about overflow from roads or full tanks.

**Matched reference.** At minute 56, Thapathali requests 63.15 L/s and receives a 54.83 L/s grant. St. Xavier’s and Trade Tower hold. The head-trend correction gives the rising junction more room. Both active cases have the same local release rule and 24.9 m³ of protected owner reserves.

| Reference policy | Junction flooding at 2 s | Junction flooding at 1 s |
|---|---:|---:|
| Ordinary drainage | 47.05 m³ | 46.42 m³ |
| Passive tanks | 29.03 m³ | 28.65 m³ |
| Matched independent control | 6.58 m³ | 6.32 m³ |
| Previous shared allocator | 6.38 m³ | 6.20 m³ |
| Revised shared allocator | 6.43 m³ | 6.29 m³ |

**Forecast lag test.** Each table row sums the same 27 scenarios. Win, tie and loss are against matched independent control, using a 0.05 m³ tie band at the scored junction. Both controllers see the same shifted forecast in each run. Actual rainfall, river stage, fill, geometry and tank constraints stay fixed. The previous allocator in the table is the head-trend controller without the two reopening and allocation rules described above.

| SWMM routing step | Forecast lag | Independent | Previous shared | Revised shared | Win / tie / loss |
|---|---:|---:|---:|---:|---:|
| 2 s | 0 min | 256.76 m³ | 255.73 m³ | 255.45 m³ | 6 / 21 / 0 |
| 2 s | 2 min | 257.10 m³ | 255.02 m³ | 255.02 m³ | 10 / 17 / 0 |
| 2 s | 4 min | 266.02 m³ | 266.54 m³ | 264.39 m³ | 9 / 18 / 0 |
| 1 s | 0 min | 253.83 m³ | 253.18 m³ | 252.97 m³ | 8 / 19 / 0 |
| 1 s | 2 min | 254.74 m³ | 253.38 m³ | 253.38 m³ | 10 / 17 / 0 |
| 1 s | 4 min | 263.30 m³ | 264.60 m³ | 262.38 m³ | 5 / 22 / 0 |

During sustained rain with the river rising 12 minutes late, the former controller missed a short release window after the shutoff cleared. Its allowance started from zero valve discharge even as the junction drained. At 48% starting fill and a four-minute forecast lag, the revised controller changes junction flooding from 11.70 to 10.98 m³ at two seconds. Matched independent control gives 11.06 m³. The largest additional flooding at other modeled junctions was 0.022 m³ in the one-second checks and zero at two seconds.

The settings were evaluated on the fixed grid, so this is a simulation benchmark on those inputs. The coordination gains remain under 1% in the grid totals. The browser shows the full traces at the reference two-minute lag and scenario-specific flooding totals at all three lags under **Engineering details**. Each CSV contains all 81 scenario-and-lag rows. [Two-second benchmark](hydraulics/benchmark.csv) · [One-second benchmark](hydraulics/benchmark-1s.csv)

**Performance budget.** Target under one second for the four-case computation on the presentation laptop. Time 20 runs of the complete fixture and record the 95th percentile. Check slider-to-redraw time separately in the UI. Use an explicit Run action for storm changes and keep scrubbing local to the completed result. Rehearse a cold start offline. Keep a known-good run for immediate replay.

---

## 13. Delivery plan for Saturday

**Presentation target: Saturday, 28 November 2026, Sunway College Kathmandu, Maitidevi.** The public event listing describes a day-long sprint with a live pitch. The linked registration form describes an in-person prototype hackathon and gives the same date in its body. Its title says 2027. Neither source establishes the eligibility of prewritten implementation code. The team’s planning target is a rehearsed demonstration by Friday, with the permitted components and their dates recorded for submission. Any contestant-specific rules govern what can be submitted. [KCAW event details](https://www.kathmanduclimateactionweek.org/news) · [Organizer registration form](https://forms.gle/e7n3zs8kZiYqP9HB9)

| Nepal date | Work target | Evidence to leave the day with |
|---|---|---|
| Tue 24 Nov | Freeze one network, score location, input contract, scoring window, scenarios and passive outlet. Inspect the contestant brief and identify reusable assets. | Versioned assumptions, labeled schematic, hand-checkable tank and grant fixture. |
| Wed 25 Nov | Finish the conceptual engine and the physical and passive cases. | Roof, road and spill flows reach the right junction. A dry case and a hand-computed wet case close the water balance. |
| Thu 26 Nov | Add independent and coordinated control. Wire the schematic, decision card and result overlay to the same traces. | All four cases run offline. Verify one decision by hand, check the second peak and score through recovery. |
| Fri 27 Nov | Freeze fixtures. Benchmark the four-case run, test a cold start, rehearse the spoken script and vary starting fill live. | Recorded timings, reproducible comparison, saved replay and a pitch rehearsed on the presentation laptop. |
| Sat 28 Nov | Participate in the sprint and present the supported evidence. | Run the frozen comparison or labeled replay. Keep any event-day changes in a separately identified revision. |

**If contestant instructions reserve implementation for Saturday**, use the preceding days for the allowed research, hand calculations, model specification and rehearsal. On site, prioritize one working A/B/C comparison, a shared-budget trace, an adverse scenario and an offline result. Add the I diagnostic before making a coordination-specific claim. The conceptual engine has the fewest integration dependencies for that path.

For a two-person team, assign one person the model, controller and water ledger, and the other the fixtures, interface, replay and pitch. Each should reproduce one result from the other’s artifacts. For a larger team, give an independent reviewer ownership of comparison fairness and the acceptance matrix.

---

## 14. Testing, evaluation, and success criteria

### Water balance and scoring

For each case independently, reconcile initial water in the modeled system plus external inputs with final water, net exported water and explicitly modeled losses. Internal transfers between roofs, tanks, queue, drain and outfall cancel. Include tank, conduit, node and in-transit inventory as applicable. Count reverse boundary inflow with its correct sign. Count a spill as external only if its destination actually leaves the system. In SWMM audit both the hydrology and flow-routing continuity reports and account for outfalls, flooding and storage. Preserve the solver’s diagnostics and input files.

| Metric | Calculation and interpretation |
|---|---|
| Critical-junction flooding, SWMM | External flooding volume at the predeclared node over the entire scoring window. Use its flooding summary or integrate its flooding rate with actual timesteps and reconcile the totals. Use minutes above a declared node depth as the companion metric. |
| Excess volume, conceptual | Sum positive arrivals above the declared service capacity multiplied by each interval’s duration. Show minutes with excess as the companion metric. |
| Comparison | Report baseline minus intervention in m³. Positive means less modeled overflow or excess. Show percentage only for a baseline above the declared numerical reporting floor. Report absolute quantities for zero or tiny baselines. |
| Consequences elsewhere | Record flooding at other junctions, tank spill destination and volume, late secondary peaks, owner reserve breaches, final headroom and unfinished recovery. A local improvement with larger network flooding is a trade-off to display. |
| Explanatory traces | Outfall discharge, peak arriving flow, tank level, commanded and realized release and number of valve setting changes. A lower outfall peak can also occur when drainage is obstructed. |

### Acceptance checks before publishing a result

**Saturday scope.** Run the analytic, conservation, fairness, recovery and offline-interaction checks for the conceptual engine. Repeat one case at finer resolution by hand or with a small script. Record baseline and refined results. SWMM-specific criteria, fault-injection automation, replay digests, concurrent publishing and actuator tests belong to their respective later implementation stages.

These are proposed engineering gates for the **illustrative demo**. Record the chosen limits in the frozen run manifest before scoring scenarios. Display a run that misses a gate as diagnostic, without a headline benefit.

- **Analytic fixtures.** With zero initial water, zero rain and zero other inflow, every water volume stays zero. A 100 m² roof receiving 10 mm with coefficient 0.9 produces 0.9 m³ in the coefficient-based model. An initially empty 0.5 m³ tank with a closed outlet stores 0.5 m³ and spills 0.4 m³. A constant excess of 0.1 m³/s over 900 s gives 90 m³.
- **Conservation.** For the conceptual engine, proposed absolute residual limit per case is `max(0.000001 m³, 0.000001 × total available water)` with total available water in m³. Also inspect per-step and per-asset residuals so offsetting errors cannot hide. For SWMM target absolute reported runoff and routing continuity errors ≤1% each for wet runs. Inspect absolute volumes for dry or near-zero denominators. Reject nonfinite states, fatal errors and unexplained hydraulic warnings. A closed ledger establishes numerical consistency only.
- **Step sensitivity.** Halve the maximum routing timestep while holding control cadence, forcing and scoring window fixed. For the conceptual engine refine transport substeps while retaining the same physical delays. Compare every scored case. Proposed demo tolerance for the primary volume is the larger of 0.1 m³ and 5% of the finer-run volume. Treat improvements of the same order as numerical variation as unresolved. Repeat with a longer recovery window to detect displaced overflow.
- **Allocation and flow paths.** Verify the 6 L/s shared allocation fixture, multiple tanks competing for the same arrival slot, a release arriving after a later command, unavoidable spill during a hold, and residual discharge from an outlet closing slowly. Confirm grants respect the available discretionary budget and that the engine routes actual flows. Log an observed overrun as a failure of the estimate, including the interval and amount.
- **Fairness and causality.** Diff case manifests against the allowed differences in section 4. Feed the controller identical observation and forecast histories followed by different future weather. Decisions before the divergence must match. Test fixed tie-breaking and case-order independence. Verify reserves remain protected at full, empty and initially below-target fill. Reject mismatched horizons, engines or score locations.
- **Operations.** Interrupt a batch, retry it, change a slider while a run is pending, corrupt a replay input, and restart offline. No partial or mismatched results may be labeled current. Validate replay digest and assets. Confirm map attribution, legible units, table alternatives to color and a readable degraded-state message on the actual presentation display.

### Scenario matrix

| Scenario | What it can reveal |
|---|---|
| Light rain, low stage | With plenty of drain capacity, the system may have no overflow to avoid. Test the zero-baseline display. |
| Short cloudburst at low and high stage | Changing the receiving boundary alone can change drainage response. Verify the same roof runoff and compare the junction traces. |
| Two rain peaks with a river rise between them | Test whether earlier release leaves space for the second peak, and whether it reaches the junction before the constraint tightens. |
| Long storm, high stage, nearly full tanks | Exercise unavoidable spill, limited leverage and unresolved recovery. |
| Second storm during drawdown | Include both peaks and any intervening release. Determine whether one improvement consumes storage needed for the next event. |
| Early or late river rise, biased rain forecast, stale level | Preserve actual weather for scoring, change only what the controller could know, and log forecast error and conservative operation. |
| Low participation, shifted travel time, more background runoff | Test whether a roof network that looks large on a map has enough influence over the critical junction. |
| Blocked outlet, stuck valve or owner opt-out | Preserve physical spill routing, model the realized opening, log lost authority, and check whether other sites inherit the excess. |

Use the two-peak event as a teaching example. Keep at least one different event and stage timing outside controller tuning. Publish the full scenario table, including ties and adverse effects, with absolute quantities and parameter ranges. An unweighted synthetic scenario collection cannot establish an annual probability or annual financial benefit.

### Frozen-controller holdout

Six synthetic storms defined before evaluation were crossed with six forecast treatments, three initial fills and three river timings. The forecast treatments were exact rain, five minutes early, seven minutes late, rainfall 35% low, rainfall 35% high and a missed peak. The missed-peak treatment removes 90% of the forecast amplitude at the strongest peak, tapering to zero attenuation nine minutes away. Each controller received the identical forecast, while SWMM received identical actual rainfall and river forcing. The model geometry, matched independent policy and shared allocator settings stayed fixed throughout the test. The original storm library and demo archive remain intact. Run `python hydraulics/holdout.py` with the pinned SWMM dependencies to reproduce the 648 paired comparisons. [Fixture and runner](hydraulics/holdout.py) · [All holdout results](hydraulics/holdout.csv)

| Routing step | Scenarios | Independent flooding | Shared flooding | Shared wins / ties / losses |
|---|---:|---:|---:|---:|
| 2 s | 324 | 14,602.39 m³ | 14,747.90 m³ | 13 / 212 / 99 |
| 1 s | 324 | 14,539.00 m³ | 14,700.85 m³ | 14 / 213 / 97 |

The sums weight test cases equally and the outcome counts use the established 0.05 m³ tie band at the scored junction. Five scenarios won at both steps, 200 tied at both, 83 lost at both and 36 changed classification. All six forecast treatments had a net loss at both steps, including exact rainfall. Maximum absolute continuity error was 0.6113%. Both policies finished with the full 24,900 L owner reserve in all runs. The largest additional flooding at another modeled junction was 0.124 m³.

| Storm profile | 2 s wins / ties / losses | Shared minus independent at 2 s | Shared minus independent at 1 s |
|---|---:|---:|---:|
| Early cloudburst | 0 / 54 / 0 | 0.00 m³ | 0.00 m³ |
| Late cloudburst | 10 / 30 / 14 | +7.10 m³ | +16.56 m³ |
| Close doublet | 0 / 54 / 0 | +0.01 m³ | +0.00 m³ |
| Three bursts | 3 / 45 / 6 | +0.01 m³ | +0.76 m³ |
| Rising rain | 0 / 9 / 45 | +97.83 m³ | +107.88 m³ |
| Broad plateau | 0 / 20 / 34 | +40.58 m³ | +36.64 m³ |

**Repeatable win.** In the late cloudburst with a seven-minute-late forecast, 80% initial fill and river timing 12 minutes early, shared control avoided 1.50 m³ at two seconds and 1.41 m³ at one second. In the two-second trace, a reopening at minute 51 discharged while the independent valves remained shut. The shared case incurred 1.03 m³ of flooding that minute, then had 5.88 m³ less water in the tanks at minute 52 and less tank spill over the next two minutes.

**Repeatable loss.** In rising rain with a seven-minute-late forecast, 20% initial fill and river timing 12 minutes early, independent control recorded 0.65 m³ and shared control 6.57 m³ at two seconds. At one second the figures were 0.00 and 6.34 m³. In the two-second trace the shared allowance dropped close to zero during usable release windows, especially minutes 60 and 64. By minute 68 it held 10.74 m³ more in the tanks. Both controllers then closed their outlets and the shared case sent 2.10 m³ more tank spill toward the junction during that minute. Rising rain and broad plateaus account for 95% of the extra flooding summed across the two-second suite.

### Tank-sizing sensitivity

The experiment uses five new synthetic storm profiles, each combined with four forecast treatments, three starting fills, three river timings and two SWMM routing steps. The forecast treatments are exact, six minutes early, nine minutes late and 30% low. Both active controllers receive the same forecast, tank, outlet and initial conditions for each pair. Neither controller was retuned. Both use the original drainage geometry, roof catchments and river profiles. The five storm shapes and the sizing rules were recorded before evaluating them. [Fixture and runner](hydraulics/sizing.py)

| Tank sizing rule | Thapathali | St. Xavier’s | Trade Tower | Total |
|---|---:|---:|---:|---:|
| Current | 36.00 m³ | 29.00 m³ | 22.00 m³ | 87.00 m³ |
| Equal | 29.00 m³ | 29.00 m³ | 29.00 m³ | 87.00 m³ |
| Roof-proportional detention | 53.19 m³ | 19.98 m³ | 13.83 m³ | 87.00 m³ |
| Expand all tanks by 50% | 54.00 m³ | 43.50 m³ | 33.00 m³ | 130.50 m³ |
| Expanded roof-proportional detention | 83.17 m³ | 28.16 m³ | 19.17 m³ | 130.50 m³ |

The roof-proportional layouts allocate capacity above each fixed owner reserve in proportion to roof area. Tanks keep their existing depth to the overflow crest, so capacity changes come from tank plan area. The outlet sill moves to protect the same reserve in litres. Outlet diameters, spill crests and valves are fixed. Starting fill is a percentage of each candidate tank's capacity. At a given fill, same-total layouts start with the same total water and different distributions among sites. Larger layouts start with more water and more available space at the same fill percentage.

| Tank sizing rule | Matched independent, 2 s | Shared, 2 s | Shared savings, 2 s / 1 s | Shared wins / ties / losses, 2 s |
|---|---:|---:|---:|---:|
| Current | 2,832.58 m³ | 2,839.87 m³ | −7.29 / −5.77 m³ | 11 / 157 / 12 |
| Equal | 3,138.40 m³ | 3,141.52 m³ | −3.11 / −0.54 m³ | 11 / 154 / 15 |
| Roof-proportional detention | 2,565.33 m³ | 2,626.81 m³ | −61.48 / −30.57 m³ | 5 / 143 / 32 |
| Expand all tanks by 50% | 1,740.94 m³ | 1,735.78 m³ | +5.17 / +15.22 m³ | 10 / 159 / 11 |
| Expanded roof-proportional detention | 674.86 m³ | 678.74 m³ | −3.87 / −3.45 m³ | 1 / 170 / 9 |

The sums weight test cases equally. Positive savings mean less modeled junction flooding under shared control. Case counts use the established 0.05 m³ tie band. There are 180 paired comparisons per layout per routing step and 1,800 total. At two seconds, moving detention space toward the larger roof saves 267.26 m³ with the existing 87 m³ storage total under independent control. The expanded roof-proportional layout gives the lowest flooding totals at both steps. Increasing capacity carries a different installation cost and footprint. Its feasibility requires site-specific design. [All sizing comparisons](hydraulics/sizing.csv)

The 50% expansion at existing site shares is the only layout with a net coordination gain at both steps. It saves 0.30% and 0.88% at two and one seconds, respectively, against matched independent control. It has seven wins and 11 losses that repeat at both steps. Under the four-burst storm with forecast rainfall 30% low, 80% fill and the river rising 12 minutes early, it saves 1.78 m³ at two seconds and 1.76 m³ at one second. The two-second trace shows shared control releasing in minute 50 while the independent outlets remain closed, then holding as independent releases in minute 51.

The roof-proportional 87 m³ layout illustrates a trade-off in sustained rain. With exact rainfall, 48% fill and the river rising 12 minutes early, shared control holds its outlets in minute 42 while independent valves release. Shared control avoids some junction flooding then, and sends more tank spill into later surcharged minutes. Its whole-event junction flooding is 4.72 m³ higher at two seconds and 4.78 m³ higher at one second.

Across all variants, maximum absolute continuity error is 0.9171%. Both policies finish with the full 24,900 L owner reserve in every run. The largest increase at other modeled junctions is 0.115 m³ under shared control. The original demo, SWMM input and previous benchmark files remain the references for the earlier results. Reproduce this experiment with `python hydraulics/sizing.py` and the pinned dependencies.

### Evidence levels

A hand calculation establishes scale. A balanced conceptual simulation demonstrates a mechanism. A numerically checked SWMM run tests a hydraulic hypothesis under the stated geometry. A calibrated and independently validated local model can support site planning. A measured, engineer-supervised pilot can establish actual operating performance. Saturday’s goal is one of the two simulation levels.

---

## 15. Recharge Kathmandu mode

### Why this is a natural second theme

A tank that collects water during heavy rain may also preserve a resource for later. Ghost Pond can estimate the distribution of captured water among temporary detention, owner reuse, and **potentially approved** infiltration options.

For Saturday, show the water retained and a short screening summary. Any hypothetical allocation for recharge belongs to a separate planning view and contributes zero to the scored drainage comparison.

### The screen before any recharge proposal

A candidate infiltration site must pass technical review covering:

1. Roof type, roof contaminants, and source-water use.
2. First-flush diversion, filtration, and appropriate pretreatment.
3. Soil permeability and subsurface stratigraphy.
4. Seasonal groundwater depth and aquifer vulnerability.
5. Nearby foundations, basements, utilities, wells, and contamination sources.
6. Storage/infiltration rate during prolonged monsoon periods.
7. Relevant local permissions and professional engineering review.
8. Monitoring and maintenance responsibilities.

This plan gives **priority to roof-origin water**, while still requiring treatment and review. Street runoff poses additional contamination risks and is outside the initial recharge proposal.

### Recharge-mode output

- Potential rooftop capture volume for a chosen storm.
- Water held at storm end.
- Water reserved for reuse.
- **Screened potential** recharge capacity at candidate facilities, labeled with the underlying assumptions.
- A list of missing tests and approvals before physical implementation.

### Historic hiti and traditional water systems

The historic ponds and stone-spout systems offer a powerful framing and a research pathway. Their hydraulic connections and groundwater travel times are site-specific. Treat nearby hiti flow as a **long-term research indicator only where hydrogeological linkage has been established**.

### What Recharge mode should avoid claiming

For a hackathon-sized pilot, the defensible output is a **site-screening and water-allocation tool**, rather than an assured increase in groundwater levels. Groundwater response requires field investigation and long-term measurement.

---

## 16. Physical deployment roadmap

### Stage 1: Model-first collaboration

Present the decision-support prototype to hydrologists, municipal engineers, campus facilities teams, and groundwater experts. Identify whether the simulated drainage topology matches reality and which sites merit survey work.

### Stage 2: Drainage and roof survey

Collect accurate roof areas, downspout destinations, tank conditions, street elevations, outlet geometry, river-stage range, and owner permissions. Replace synthetic inputs with verified observations.

**First pilot ask.** Seek one institution willing to trace a downspout, document the actual reserve and usable storage, and allow passive logging across several storms. Seek drainage operator access to monitor the corresponding junction and receiving stage. Estimate how much controllable roof runoff reaches that junction during its critical interval. If the connection or useful headroom is absent, select another site before buying an actuator.

### Stage 3: Instrument a contained test rig

Use a permitted, engineer-reviewed rainwater storage setup with suitable level sensing and controlled discharge. Develop local manual override and safe failure modes. Keep any test water pathway separate from public drinking-water infrastructure.

### Stage 4: Calibrated field pilot

Start with a small number of consenting institutional roofs that genuinely drain into the same relevant catchment. Validate the model with actual rainfall, flow and tank levels. Separate events used to calibrate losses and travel time from events used to validate them. Compare observed and modeled levels, timing, spill onset and water volumes with sensor uncertainty. Run the controller in observation-only mode first and review what it would have commanded. Agree tolerances, stop conditions, water reserve, overflow route and a person with authority to suspend operation before actuated trials. Compare policies under matched or replayed weather with a documented passive counterfactual. Different storms can produce different floods even with identical controls.

### Stage 5: Expand or refocus

Expand when results justify the costs and upkeep. If the model finds limited value for some catchments, redirect effort toward drainage repair, inlet maintenance, additional detention, permeable surfaces, or alternate flood measures.

### Expected cost categories

- Survey and engineering design.
- Dedicated storage or retrofit costs.
- Rainwater collection, filtration and overflow arrangements.
- Water-level and river-stage sensors.
- Controllers, actuators, power and communications.
- Testing, calibration and independent safety review.
- Maintenance, repair and monitoring.

Actual Nepal-specific prices require fresh supplier quotations and scope approval. Software prototyping is relatively inexpensive; physical deployment and maintenance drive real costs.

### Investment decision

Compare four locally quoted alternatives for the same catchment and storms: fixed passive outlets, active control of the same vessels, more passive storage, and a specific drain improvement proposed by the drainage operator. Record survey, installation, power, inspection, replacements and maintenance over one common service horizon in NPR, with price date and discount assumption. For each option show incremental cost, modeled junction overflow avoided per evaluated storm, any increase at other nodes, and reusable water preserved. Estimate cost per annual m³ avoided only after establishing representative event frequencies and uncertainty.

The likely commissioning party is a municipal drainage team. The first host could be a campus with a facilities lead, a water-use incentive and permission to inspect its roof and tank. Partner commitments and procurement prices remain open. Expansion depends on enough connected headroom, a repeatable improvement above model and measurement uncertainty, and an operator with a maintenance budget. Where passive storage produces similar outcomes for lower lifecycle cost, the planning tool can recommend it.

### Long-term operator

A municipal or institutional partner would own operating authority. The coordination software must respect each building owner's water-use rules. The pilot agreement identifies who owns the instruments, who responds during a storm, who pays for maintenance, how a host opts out and how the system returns to passive operation. Field control requires a separately commissioned local controller and a physically adequate bypass. A site engineer selects the loss-of-power position after considering upstream overflow and downstream flooding. Local manual authority takes precedence. Use authenticated, expiring commands, logged acknowledgments and readback of the realized valve position. Exercise loss of power, communications and level sensing in the contained rig. The presentation app has no actuator interface.

---

## 17. Risks, assumptions, and honest limitations

### Risk register

| Judge's hard question | Our clear answer | Mitigation |
|---|---|---|
| **Where are all these tanks?** | The initial model tests *potential* dedicated or available storage. Existing inventory is a field-research item. | Start with a few candidate institutional sites and explicit simulated capacities. |
| **Will people lose their drinking water?** | Owner-reserved storage stays protected in the operating logic. Dedicated stormwater volume is the preferred deployment design. | Consent, separate compartments where feasible, monitored operating limits. |
| **Why is the Tukucha important?** | A high downstream stage can limit drainage discharge. SWMM can simulate that boundary. | Use stage scenarios now, install or obtain observations for field work. |
| **Will smart control outperform simple tanks?** | That is the central hypothesis. Case B vs. C is the fair test. | Equal physical capacity, clear metrics, repeatable simulation. |
| **Could holding water worsen flooding at a building?** | Tank overflow and safe bypass must be modeled and engineered. | Account for spill paths and prohibit unsafe physical operation. |
| **Does roof runoff belong in a recharge pit?** | Only after water-quality and geotechnical checks. | First flush, filtration, source screening, expert approval. |
| **Is your flood map a forecast?** | The hackathon map is a visualization of an illustrative model. | Clear status labels and measurement roadmap. |
| **Do OSM buildings show actual tank capacity?** | OSM provides footprints where available; tank inventory is a separate data source. | Keep modeled storage values explicitly hypothetical. |
| **Is this idea scientifically new?** | Smart distributed rainwater control has established literature. | Focus innovation on local boundary conditions, water preservation, and transparent decision support. |
| **What if the controller loses contact?** | A physical pilot needs independently engineered fail-safe behavior. | Manual override, safe bypass, local operating rules and maintenance. |

### Three most important risks

**A. Physical storage availability.** A digital network cannot create empty volume out of thin air. Dedicated detention space and real participation drive feasibility.

**B. Local hydraulics.** The reported pipe narrowing and Tukucha backwater are highly relevant, yet a local model needs surveyed connections, elevations and time series to become predictive.

**C. Water conservation.** Water is valuable in Kathmandu. A plan that sacrifices people's stored water for a speculative rain forecast loses public trust. Owner-reserved volume, optional participation, and separate stormwater storage strengthen the design.

### Controls against false confidence

- Publish the model assumptions beside the results.
- Separate published research figures from local simulation figures.
- Label rainfall and river stage as observed or synthetic.
- Show the sensitivity of results to tank size, initial fill, rain timing, and river stage.
- Treat the first prototype as a research tool; use independent professional review for infrastructure decisions.

---

## 18. What makes the idea different

There are already rainwater tanks. There are already flood dashboards. There are published studies on real-time coordinated storage, including Australian work [5, 6]. The value here comes from bringing the right pieces together around a very specific Kathmandu problem.

### Difference 1: Water timing is the centerpiece

The project examines how a local drain behaves **while a river level changes**, and how upstream storage can respond at different moments of the storm.

### Difference 2: The comparison is scientifically fair

Case C uses the same vessels and outlet limits as B. B/C measures the full active policy. I and C use the same request rule so their comparison isolates sharing the release allowance.

### Difference 3: Flood mitigation and water value are joined

Owner reuse and screened recharge are part of the decision, rather than afterthoughts.

### Difference 4: Kathmandu gives the concept a memorable identity

The lost-pond story is locally meaningful. It also describes the engineering idea accurately: distributed capacity restoring part of a neighborhood's temporary water-holding function.

### Difference 5: The prototype is falsifiable

A judge can change the storm or tank headroom and find conditions where the strategy performs poorly. A serious demonstration welcomes that test.

### The one-line competitive claim

> **Ghost Pond turns scattered rooftop storage into a coordinated stormwater resource, tested against the same hardware operating independently, with special attention to Kathmandu's constrained drainage and river backwater.**

---

## 19. Submission text and presentation script

Use the [project README](Ghost_Pond_README.md) for written submissions. Rehearse the following three-minute sequence on the actual fixture. Leave time for the judge to change the storm and for the charts to settle.

**0:00–0:30 · Open on the roofs.** “When the Tukucha rises, Maitighar’s drains struggle to empty. We modeled three candidate sites in the Maitighar–Thapathali corridor feeding the same junction. Each building can hold rain for a controlled release and keep a reserve for its own use.”

**0:30–0:55 · Give the audience the scale.** “A drain overloaded by 100 litres a second for fifteen minutes faces 90 cubic metres of excess water. Two hundred and fifty half-full, 800-litre tanks have 100 cubic metres of room. What matters is getting the right roofs to hold water during those fifteen minutes.”

**0:55–1:40 · Stop at one decision.** “Here’s Maitighar just after the second rain peak. The junction is still rising. Thapathali requests about 63 L/s. The allocator grants about 55 L/s to Thapathali and holds the other two tanks.” Read the request, grant and realized flow from the decision card. Follow the cursor to minute 57, when the outlets shut in response to high junction water.

**1:40–2:15 · Let the judge change the storm.** “The passive and active cases use the same tanks and start with the same water. In this reference storm, active control cuts modeled junction flooding by about 78%. The matched independent and shared controllers get almost the same result here.” Change the starting fill or river timing and load the next run.

**2:15–2:35 · Show the owner’s return.** “The school chooses its water reserve. We manage the storm space above it. At the end of this run you can see exactly how many litres remain on site.” Point to the retained-water readout.

**2:35–3:00 · Close with the pilot.** “Our first step is to survey three to five institutions, trace which downspouts connect upstream of the restriction, and instrument one confirmed site with the drainage team. Kathmandu already has schools collecting rain. We can test this approach around one bottleneck, then take what we learn to the next.”

---

## 20. Open questions and decisions

These questions directly affect whether a real deployment makes sense.

1. **Which roofs actually feed the drainage system that reaches the Maitighar bottleneck?** A nearby building may belong to a different catchment.
2. **How much dedicated or genuinely available tank headroom exists today?** This is the biggest feasibility unknown.
3. **What is the measured geometry and elevation of the constricted drain and Tukucha outfall?** This determines the hydraulic response.
4. **What kind of urban storm creates the strongest storage benefit?** Short bursts and long storms may demand different designs.
5. **Could independent passive detention deliver most of the benefit at much lower cost?** B/C measures the incremental modeled benefit. Lifecycle costs determine whether it is worth buying.
6. **How much water should owners reserve for use?** Participation depends on trust and predictable access.
7. **Can candidate institutional buildings offer permission and long-term maintenance?** A pilot requires real owners.
8. **Which soil and groundwater conditions support appropriate recharge?** Field testing determines practical sites.
9. **Who has operational authority when weather forecasts disagree with sensors?** Governance belongs alongside software.
10. **What is the minimum physical pilot that produces useful data?** A few well-instrumented sites may be more informative than a large speculative network.

### Decisions to lock before coding

- **Demonstration type:** Simulation-first.
- **Claim strength:** Research-backed concept, local hydraulic calibration pending.
- **Technical metric:** whole-event modeled flooding at the upstream junction, or conceptual excess above assumed capacity. B/C scores active control and I/C scores the shared allocation.
- **Saturday stack:** Browser JavaScript and Canvas for offline replay. Python and the SWMM toolkit generate the archive.
- **Data honesty:** Source/assumption tags for every meaningful field.
- **Live demo behavior:** Repeatable and offline-ready.
- **Secondary theme:** Recharge planning and allocation, with safety screening.

---

## 21. Sources and further reading

The entries below distinguish the evidence used for the **local problem** from the evidence used for the **proposed mechanism**. The original bibliography dates to **21 November 2026**. The event details, software documentation, research assumptions and operating precedents were revisited for this revision on **24 November 2026**. Local field measurements and detailed drainage drawings remain to be acquired.

### A. Local problem and policy

**[1] Ratopati, 28 July 2026.** *Maitighar Flooding Caused by Technical Errors, Urbanization, Encroachment.* Summary of a joint technical investigation, including former low-lying retention space, a reported 900/600 mm drainage constriction, and Tukucha backflow.  
https://english.ratopati.com/story/71990/campaign-to-unblock-maitighars-sewerage-system-and-remove-encroachments-to-begin-from-saturday

**[2] OnlineKhabar / Rastriya Samachar Samiti, 17 July 2026.** *Poor drainage system to blame for inundation problem in Kathmandu.* Quotes KUKL on constrained discharge to the Tukucha when river level rises.  
https://english.onlinekhabar.com/poor-drainage-system-to-blame-for-inundation-problem-in-kathmandu.html

**[3] OnlineKhabar, 13 September 2026.** *Kathmandu Metropolitan City to launch Recharge Kathmandu campaign to reduce urban flooding.* Describes rainwater collection, groundwater recharge, and management objectives.  
https://english.onlinekhabar.com/kathmandu-metropolitan-city-to-launch-recharge-kathmandu-campaign-to-reduce-urban-flooding.html

### B. Scientific mechanism and hydraulic software

**[4] US Environmental Protection Agency.** *Storm Water Management Model (SWMM).* Official overview of dynamic-wave routing, backwater, storage, controls, and low-impact development features.  
https://www.epa.gov/water-research/storm-water-management-model-swmm

**[5] Liang, Di Matteo, Maier, and Thyer, 2019.** *Real-Time, Smart Rainwater Storage Systems: Potential Solution to Mitigate Urban Flooding.* Water 11(12), 2428. Studies real-time smart-tank coordination across Australian scenarios; reports 35%–85% peak reduction over selected tank-to-runoff ratios. The authors studied an upper bound using perfect knowledge of incoming storms, precise outlet control and complete roof-to-tank connection. Use the study for mechanism evidence.  
https://doi.org/10.3390/w11122428

**[6] Di Matteo and colleagues, 2019.** *Controlling rainwater storage as a system: An opportunity to reduce urban flood peaks for rare, long duration storms.* Environmental Modelling & Software. Introduces coordinated releases for long storms.  
https://doi.org/10.1016/j.envsoft.2018.09.020

**[7] US EPA.** *SWMM 5.2 User's Manual.* Defines outfall water-stage time series and regulated link settings. Available from the official SWMM page linked in [4].  
https://nepis.epa.gov/Exe/ZyPURL.cgi?Dockey=P10145M6.TXT

**[12] PySWMM documentation.** `Link.target_setting`: runtime access to controllable link settings.  
https://pyswmm.github.io/pyswmm/reference/api/api/pyswmm.links.Link.target_setting.html

**[13] PySWMM documentation.** Installation and SWMM/Python compatibility.  
https://pyswmm.github.io/pyswmm/install.html

### C. Data and licensing

**[8] Geofabrik.** Nepal OpenStreetMap extracts. Prefer a small clipped area rather than loading countrywide data during a demo.  
https://download.geofabrik.de/asia/nepal/

**[9] Government of Nepal, Department of Hydrology and Meteorology.** Data-request service. Verify access terms, timing, and permissions for local rainfall records.  
https://dhm.gov.np/request-data

**[10] NASA GPM.** IMERG satellite rainfall data. Approximate 0.1° / 30-minute grid, with spatial limits for neighborhood runoff modeling.  
https://gpm.nasa.gov/resources/faq

**[11] OpenStreetMap Foundation.** Attribution and Open Database License guidance.  
https://osmfoundation.org/wiki/Licence/Attribution_Guidelines

### D. Water protection and site screening

**[14] World Health Organization.** *Guidelines for Drinking-water Quality*, rainwater collection guidance on roof cleanliness and first-flush diversion. Water-quality practices and their relevance require site-specific assessment.  
https://www.epa.gov/sites/default/files/2014-03/documents/guidelines_for_drinking_water_quality_3v.pdf


### E. Delivery and operating precedents

- The event listing describes the Saturday venue and prototype pitch. The registration body confirms the 2026 date and early-prototype aim. [KCAW event details](https://www.kathmanduclimateactionweek.org/news) · [Catalyst registration](https://forms.gle/e7n3zs8kZiYqP9HB9)
- An institutional harvesting provider describes school installations in Kathmandu Valley. [SmartPaani](https://smartpaani.com/the-potential-of-rainwater-harvesting-in-urban-schools/)
- A water utility describes forecast-responsive tanks and maintenance at an operating development. [South East Water](https://southeastwater.com.au/faults-and-works/works/projects/aquarevo/welcome-to-aquarevo/project/)

### Claim ledger

| Claim | Support | Allowed presentation wording |
|---|---|---|
| Maitighar suffers local waterlogging due to combined drainage issues | Published 2026 investigation reporting [1], [2] | "A 2026 investigation reported ..." |
| A pipe constriction of about 900 mm to 600 mm is reported | [1] | "Reported section; engineering survey pending" |
| Tukucha stage contributes to local drainage difficulty | [1], [2] | "High downstream stage can restrict local discharge" |
| Recharge Kathmandu was announced in September 2026 | [3] | "The city announced the initiative" |
| Real-time tanks can reduce modeled peaks in studied cases | [5], [6] | "Prior research demonstrates potential under specified conditions" |
| SWMM can represent backwater and controlled outlets | [4], [7], [12] | "Our chosen engine supports these mechanisms" |
| The prototype reduces flooding at Maitighar by a specific percent | Requires local results and calibration | "A scenario model will test the effect" |
| Institutional rooftops are available for the system | Requires field survey and owner permission | "Candidate roofs for feasibility assessment" |
| Specific sites are safe for groundwater recharge | Requires geotechnical and water-quality testing | "Potential sites subject to screening" |

---

## 22. Definition of done

Use the following list for the internal release review:

1. Open Ghost Pond and understand the idea in **15 seconds**.
2. Choose a storm and downstream river-stage scenario.
3. Run **A, B and C** from the same physical assumptions.
4. Inspect the whole-event upstream-junction result or correctly labeled conceptual excess, including recovery and outcomes at other nodes where modeled.
5. Trace one shared allocation from requests to realized model flows and inspect retained water. Use I/C to attribute an increment specifically to coordination.
6. Change starting fill, rerun offline, and reproduce the result from its frozen settings and engine identity.
7. Read which inputs are observed, reported, estimated, or hypothetical.
8. Understand what the model proves and what requires fieldwork.
9. Inspect numerical checks, adverse scenarios and any incomplete recovery, and see the retained-water figure and recharge screening extension.
10. Rehearse the move from the two-peak storm to the one-campus pilot ask.

### Final north star

> **Ghost Pond gives rainwater somewhere to wait, and gives Kathmandu a way to decide when that waiting matters most.**

**Team handoff.** Open the demo offline, start at minute 56 and rehearse from section 19 using the bundled reference run.
