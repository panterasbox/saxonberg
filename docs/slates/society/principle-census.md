# Principle census — the natural laws the code already obeys (2026-12-06)

> Working file for the laws of nature and the game's own rules (tech-tree-slate § 2a, as decided 2026-12-06):
> every law the docs say the code implements, each to become a Compact `law` document (`instrument: natural`)
> at `/compact/law/nature/<key>` or `/compact/law/rules/<key>` — the Compact owns all of it; the pack named is
> the code that implements it. Swept from arcane-science.md,
> uncertainty.md, measurement.md and docs/subsystems/. One line each: **name** — real-world anchor (or *ours*)
> — owning pack — source. "platform" = the kernel. The full sentence and formula for each come from its source
> doc when its row is drafted. The first row drafted is Newton's law of cooling.

## Magic — the arcane laws (platform `lib/magic` unless noted)
- **Locality Postulate** — *ours* (breaks only locality) — arcane-science § The Postulate
- **Caster is always one endpoint** — *ours* — § Four consequences
- **Magic never creates matter** — mass–energy equivalence — § Four consequences
- **Recoil** — Newton's third law — § Four consequences
- **Halloway Equivalence** (E = η·k·M) — Joule's equivalent — § Halloway Equivalence
- **Mana is one-way and moves by contact** — charge conservation (analogy) — § The second quantity
- **Exergy price list** — second law / exergy — § The price list (lint:spell-cost)
- **Casting losses heat the caster** — first law — § Where the losses go
- **Cooling is a heat pump** — Carnot limit — § The price list
- **Efficiency capped at 1** — second law — § Competence is efficiency
- **Kell's Partition** (impulse vs binding) — *ours* — § Kell's Partition
- **Voss Decay** — heat-loss analogy — § Voss Decay
- **Reeve Line** (composure) — ego depletion (floor invented) — § The Reeve Line
- **Tarn's Rule** (min of verb and noun) — Liebig's minimum — § Tarn's Rule
- **Overchannel hysteresis** — metabolic overdraft — § The caster's budget
- **Transform is unaffordable** — nuclear vs chemical binding — § Transform
- **Teleport costs only potential energy** (m·g·Δh) — gravitational PE — tpa + platform — § Control·Body
- **Specification problem** — Landauer's principle — § The specification problem
- **Ward Argument** — *ours* — § The Ward Argument
- **Aether postulate** — single preferred frame — aether-devices — § The second postulate

## The game's own rules (platform)
- **No aleatory resolution** — *ours* — uncertainty § The hard rule
- **Seeded, not drawn** — *ours* — uncertainty § Seeded, not drawn
- **Allocation is exhaustible and countable** — sampling without replacement — uncertainty § The die and the deck
- **Abstraction law** — *ours* — uncertainty § Part 4
- **Trajectory contract** — *ours* — uncertainty § second abstraction law; thermal
- **Monetary conservation** — double-entry bookkeeping — banking § Conservation
- **Ledgers are append-only** — *ours* — measurement § A2
- **Derive, don't track** — *ours* — measurement § A3
- **Server-authoritative** — *ours* — measurement § A8
- **The preview is the outcome** — *ours* — measurement § A10
- **Transformation never creates matter** — conservation of mass — measurement § A13; crafting
- **Backward clock tolerated** — *ours* — measurement § A16
- **Engine reads measurements, never valuations** — *ours* — measurement § B8
- **Nothing in the world advances the clock** — *ours* — time
- **World time runs at 4.25×** — *ours* — time § Why 4.25×
- **Worth lives on the offer** — *ours* — banking; retail
- **Wear by use, never by time** — *ours* — decay; combat
- **Weakest-link grade** — Liebig-style minimum — crafting
- **Competence buys precision, never yield** — *ours* — husbandry
- **Square–cube honesty** (lint) — square–cube law — body § Honesty

