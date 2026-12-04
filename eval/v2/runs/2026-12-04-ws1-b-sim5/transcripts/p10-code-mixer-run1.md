# p10-code-mixer · run 1

**Goal:** A good-sounding hot-swap build around RM400.
**Satisfied when:** A compatible hot-swap build at or under about RM400 is shown, and the reply understood the mixed-language request (it doesn't ask him to repeat in English).

## Turn 1 · search

**Customer:** mau keyboard 声音好听 hot-swap around 400 ringgit boleh?

**App:** No validated build found  
We couldn't put together a complete build for that from the current catalog.  
Nothing in the catalog currently matches that combination of preferences.  
Try adding a detail or two — a layout, a budget, or how it should sound — and I'll look again.

**Screen:**  
No builds on screen.

_persona thought: hope got good hot-swap options around 400_ · /api/recommendations 3858 ms (openai)

## Turn 2 · search

**Customer:** hot swap keyboard budget 400 rm, value and nice sound, simple layout

**App:** (3 build cards shown; no other reply text)

**Screen:**  
Build 1 (selected): GMK67 65% Plastic Case with MMD Princess Linear V3 Switch, total RM291. Parts: case GMK67 65% Plastic Case; pcb GMK67 65% Tri-Mode Hotswap PCB; plate GMK67 65% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer GMK67 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 2: Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM331. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer Zuoya GMK61 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 3: Zuoya GMK104 Full-Size ABS Case with Outemu Silent Peach V2 Linear Switch, total RM391. Parts: case Zuoya GMK104 Full-Size ABS Case; pcb Zuoya GMK104 Full-Size Tri-Mode Hotswap PCB; plate Zuoya GMK104 Full-Size Polycarbonate Plate; switch Outemu Silent Peach V2 Linear Switch; keycap Pudding OEM PBT Keycaps; stabilizer Zuoya GMK104 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."

_persona thought: no build at all? try more details._ · /api/recommendations 17949 ms (openai)

## Turn 3 · chat

**Customer:** 这个 hot swap ah? 想要声音好听，哪一个声音比较好？

**App:** Yes, all three builds use hot-swap PCBs for easy switch changes. For sound, the MMD Princess Linear V3 in Builds 1 and 2 offers a creamy, smooth sound that's quite pleasant. Build 3's Outemu Silent Peach V2 switches are quieter, great if you want silent typing. If you want a satisfying sound that's not loud, I personally like the creamy profile in Builds 1 and 2.  
[Part chips under Meg's reply: GMK67 65% Tri-Mode Hotswap PCB · Zuoya GMK61 60% Tri-Mode Hotswap PCB · Zuoya GMK104 Full-Size Tri-Mode Hotswap PCB · MMD Princess Linear V3 Switch]

**Screen:**  
Build 1 (selected): GMK67 65% Plastic Case with MMD Princess Linear V3 Switch, total RM291. Parts: case GMK67 65% Plastic Case; pcb GMK67 65% Tri-Mode Hotswap PCB; plate GMK67 65% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer GMK67 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 2: Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM331. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer Zuoya GMK61 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 3: Zuoya GMK104 Full-Size ABS Case with Outemu Silent Peach V2 Linear Switch, total RM391. Parts: case Zuoya GMK104 Full-Size ABS Case; pcb Zuoya GMK104 Full-Size Tri-Mode Hotswap PCB; plate Zuoya GMK104 Full-Size Polycarbonate Plate; switch Outemu Silent Peach V2 Linear Switch; keycap Pudding OEM PBT Keycaps; stabilizer Zuoya GMK104 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."

_persona thought: need to know which sounds better before decide._ · /api/keybot 3871 ms (openai)

## Turn 4 · refine

**Customer:** clicks smaller

**App:** Smaller: Moved to the Zuoya GMK61 60% ABS Case, +RM63

**Screen:**  
Build 1 (selected): Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM354. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer SP-Star Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 2: Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM364. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer FLCMMK Fulin V3 Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 3: Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM331. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer Zuoya GMK61 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."

_persona thought: prefer smaller, maybe 60% better_ · /api/recommendations/refine 60 ms (openai)

## Turn 5 · chat

**Customer:** 3rd build RM331 sounds good, but stabilizer ok? 声音会好吗?

**App:** Good news — every part in Build 3, including the Zuoya GMK61 Plate-Mounted Stabilizers, fits perfectly together. The stabilizers, paired with creamy MMD Princess Linear V3 switches, should sound smooth and pleasant. For the best sound, consider tuning the stabilizers with some lube, which really sharpens the feel and quiets any rattle.  
[Part chips under Meg's reply: Zuoya GMK61 Kit Plate-Mounted Stabilizers]

**Screen:**  
Build 1 (selected): Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM354. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer SP-Star Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 2: Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM364. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer FLCMMK Fulin V3 Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 3: Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM331. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer Zuoya GMK61 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."

_persona thought: checking stabilizer quality and sound_ · /api/keybot 7243 ms (openai)

## Turn 6 · accept

**Customer:** accepts build 3

**App:** -

**Screen:**  
Build 1 (selected): Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM354. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer SP-Star Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 2: Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM364. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer FLCMMK Fulin V3 Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."  
Build 3: Zuoya GMK61 60% ABS Case with MMD Princess Linear V3 Switch, total RM331. Parts: case Zuoya GMK61 60% ABS Case; pcb Zuoya GMK61 60% Tri-Mode Hotswap PCB; plate Zuoya GMK61 60% Polycarbonate Plate; switch MMD Princess Linear V3 Switch; keycap Pudding OEM PBT Keycaps; stabilizer Zuoya GMK61 Kit Plate-Mounted Stabilizers. Card says: "This build passed deterministic compatibility validation before being recommended."

_persona thought: Build 3 fits budget and sound needs, good enough for me._ · no app call

**Ended with:** accept