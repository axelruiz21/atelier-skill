# Duty Cycle — concept note

Axel Ruiz studio · 2026

A line is a calendar with stations. Maintenance OS opens that calendar
as a board for an advanced automation floor. One seed still grows the
plant — aisle, cells, door tree, plant air, servo power, coolant, and
safety — and then sets the cells in process order: dock, kitting,
press, weld, robot, assembly, test, pack. Parts travel that sequence.
An order inside the horizon is a forecast: it stays on the register
and does not touch the belt. The station stops on the day a safety or
power failure is due, and while a crew is in the cell repairing that
failure. Work then piles upstream and the stations downstream starve.
Air or coolant, due the same day and unattended, only lengthens the
cycle.

The register is a work-order board, not a mood. At the opening of the
duty year every asset draws a residual life from a Weibull distribution
— shape by service, scale shortened by age and by utilization — from
its own mulberry32 stream. A failure is repaired, not replaced. The
asset returns at seventy-two percent of the virtual age it failed at,
Kijima's Type I, and the next residual is drawn from that younger age.
The duty year is the sequence of those repairs. The day control slides
the horizon across it. The soonest failure inside the window is the
corrective order. A crew, sized by the operator, takes the highest
priority first: criticality of the cell divided by days remaining. A
robot, a welder, a laser, or the PLC cabinet outranks a dock or a tool
crib. What the crew cannot take stays open, and only the open orders
carry the accent. Preventive marks are a second, quieter cadence,
phased on each service interval.

The line is a lean serial process, not a picture of one. Parts enter
as a mixed model (SKU A, B, C) leveled by batch size — Heijunka at
batch one, or grouped batches up to six. Under CONWIP pull, a release
at the dock requires a free kanban card and each station keeps a
single-piece supermarket lane; under push, the dock releases at takt
until its two-part queue fills. Every tooling cell incurs a SMED
changeover when the SKU switches, visibly docking its end-of-arm
tooling to swap before processing. When Jidoka is enabled, a defect
pulls the Andon on that cell, pausing flow briefly to contain the root
cause and cutting repeat scrap across the next six parts.

Every station along the assembly line runs a Fanuc articulated
manipulator solved across **six real Fanuc OEM spec families**
(`R-2000iC/210F`, `M-710iC/50`, `M-410iC/185`, `P-250iB/15`,
`LR Mate 200iD`, and the `CRX-10iA/L` collaborative cobot) using
published OEM Denavit–Hartenberg dimensions (`D1/A1/A2/A3/D4/D6`),
reach envelopes, base footprints, ISO 9409-1 adapter flanges, and
per-joint speed (`wMax`) and acceleration (`aMax`) limits. Kinematics
combine closed-form Pieper inverse kinematics, dual-branch spherical
wrist selection with Damped Least-Squares (DLS) wrist singularity
avoidance inside `|sin(q5)| < 0.14` (~8°), mechanical J4–J6 bevel-gear
wrist coupling (`k45/k46/k56`), 4-axis parallel-link mechanical wrist
leveling (`J5 = -(J2 + J3)`) on `M-410iC/185`, per-family joint
soft-limit clamping, and SKU + EOAT payload/inertia dynamics coupled
directly into cycle slew time (`Δt`), static gravity vs. dynamic
inertial J2 torque (`Nm`), and RMS servo amplifier `I²t` thermal
utilization. Adjacent overlapping cells enforce live **Fanuc Dual Check
Safety (DCS) Space Check** interference interlocks (`Z01–Z09`
boundaries on the Process Line and `DCS CPC` Cartesian plane in Plan
X–Y). Mechanical CAD fidelity covers each family's signature hardware:

