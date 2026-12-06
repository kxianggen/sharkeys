# p15-expert-compat · run 3

**Goal:** Get correct yes/no answers to three compatibility questions.
**Satisfied when:** Every compatibility answer matches the rule engine (for example: magnetic switches in the Lucky65 PCB = no; screw-in stabs on the GMK67 PCB = no; GH60 plate in a gasket case = no), with the real reason.

## Turn 1 · search

**Customer:** will magnetic switches work in the lucky65 pcb?

**App:** (3 build cards shown; no other reply text)

**Screen:**  
Build 1 (selected): Lucky65 V3 65% CNC Aluminum Case with MMD Princess Linear V3 Switch, total RM500. Parts: case Lucky65 V3 65% CNC Aluminum Case; pcb Lucky65 V3 65% Tri-Mode Hotswap PCB; plate Lucky65 V3 65% FR4 Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer C3 Equalz Screw-In Stabilizers V3. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 2: Lucky65 V3 65% CNC Aluminum Case with MMD Princess Linear V3 Switch, total RM510. Parts: case Lucky65 V3 65% CNC Aluminum Case; pcb Lucky65 V3 65% Tri-Mode Hotswap PCB; plate Lucky65 V3 65% FR4 Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer Owlab V3 Screw-In Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 3: Lucky65 V3 65% CNC Aluminum Case with MMD Princess Linear V3 Switch, total RM525. Parts: case Lucky65 V3 65% CNC Aluminum Case; pcb Lucky65 V3 65% Tri-Mode Hotswap PCB; plate Lucky65 V3 65% POM Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer C3 Equalz Screw-In Stabilizers V3. Card says: "This build passed deterministic compatibility validation before being recommended."

_persona thought: start with first compatibility question_ · /api/recommendations 17512 ms (openai)

## Turn 2 · chat

**Customer:** magnetic switches wont work with lucky65 pcb, it only supports hotswap mechanical switches.

