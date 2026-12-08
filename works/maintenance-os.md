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

Every station along the assembly line runs a Fanuc-style 6-axis
articulated manipulator solved with closed-form Pieper inverse
kinematics — chamfered floor baseplate with anchor bolts, J1 slewing
turntable with live yaw cursor, J2 shoulder yoke with circular AC
servo motor cap and hydraulic counterbalance cylinder, sculpted cast
upper arm (Link 2) with recessed structural pocket and fasteners,
rear-mounted J3 elbow servo motor pack with cooling fins, Link 3
forearm with rotating J4 roll collar, J5 spherical wrist clevis, J6
ISO bolt-circle tool flange, corrugated dress-pack cable bundles with
live secondary sway, and process-specific end effectors (MIG swan-neck
weld torch with warm arc glow, collimating fiber-laser head, HVLP
spray gun with translucent mist fan, DC servo nutrunner, optical
inspection head, or 2-jaw parallel gripper carrying beveled SKU
parts). Perimeter wire-mesh safety guarding, 3-lens stack-light
towers, station workholding fixtures, concrete bay expansion joints,
and a scrolling cylindrical steel roller conveyor ground the line.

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

For smooth mobile review on phones, the live canvas uses flat
architectural cel-shading (zero per-frame gradient or shadowBlur
allocations), batched guarding/roller paths, an opaque 2D context
scaled to the viewport's device pixel ratio (restored to full
1960×1260 for deterministic PNG export), cached 3D toolpath trails,
10 Hz dirty-checked DOM gauge syncs, and background-tab pause.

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
JPH; Cycle vs. Takt and Bottleneck; FPY and WIP), a four-tab Senior
Reliability Engineer workbench surfaces deterministic sample plant
data explicitly labeled `SAMPLE PLANT DATA` across Fanuc R-30iB Plus
robots, Siemens S7-1517F / ET 200SP PLCs, SEW MOVIDRIVE / MOVIGEAR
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
  `RUN / DERATE (CBM) / FAULT` state test toggles driving the canvas
  and Andon log, mastering status (`MASTERED` / `VERIFY` / `BZAL`),
  RV-C grease, pulsecoder battery, and dress-pack PM intervals, live
  companion OEM telemetry cards with threshold alerts (Siemens
  S7-1517F PLC scan/CRC, SEW MDX61B bus/I²t, Siemens RF340R
  read-rate/RSSI, Atlas Copco PF6000 Cpk/cycles), live **7-segment
  jerk-limited trapezoidal S-curve velocity profile `v(t)`** with TCP
  linear speed, Fanuc override %, manipulability `μ`, and peak joint
  velocity, plus live J1–J6 reducer/servo telemetry (torque %, motor
  current, velocity `°/s`, soft-limit margin, temperature, `SRVO-050`
  collisions) and clickable OEM alarm playbook. The orthographic 6-axis
  bay draws inner/outer reach envelopes (`R_MIN 460 mm` to `R_MAX 1645 mm`),
  velocity-coded TCP toolpaths, live TCP velocity vectors, and baked
  architectural skylight/overhead gantry busway lighting.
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