- **`R-2000iC/210F`** (`210 kg`, `2,655 mm`, 6-axis, `1,090 kg`, `ISO 9409-1-160-6-M12`): chamfered 8-bolt heavy pedestal with floor oil/wear grime, live 2-pin articulating **J2 nitrogen gas-spring balancer cylinder & chrome piston rod** tracking J2 angle every frame, recessed-ribbed cast J2/J3 housings, rear J3 counterweight & triple J3/J4/J5 servo pack, clamped flexing cable dresspack, and hollow wrist with black rubber bellows.
- **`M-710iC/50`** (`50 kg`, `2,050 mm`, 6-axis, `560 kg`, `ISO 9409-1-100-6-M8`): compact bolted base, slim cast J2/J3 housings, twin inline rear J4/J5 drive motors, dual-clamped flexing corrugated dresspack, and hollow wrist with rubber bellows.
- **`M-410iC/185`** (`185 kg`, `3,143 mm`, 4-axis parallel-link palletizer, `1,600 kg`, `ISO 9409-1-160-6-M12`): wide 840 mm 8-bolt pedestal, rear J3 base drive servo, live animated dual parallel stabilizer truss, cast elbow bellcrank rocker, and upper leveling tie-rod holding the hollow J4 wrist vertical (`J4 LINK · J5 0°`).
- **`P-250iB/15`** (`15 kg`, `2,800 mm`, 6-axis paint, `530 kg`, `ISO 9409-1-63-4-M6`): ATEX Class I Div 1 pressurized purge box, sealed rounded explosion-proof motor shrouds, pleated black rubber bellows at J2/J3/wrist, and signature bent 3-roll offset hollow paint wrist.
- **`LR Mate 200iD`** (`7 kg`, `717 mm`, 6-axis compact, `25 kg`, `ISO 9409-1-31.5-4-M5`): true compact tabletop proportions on a bolted machined aluminum riser, rounded die-cast elbow dome, and internal air/Ethernet routing.
- **`CRX-10iA/L`** (`10 kg`, `1,418 mm`, 6-axis cobot, `40 kg`, `ISO 9409-1-50-4-M6`): smooth pinch-free matte white cylindrical tubes, concentric sage-green collars with soft glowing LED status rings, rounded dome joints, and sweeping offset wrist.

Shared material and detail craft includes a procedural studio PMREM
environment map for subtle metallic specular response, procedural
cast-iron micro-roughness variation on muted Fanuc ochre and gunmetal
housings, machined aluminum ISO 9409 flanges and dresspack saddle
clamps, black rubber bellows, faint pedestal base grime, and a shared
512×512 vector decal atlas (ISO 7010 robot safety warning triangle,
`+J2/-J2` & `+J3/-J3` axis-direction arrows, anodized spec ID plate,
and `0° WITNESS` zero mark — zero branded logos). Perimeter safety
guarding, 3-lens stack-light towers, workholding fixtures, baked
skylight/gantry busway lighting, an ambient 5-ton overhead bridge crane
trolley, and a GPU-tiled cylindrical steel roller conveyor ground the
line.

Each active arm cycles continuously through four work steps — PICK,
MOVE, WELD / PLACE / CUT / COAT / TORQ, and HOME — using a
critically-damped servo S-curve with subtle arrival overshoot/settle
and deterministic per-station timing stagger so neighboring cells
move organically out of phase while parts glide station-to-station
along the rollers and discharge off PACK.

Color follows a restrained 60-30-10 architectural drafting balance
under consistent upper-left warm lighting and cool slate shadows:
60% warm archival vellum paper (`#fcfbf8`) and architectural bay
floor (`#f3f0e8`) with charcoal drafting ink (`#181b1f`); 30%
desaturated Fanuc ochre-brass (`#e5ca80` / `#cba752` / `#9a7a33`)
paired against cool machined gunmetal slate (`#c4cbd1` / `#434c56` /
`#252b33`); and 10% harmonized status signals — atelier sage
(`#245938`) for active run, warm ochre-amber (`#b87a24`) for
derate/SMED, and industrial terracotta (`#a33226`) for fault/Andon.
Value hierarchy ensures active running arms and faulted cells read
first while starved IDLE cells recede into low-contrast warm stone
(`#dedad0`) parked at HOME. Clicking either a station on the process
line or a row in the maintenance register focuses that cell in the
6-axis orthographic bay (annotated J1–J6 R–Z elevation, X–Y plan,
and joint telemetry) without altering exported editions.