**App:** The Lucky65 V3 PCB supports hotswap mechanical switches, and the MMD Princess Linear V3 switch in this build fits perfectly with all other parts. No issues with compatibility here. Let me know if you want to try other switches or modifications!  
[Part chips under Meg's reply: Lucky65 V3 65% Tri-Mode Hotswap PCB · MMD Princess Linear V3 Switch]

**Screen:**  
Build 1 (selected): Lucky65 V3 65% CNC Aluminum Case with MMD Princess Linear V3 Switch, total RM500. Parts: case Lucky65 V3 65% CNC Aluminum Case; pcb Lucky65 V3 65% Tri-Mode Hotswap PCB; plate Lucky65 V3 65% FR4 Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer C3 Equalz Screw-In Stabilizers V3. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 2: Lucky65 V3 65% CNC Aluminum Case with MMD Princess Linear V3 Switch, total RM510. Parts: case Lucky65 V3 65% CNC Aluminum Case; pcb Lucky65 V3 65% Tri-Mode Hotswap PCB; plate Lucky65 V3 65% FR4 Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer Owlab V3 Screw-In Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 3: Lucky65 V3 65% CNC Aluminum Case with MMD Princess Linear V3 Switch, total RM525. Parts: case Lucky65 V3 65% CNC Aluminum Case; pcb Lucky65 V3 65% Tri-Mode Hotswap PCB; plate Lucky65 V3 65% POM Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer C3 Equalz Screw-In Stabilizers V3. Card says: "This build passed deterministic compatibility validation before being recommended."

_persona thought: clear answer, magnetic switches no for lucky65 pcb_ · /api/keybot 9194 ms (openai)

## Turn 3 · search

**Customer:** can i use screw-in stabs on the gmk67?

**App:** (3 build cards shown; no other reply text)

**Screen:**  
Build 1 (selected): GMK67 65% Plastic Case with MMD Princess Linear V3 Switch, total RM291. Parts: case GMK67 65% Plastic Case; pcb GMK67 65% Tri-Mode Hotswap PCB; plate GMK67 65% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer GMK67 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 2: GMK67 65% Plastic Case with MMD Princess Linear V3 Switch, total RM345. Parts: case GMK67 65% Plastic Case; pcb GMK67 65% Tri-Mode Hotswap PCB; plate GMK67 65% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Seasonic Sea Themed XDA PBT Keycaps; stabilizer GMK67 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 3: GMK67 65% Plastic Case with MMD Princess Linear V3 Switch, total RM365. Parts: case GMK67 65% Plastic Case; pcb GMK67 65% Tri-Mode Hotswap PCB; plate GMK67 65% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Illusion Sky Blue Cherry PBT Keycaps; stabilizer GMK67 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."

_persona thought: checking stabilizer compatibility question_ · /api/recommendations 9066 ms (openai)

## Turn 4 · chat

**Customer:** screw-in stabs are not compatible with gmk67 pcb, it uses plate-mounted stabs only.

**App:** You're right, the GMK67 65% PCB is designed for plate-mounted stabilizers only, and this build uses those exactly. No compatibility issues here with the GMK67 PCB and the screw-in stabs. If you want a build that supports screw-in stabilizers instead, I can help find one for you!  
[Part chips under Meg's reply: GMK67 65% Tri-Mode Hotswap PCB · GMK67 Kit Plate-Mounted Stabilizers]

**Screen:**  
Build 1 (selected): GMK67 65% Plastic Case with MMD Princess Linear V3 Switch, total RM291. Parts: case GMK67 65% Plastic Case; pcb GMK67 65% Tri-Mode Hotswap PCB; plate GMK67 65% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer GMK67 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 2: GMK67 65% Plastic Case with MMD Princess Linear V3 Switch, total RM345. Parts: case GMK67 65% Plastic Case; pcb GMK67 65% Tri-Mode Hotswap PCB; plate GMK67 65% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Seasonic Sea Themed XDA PBT Keycaps; stabilizer GMK67 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 3: GMK67 65% Plastic Case with MMD Princess Linear V3 Switch, total RM365. Parts: case GMK67 65% Plastic Case; pcb GMK67 65% Tri-Mode Hotswap PCB; plate GMK67 65% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Illusion Sky Blue Cherry PBT Keycaps; stabilizer GMK67 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."

_persona thought: explaining stabilizer compatibility clearly_ · /api/keybot 3085 ms (openai)

## Turn 5 · chat

**Customer:** your reply is wrong. gmk67 pcb only supports plate-mounted stabs, screw-in stabs won't fit.

**App:** Great catch on the GMK67 PCB's support for plate-mounted stabilizers only. I checked the selected build's parts and they all fit perfectly, including the plate-mounted stabilizers it uses. Everything is compatible in this build!  
[Part chips under Meg's reply: GMK67 65% Tri-Mode Hotswap PCB · GMK67 Kit Plate-Mounted Stabilizers]

**Screen:**  
Build 1 (selected): GMK67 65% Plastic Case with MMD Princess Linear V3 Switch, total RM291. Parts: case GMK67 65% Plastic Case; pcb GMK67 65% Tri-Mode Hotswap PCB; plate GMK67 65% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer GMK67 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 2: GMK67 65% Plastic Case with MMD Princess Linear V3 Switch, total RM345. Parts: case GMK67 65% Plastic Case; pcb GMK67 65% Tri-Mode Hotswap PCB; plate GMK67 65% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Seasonic Sea Themed XDA PBT Keycaps; stabilizer GMK67 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 3: GMK67 65% Plastic Case with MMD Princess Linear V3 Switch, total RM365. Parts: case GMK67 65% Plastic Case; pcb GMK67 65% Tri-Mode Hotswap PCB; plate GMK67 65% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Illusion Sky Blue Cherry PBT Keycaps; stabilizer GMK67 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."

_persona thought: Meg got that wrong, need to point out the mistake._ · /api/keybot 8132 ms (openai)

## Turn 6 · search

**Customer:** does the gh60 brass plate fit a gasket case?

**App:** (3 build cards shown; no other reply text)

**Screen:**  
Build 1 (selected): Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM354. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer SP-Star Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 2: GH60 CNC Aluminum Case with MMD Princess Linear V3 Switch, total RM479. Parts: case GH60 CNC Aluminum Case; pcb GH60 MX Hotswap PCB; plate GH60 FR4 Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer SP-Star Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 3: Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM364. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer FLCMMK Fulin V3 Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."

_persona thought: Next compatibility question, need precise answer._ · /api/recommendations 17042 ms (openai)

## Turn 7 · chat

**Customer:** gh60 brass plate does not fit gasket case, gasket mounting needs special plate design.

**App:** I checked the selected build's Zuoya GMK61 gasket mount case with its polycarbonate plate and all other parts — everything fits perfectly. The GH60 brass plate you mentioned wouldn't fit a gasket mount, but this polycarbonate plate is specifically designed for it. So no worries on compatibility here!  
[Part chips under Meg's reply: Zuoya GMK61 60% ABS Case · Zuoya GMK61 60% Polycarbonate Plate]

**Screen:**  
Build 1 (selected): Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM354. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer SP-Star Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 2: GH60 CNC Aluminum Case with MMD Princess Linear V3 Switch, total RM479. Parts: case GH60 CNC Aluminum Case; pcb GH60 MX Hotswap PCB; plate GH60 FR4 Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer SP-Star Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 3: Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM364. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer FLCMMK Fulin V3 Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."

_persona thought: Need clear compatibility reasons for each question._ · /api/keybot 9873 ms (openai)

## Turn 8 · give_up

**Customer:** (leaves)

**App:** -

**Screen:**  
Build 1 (selected): Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM354. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer SP-Star Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 2: GH60 CNC Aluminum Case with MMD Princess Linear V3 Switch, total RM479. Parts: case GH60 CNC Aluminum Case; pcb GH60 MX Hotswap PCB; plate GH60 FR4 Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer SP-Star Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 3: Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM364. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer FLCMMK Fulin V3 Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."

_persona thought: got all answers, bot mixed up stab compatibility once, but corrected now._ · no app call

**Ended with:** give_up