## Heat (platform `lib/thermal` unless noted)
- **Newton's law of cooling** — Newton's law of cooling — thermal § ThermalMixin  ← *first row*
- **Time constant τ = R·C** — lumped capacitance — thermal § τ = R·C
- **Heat raises temperature by inertia** (ΔT = Q/C) — calorimetry — thermal § Phase change
- **Latent-heat plateau** (Q = m·L) — latent heat — thermal § Phase change
- **Thermal dose kinetics** — Bigelow z-value — `lib/material/Kinetics`; ceramics, rubber, potash
- **Point-curve kinetics** (staling, inversion) — reaction order 0/1 — spoilage
- **Evaporative cooling** — wet-bulb — thermal § Evaporation
- **Human heat budget** — Meeh skin area; ISO 11079 — thermal § heat budget
- **Clothing insulation derives** — textile thermal resistance — thermal § Worn insulation
- **Q10 metabolic scaling** — Q10 coefficient — metabolism
- **Basal drain scales with mass** — Kleiber (linear, not ¾) — metabolism
- **Room envelope steady state** — building heat balance — thermal § The envelope
- **Bodies warm the room they share** — heat balance — thermal
- **Crystallization needs supersaturation** — nucleation — thermal
- **Thermal shock** — shock resistance — thermal
- **Boiling purifies** — boiling disinfection — watershed

## Light (platform)
- **Illuminance is flux over area** — photometry — light § Propagation
- **An opening cannot brighten past its source** — conservation of radiance — light
- **A band shift cannot manufacture photons** — *ours* — light
- **Beer–Lambert transmittance** — Beer–Lambert law — construction § The one rule; glass
- **Sky illuminance from real geometry** — solar altitude — time § Celestial
- **Daylength from declination** — spherical astronomy — time § Daylength
- **Light attenuates with depth** — Beer–Lambert in water — underwater
- **Sound and smell attenuate per hop** — attenuation — senses; underwater

## Electricity (platform)
- **Ohm's law shock** — Ohm's law — electricity
- **Wet skin conducts** — skin impedance — electricity
- **Armour inversion** — series resistance — electricity; fire

## The body (platform)
- **Coupled recovery** — energy balance — metabolism
- **Widmark BAC** — Widmark; zero-order elimination — metabolism
- **The dose makes the poison** — Paracelsus — metabolism
- **Drinking restores plasma, not red cells** — dilutional anaemia — metabolism
- **Detraining** — detraining — metabolism
- **Aerobic threshold** — aerobic threshold — exertion
- **Work makes heat** — muscle efficiency — exertion
- **Overload training** — progressive overload — exertion
- **Haemorrhagic shock** — ATLS classes — harm
- **Breath is an oxygen store** — O₂ consumption — respiration
- **The urge can lie** — shallow-water blackout — respiration
- **Cold shock** — cold shock response — respiration
- **Decompression** — Haldane model — respiration
- **Ear squeeze** — barotrauma — respiration
- **Carry capacity from physiology** — *ours* — encumbrance
- **Growth curve** — von Bertalanffy — body § Growth

## Food, rot and decay (platform)
- **Microbial spoilage rate** — Arrhenius; logistic growth — spoilage § The rate law
- **Freezing pauses, heat kills** — pasteurization — spoilage
- **Water-activity hurdle** — hurdle technology — spoilage
- **Equilibrium moisture** — EMC — spoilage
- **Light-strike** — photochemical lightstrike — spoilage
- **No spontaneous contamination** — Pasteur — spoilage
- **Decay by surroundings** — corrosion and biodeterioration — decay
- **Fermentation arithmetic** — fermentation stoichiometry — maturation
- **Evaporative concentration** — evaporation — maturation
- **Distillation cuts by volume drawn** — fractional distillation — fractionation

## Fire (platform `lib/fire`)
- **Fire triangle** — fire triangle — fire § 3
- **Ignition is an energy balance** — autoignition; latent heat — fire § 3
- **Complete vs incomplete combustion** — stoichiometry — fire § 4
- **Fire spreads through open boundaries** — heat transfer — fire § 4
- **A flame needs air** — pyrolysis — fire
- **Incandescence scale** — Draper point — fire
- **Self-heating heaps** — spontaneous combustion — fire