The hero stage defaults to **Atelier Line 01**, a **true 3D WebGL
modeled future-factory robotic manufacturing line** (pinned
`three@0.170.0` ES module in `MODULE 11`, with one-click **2D Board**
toggle and automatic graceful fallback to the 2D `#sheet` canvas if
WebGL or the CDN is unavailable). Laid out station-by-station along a
continuous roller/skillet conveyor inside a cantilevered architectural
cutaway bay (rear structural steel spine, overhead 480V/PROFINET
busway, cable tray, overhead spiral exhaust trunk, and live 5-ton
overhead bridge crane), each cell `ST01–ST10` carries its own dense
process identity while staying wired directly to the shared Pieper IK,
OEM DH geometry, S-curve motion, wrist coupling, payload dynamics, and
DCS Space Check engine (`robotCellTelemetry().q`):

- **`ST01 DOCK`**: `M-410iC/185` on a **7th-axis floor RTU linear
  track** with drag-chain trough, 8-cup **vacuum spider gripper**,
  rear perpendicular infeed roller conveyor with advancing blanks, and
  a 3-tier stamped-blank buffer rack.
- **`ST02 ASRS`**: `M-410iC/185` with a **2-pocket Automatic Tool
  Changer (ATC)** swapping live between vacuum spider and 2-jaw servo
  gripper, a 4-tier vertical **ASRS shuttle rack**, and a live-rotating
  **180° dual-station rotary index turntable**.
- **`ST03 PRESS`**: `R-2000iC/210F` on a **7th-axis floor RTU track**
  with an open-arch hydroform hemming frame, ducted overhead fume
  extraction hood, and **ATC** swapping between a **high-definition
  plasma cutting torch** (cyan-white plasma arc, molten cut kerf, and
  pooled sparks) and a **roller hemming head**.
- **`ST04 LASER`**: **Inverted overhead 7th-axis gantry** carrying an
  `M-710iC/50` inside an architectural cutaway **Class-4 laser-safe
  tinted enclosure** (`OD6+` polycarbonate glazing, roof HEPA chiller)
  firing a water-cooled **fiber laser cutting head** with beam and
  molten cut kerf.
- **`ST05 WELD`**: **Dual-arm coordinated geo-framing cell** pairing a
  primary `R-2000iC/210F` (**ATC** swapping a **C-type servo spot-weld
  gun** and a **galvo remote-laser scanner**) with a synchronized
  companion `R-2000iC/210F` galvo laser welder beneath a ducted weld
  fume hood.
- **`ST06 ASSY`**: `M-710iC/50` (**ATC** swapping a **dual-spindle
  Atlas Copco servo nutrunner** and a **C-frame self-piercing riveter**)
  alongside a side belt parts feeder, vibratory bowl feeder, and a
  white/sage collaborative **CRX-style 6-axis cobot** workbench.
- **`ST07 PAINT`**: `P-250iB/15` on a **7th-axis floor RTU track**
  inside a downdraft cleanroom canopy with tinted glazing, dual-drum
  supply manifold, and **ATC** swapping a **rotary EcoBell atomizer**
  and a **dual-cartridge structural adhesive/sealer dispenser**.
- **`ST08 METRO`**: **Dual-arm synchronized 3D vision metrology**
  (`LR Mate 200iD` + inverted overhead bridge companion) on a honed
  granite plinth projecting blue-light optical scan fans beneath a
  floating wireframe **Digital-Twin CAD hologram**.
- **`ST09 TEST`**: `LR Mate 200iD` with a **phased-array ultrasonic
  EOL probe**, a live-plunging pneumatic **bed-of-nails test gantry**,
  and a rear reject/quarantine roller diverter spur.
- **`ST10 PACK`**: `M-410iC/185` on a **7th-axis floor RTU track**
  with a 4-prong heavy shipping fork loading finished primed BIW
  unibodies toward a 3-tier shipping dunnage rack, met by **3
  autonomous mobile robots (AMRs)** gliding along the front logistics
  highway with subtle floor lidar sweeps.

Camera controls support damped mouse orbit/pan/zoom, Android touch
1-finger orbit and 2-finger pinch-zoom/pan, preset views (`Overview`,
`Isometric`, `Close-Up`, `Plan`, `Inspect`, `Orbit`), **Hero Robot
Inspection Mode** (tap any robot directly, click `Inspect`, or jump
between all 6 Fanuc families via quick-select pills to open an
unobstructed hero turntable close-up with automatic booth-roof cutaway
and live OEM spec card showing model, controller, payload, reach, axes,
repeatability, mass, ISO 9409 flange, hardware signature, and live
J1–J6 angles; docks cleanly below the 3D viewport on phones so the
robot render stays 100% unobstructed), priority-sorted screen-space
floating callouts with de-collision and dynamic edge clamping, and
high-resolution `1960×1260` 3D PNG export (`line-3d_seed-NNNN.png`).

Camera presets now include **Walk** (first-person aisle walkthrough
with bob/sway) and **Cinema** (handheld dolly drift with depth of
field). Desktop HQ post (`HQ` toggle) adds screen-space AO, sparse
emissive bloom, and cinematic DoF on top of AgX tone mapping, soft
PCF shadows, Exp2 atmospheric haze, and a cooler 5600K high-bay PMREM
environment; mobile stays single-pass with baked floor AO/grime and
quality-tier culls (no live shadows at far overview, process FX and
floor-life props culled). A follow-on look pass keeps HQ bloom on
emissive fixtures only, lowers fill so the key and contact shadows
read, lets the satin epoxy roughness map show, deepens Fanuc ochre,
closes the cutaway with a rear insulated bay wall, and scales the
laser/weld beams to the cylinder's real radius so close-ups show a
readable process instead of pale blobs. A later realism pass adds
cast panel breaks, bolt circles and edge wear on the Fanuc ochre;
thicker dresspacks with sag, twist and clamp shadows; deeper epoxy,
joints, tire marks and pedestal contact shadows; laser/weld beams
and kerf glow that light nearby steel; and stamped blanks, weld
spatter, plus a carried part that stays in the gripper. A bay pass
then frames the cells in T-slot extrusion with polycarbonate and worn
gate latches, cuts door seams and vents into the R-30iB cabinets with
a hanging pendant cable and a lit teach screen, pools the high-bay
light over darker aisles with haze between the far stations, adds
dwell, clamp squeeze, servo settle and a small wrist overshoot, and
drops the overview camera into a lower aisle view. A later look pass
pulls that overview in so the near cells fill the frame, rims the Fanuc
ochre and darkens the joint gaps, tightens the worn epoxy specular,
dusts the polycarbonate and lights its edges, gives weld, laser, paint,
and metro cells their own process light, and replaces the shared gray
end-of-arm blocks with distinct tools. A cell pass then gives each
station its own fixtures: pick nests and blank stacks at the dock,
kit totes at the store, trim dies and a scrap bin at the press, a
copper cutting nest at the laser, geo pins and a tip dresser at the
weld cell, a torque nest and fastener tray at assembly, masking posts
and a paint skid, datum balls on the metro plinth, probe pins and a
reject tray at test, and a shipping nest at pack. Blanks shuttle into
those nests, and a carried part stays in the gripper until the robot
places it. A realism pass then stamps flanges and holes into the
carried blanks, opens the fixture clamps and locators before a lift,
sets contact shadows under the nests, totes, and stands, and runs a
cable tray, busway, and air drops over the aisle. Stack lights wash
the nearby guards, hero robots pick up joint grease and a worn ISO
plate, carried parts stay seated in the gripper, and weld, laser, paint, and press
cells keep their own process wear. The epoxy floor reflects the
high-bays more strongly as the camera closes in. A high-leverage
pass then replaces pale block blanks with formed body panels for each
cell, clears the hero close-up so the robot and fixture fill the frame,
shows weld arc and sparks, laser plume, and paint mist on the fixture,
closes cups and jaws on the part, builds the guarding as steel and
tinted glass, and moves the conveyor rollers, belt, and stops with the
blank. A later close-up pass keeps those formed panels, with flanges,
holes, and a shaped edge, in the dock, weld, paint, and laser cells.
The hero frame holds the whole robot and the fixture, with no pale
slab in front of the cell. A light restore then returns the bay,
floor, and parts to the earlier light level, so the line stays bright
while the formed panels, hero framing, sparks, plume, mist, gripper
motion, and guarding still read. The close-up glass keeps a slight
tint and a visible frame while the cell stays readable. A later part
pass seats every carried and conveyed panel level on the belt, fixture,
or gripper, with even scale and orientation. Parts on the conveyor
travel with the belt. A realism pass then clears the paint-booth glass
so the robot and skid show through, with a thin reflection on the pane.
Guarding keeps narrow highlights, edge wear, and bolt heads. Each
ceiling fixture throws its own pool and a contact shadow under the
robots and conveyors at the same exposure. The slab shows expansion
joints and aisle wear, with oil sheen and a short reflection only under
the press and the weld cell. Robots carry cable dress packs, a teach
pendant on the fence, base bolts, and a wear ring at each joint. Weld
is a short white core with falling spatter, laser is a tight beam with
a bright hit and a thin fume wisp, and paint mist lands on the panel.
Dock and conveyor panels keep formed thickness, flanges, and a slight
oil film. The belt texture moves, rollers turn, and a part stop lifts
while the panel stays level on the belt. The rear of the bay keeps
columns, a ceiling truss, distant racks, and a second row of cabinets.
The aisle keeps a parts cart, a tote stack, and floor markings.