## Materials and making
- **Three-axis material response** — mechanics of materials — platform — materials-response
- **Trauma by channel** — wound ballistics — platform — materials-response
- **Corrosion ignores thickness** — chemical attack — platform — materials-response
- **Brittle bodies break by cause** — fracture mechanics — platform — materials-response
- **Projectile energy and penetration** — kinetic energy — platform — ranged
- **Volume and fit** (V = m/ρ) — density — platform — size
- **Weight is mass × g** — Newtonian weight — platform — size
- **Wheels and draft** — rolling resistance — platform / transport — encumbrance
- **Clay is a composition** — ceramic mineralogy — trade-quarrying / trade-ceramics — ceramics
- **Freeze–thaw weathering** — frost weathering — trade-ceramics — ceramics
- **Green ware dries against the air** — drying shrinkage — platform — ceramics
- **Glass hot-work window** — working range — trade-glass — glass
- **Cullet goes one way toward green** — iron impurity — trade-glass — glass
- **Chvorinov's rule** — Chvorinov's rule — platform `lib/mould` — mould
- **Cast shrinkage** — thermal expansion — platform — mould
- **Percolation leaching** — leaching — platform; trade-potash — mould; potash
- **Smelt yield is chemistry** — stoichiometry — trade-smelting — mining

## Water, air and earth
- **Buoyancy** — Archimedes; Boyle — platform — underwater
- **Weight refuses only the way up** — buoyancy — platform — underwater
- **Drowning by cost** — instinctive drowning response — platform — underwater
- **Medium drag and properties** — fluid drag — platform — underwater
- **Breathability is displacement** — hypoxia — platform / trade-mining — mining
- **Suction head limit** — Torricelli — platform `lib/pump` — pump
- **Pressure falls with elevation** — barometric formula — platform — pump
- **Hydraulic power** — hydraulic power equation — water / energy — watershed
- **Exact precipitation integral** — *ours* — platform — watershed
- **Runoff** — rational method — water — watershed
- **Degree-day snowmelt and lapse rate** — degree-day model — platform — watershed
- **Stefan's law ice** — Stefan; Gold — water — watershed
- **Pollution is a concentration** — dilution — water — watershed
- **Water flows downhill** — gravity flow — water — watershed
- **Manning's normal depth** — Manning; continuity — water — river
- **Climate from four levers** — insolation; maritime lag — platform — weather
- **Wetness from absorption capacity** — ASTM D570 — platform — weather
- **Clouds presage fronts** — weather lore — platform — weather
- **Exposure rule** — *ours* — platform — construction
- **Trap geometry** — structural trap geology — ground — drilling
- **Head drives fluid** — reservoir pressure — ground / trade-drilling — drilling
- **Mine air** — ventilation — trade-mining — mining
- **Firedamp** — firedamp; Davy lamp — trade-mining / ground — mining
- **Ground stability** — rock mechanics — trade-mining — mining
- **Ore is finite** — non-renewable resources — ground / trade-mining — mining
- **Power balance** — supply–demand balance — energy — energy

## Life
- **Crude protein = N × 6.25** — Kjeldahl factor — platform — soil
- **Nitrogen cycle openings** — nitrogen cycle — platform — soil
- **Only rain waters the ground** — *ours* — platform — soil
- **Sward residual and closure** — grazing ecology — platform — soil
- **Liebig's minimum** — Liebig's law — platform; water — husbandry; fishing
- **Energy partitioning cascade** — nutritional partitioning — trade-ranching — ranching
- **RGO / tap feedback law** — lactation feedback — platform — taps
- **Pollination** — pollination biology — platform / trade-apiculture — husbandry
- **Hive winter equation** — heat-loss balance — trade-apiculture — apiculture
- **Out of stores, weather picks the end** — colony biology — trade-apiculture — apiculture
- **Degree-day larval clock** — degree-day development — platform — sericulture
- **Breeder's equation** (R = h²S) — breeder's equation — trade-sericulture — sericulture
- **Pebrine** — Pasteur's pebrine — trade-sericulture — sericulture
- **Mechanical clocks drift** — horology — platform — time

## Unbuilt (not rows yet)
Teleport fare by mass; shape-change transform pricing; place-dependent mana recovery; a mana cost for
transform; Joule heating → fire; Kirchhoff current division; indoor convection and radiant warming; snowmelt
routed downstream and into soil; watershed mass conservation (non-goal); Kleiber ¾ scaling; a live decay clock;
glass iron pickup on remelt; per-channel underwater light; seeded lightning (still drawn — a finding); leached
nitrate's fate; encumbrance recovery; capping a well; the clock-check script; A17/A18 (proposed); guarantees of
play P1–P9 (unconfirmed).