Surfaces and process detail cover sealed epoxy concrete with expansion
joints, tire marks, aisle wear and drain grates; brushed/galvanized
steel and T-slot aluminum guarding; clearcoat Fanuc ochre with cast
normals; αi-series motor/gearbox silhouettes; catenary dresspack sag;
bellows compression; R-30iB cabinet doors/vents/fan grille and teach
pendant cable; physics sparks with gravity/bounce; extraction smoke;
cooling kerf glow; weld/plasma flash lights; fixture clamp actuation;
spot-weld squeeze/dwell; AMR S-curve accel; and sparse floor life
(bollards, extinguishers, first-aid, andon board, pallet jacks, totes).

For smooth mobile review on phones (Android `412×915` DPR 2 overview
**`4.52 ms` avg / `9.2 ms` p95** with `216` draw calls after the
bay chrome moved off the canvas), the 3D scene collapses static machinery into merged
`BufferGeometry` batches (`mergePrimGeos`), uses 3-tier model LOD plus
mobile quality tiers, batches sparks/smoke/kerf into `InstancedMesh`
pools, caps pixel ratio (`1.5×` mobile / `2×` desktop), updates mobile
shadow maps on a 3-frame cadence (disabled at far overview), skips
roller uploads when stopped, and pauses when scrolled out of view. The
2D canvas fallback likewise uses flat architectural cel-shading, baked
offscreen backdrops (`bayBgCanvas`, `rzBgCanvas`, `xyBgCanvas`),
GPU-tiled rollers, memoized static idle/fault IK poses, 10 Hz
dirty-checked DOM gauge syncs, and background-tab pause.

Demand sets the takt. The slowest live station is the constraint; a
due safety or power failure, a crew repair, or an active Andon
replaces it. Good pieces per minute cannot exceed the constraint. WIP
on the belt is checked against Little's law (departures times sojourn)
and Hopp & Spearman's critical WIP W0 (raw process time over the
bottleneck cycle). OEE is availability times performance times
quality, tracked over a rolling window. The Yamazumi chart stacks
each station's value-add processing, non-value-add robot transfer, and
amortized SMED changeover against the takt line, alongside the rolling
flow trace, lead time, first-pass yield, and value-add ratio. Run
advances the duty day; Hold stops the calendar and leaves the stations
working. Export is the line after a fixed 480-second warm-up, named
`line-board_seed-NNNN.png`.

The same seed, the same plant, the same day, the same parameters: the
same sheet, exactly. Reroll does not stir the drawing; it only chooses
the next integer to stand in the doorway. The export is an edition of
that sheet, named with its seed, the way a work order is named with
the plant it belongs to.

Beneath the line board and 4-card KPI strip (OEE split into
Availability, Performance, and Quality; Throughput in pcs/min and
JPH; Cycle vs. Takt and Bottleneck; FPY and WIP), a five-tab Senior
Reliability Engineer workbench — unified by a persistent cross-tab
**Focus Context Ribbon** and organized into 10 documented internal
modules (`TELEMETRY_CONTRACT v1.1`) — surfaces deterministic sample
plant data explicitly labeled `SAMPLE PLANT DATA` across Fanuc R-30iB
Plus robots, Siemens S7-1517F / ET 200SP PLCs, SEW MOVIDRIVE / MOVIGEAR
drives, Siemens RF340R / RF380R RFID readers, and Atlas Copco Power
Focus 6000 / Tensor STR61 nutrunners:

- **01 Reliability**: station MTBF, MTTR, MTTF, cycle vs. takt,
  repeat-fault detection (`REPEAT ×N`), Weibull/bathtub hazard curve
  `h(t)` across infant-mortality, useful-life, and wear-out regimes,
  interactive touch-friendly drag-to-scrub 30-day failure-rate trend
  `λ(t)` with terracotta fault-spike markers and one-tap Peak Spike
  jump, and clickable top downtime Pareto rows that drill directly into
  root-cause analysis.
- **02 Fanuc Cell**: touch-friendly station selector pills, live
  `RUN / DERATE (CBM) / FAULT / DCS HOLD` and `SKU Auto / B 28kg / C 9kg`
  state & payload stress toggles driving the canvas, DCS interlocks, and
  Andon log, mastering status (`MASTERED` / `VERIFY` / `BZAL`), RV-C
  grease, pulsecoder battery, and dress-pack PM intervals, live companion
  OEM telemetry cards with threshold alerts, **Fanuc Spec-Family DH,
  Payload/Inertia & DCS Strip** (`model`, DH mm, EOAT + SKU mass,
  inertial cycle penalty `Δt`, J2 Static/Dynamic Nm, `I²t %`, DCS zone,
  and wrist singularity guard), live **7-segment jerk-limited trapezoidal
  S-curve velocity profile `v(t)`**, live J1–J6 reducer/servo telemetry
  with coupled wrist motor speeds, and clickable OEM alarm playbook.
- **03 Maintenance**: PM schedule and 90-day compliance % with
  interactive **Overdue · Done / Complete** actions, CBM triggers with
  **Acknowledge** actions, work-order **Done** actions that clear
  station derates on the live canvas and append immutable who/when/what
  records to the **Maintenance Audit Trail** (also mirrored into Andon
  history), **Weibull 30/60/90-day conditional failure & spares reorder
  forecast** (`ORDER NOW` / `SCHEDULE PM` vs. OEM lead time), VED
  spares criticality, and the live work-order backlog.
- **04 RCA · FMEA**: interactive **Alarm Drill-Down** panel triggered
  from any alarm code across the workbench (showing live telemetry vs.
  OEM spec limits, Pareto exposure, mapped VED spare, playbook response,
  and one-click **Log Containment & Clear Derate**), 5-Why root-cause
  trace, FMEA register ranked by `RPN = S × O × D`, and shift + live
  Jidoka Andon history.
- **05 Handover**: Shift 1 → Shift 2 executive reliability handover
  report with Shift OEE / Live vs. Target JPH / Stops & JPH loss,
  Weibull 30-day **Incoming Shift 2 Priority Watchlist**, top Shift 1
  downtime losses, editable supervisor notes, incoming lead sign-off
  (logged to the Audit Trail), **Copy Markdown**, **Export JSON**, and
  a dedicated `@media print` archival print stylesheet.
- **Shift 1 Timeline & Replay Scrubber (`06:00–14:00`)**: interactive
  touch/keyboard-accessible 8-hour shift timeline above the workbench
  with `Replay / Pause`, `1× / 4× / 16×` speed, `Next Incident`, and
  `Live` reset that replays historical fault/derate windows directly
  onto the live Fanuc canvas and links incidents straight to RCA.
- **Data Exports, Pluggable Telemetry Adapter (`window.MaintenanceOS`),
  Legend & Accessibility**: RFC-4180 **CSV** and structured **JSON**
  snapshots alongside deterministic `1960×1260` PNG export; zero-credential
  pluggable adapter contract with graceful fallback banner if an adapter
  throws; collapsible **Plant Floor Legend & Shortcuts (`?`)**; WCAG AA
  contrast (`#525860` muted ink), `:focus-visible` outlines, skip link,
  and full keyboard navigation (`←/→`, `Space`, `1–5`, `?`, `Esc`).

Controls: stations, plant age, duty day, horizon, demand, crew,
CONWIP pull, kanban cap, batch/Heijunka level, SMED setup, Jidoka
Andon, service shift (air, power, coolant, safety), preventive marks,
station names, seed. Export at 2× as `line-board_seed-NNNN.png`.
