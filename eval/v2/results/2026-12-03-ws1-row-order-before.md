# WS1 row-order check: before (2026-12-03)

Script: `scripts/v2/row-order-check.ts`. Structured-intent path, deterministic, no network.
Orders: seed, reversed, 5 seeded shuffles. Cell = top-3 build prices (RM); NONE = no build.
Switch window = sound profile of each switch candidate (none = no profile recorded).

## frozen catalogue (60 parts)

### 65% under RM350

| order | top-3 prices | build ids identical to seed | switch window |
|---|---|---|---|
| seed | 313.8, 290.8, 304 | yes | thocky/thocky/silent/thocky/clacky/creamy |
| reversed | 348.8 | **no** | neutral/neutral/silent/neutral/creamy/clacky |
| shuffle1 | 313.8, 290.8, 304 | yes | silent/thocky/silent/neutral/clacky/creamy |
| shuffle2 | 290.8, 323.8, 281 | **no** | creamy/silent/neutral/thocky/clacky/thocky |
| shuffle3 | 290.8, 298.5, 323.8 | **no** | thocky/neutral/thocky/neutral/clacky/creamy |
| shuffle4 | 313.8, 290.8, 304 | yes | silent/thocky/thocky/creamy/clacky/thocky |
| shuffle5 | 346 | **no** | neutral/clacky/thocky/silent/neutral/thocky |

### creamy 65% gaming

| order | top-3 prices | build ids identical to seed | switch window |
|---|---|---|---|
| seed | 313.8, 534.8, 323.8 | yes | creamy |
| reversed | 358.8, 534.8, 368.8 | **no** | creamy |
| shuffle1 | 313.8, 534.8, 367.8 | **no** | creamy |
| shuffle2 | 323.8, 534.8, 377.8 | **no** | creamy |
| shuffle3 | 323.8, 534.8, 377.8 | **no** | creamy |
| shuffle4 | 313.8, 544.8, 323.8 | **no** | creamy |
| shuffle5 | 348.8, 534.8, 358.8 | **no** | creamy |

### silent office

| order | top-3 prices | build ids identical to seed | switch window |
|---|---|---|---|
| seed | 563, 358, 398 | yes | silent/silent |
| reversed | NONE | **no** | silent/silent |
| shuffle1 | 602, 381, 596 | **no** | silent/silent |
| shuffle2 | 612, 566, 666 | **no** | silent/silent |
| shuffle3 | 436, 556, 577 | **no** | silent/silent |
| shuffle4 | 563, 468, 568 | **no** | silent/silent |
| shuffle5 | 546, 567, 566 | **no** | silent/silent |

### 75%, no budget

| order | top-3 prices | build ids identical to seed | switch window |
|---|---|---|---|
| seed | 523.8, 533.8, 577.8 | yes | thocky/thocky/silent/thocky/clacky/creamy |
| reversed | 523.8, 531.5, 533.8 | **no** | neutral/neutral/silent/neutral/creamy/clacky |
| shuffle1 | 523.8, 533.8, 577.8 | yes | silent/thocky/silent/neutral/clacky/creamy |
| shuffle2 | 523.8, 533.8, 577.8 | yes | creamy/silent/neutral/thocky/clacky/thocky |
| shuffle3 | 523.8, 531.5, 533.8 | **no** | thocky/neutral/thocky/neutral/clacky/creamy |
| shuffle4 | 523.8, 533.8, 577.8 | yes | silent/thocky/thocky/creamy/clacky/thocky |
| shuffle5 | 531.5, 541.5, 585.5 | **no** | neutral/clacky/thocky/silent/neutral/thocky |

### GMK67 kit, under RM400

| order | top-3 prices | build ids identical to seed | switch window |
|---|---|---|---|
| seed | 290.8, 281, 288 | yes | thocky/thocky/silent/thocky/clacky/creamy |
| reversed | 313.8, 321.5, 323.8 | **no** | neutral/neutral/silent/neutral/creamy/clacky |
| shuffle1 | 313.8, 290.8, 304 | **no** | silent/thocky/silent/neutral/clacky/creamy |
| shuffle2 | 323.8, 290.8, 281 | **no** | creamy/silent/neutral/thocky/clacky/thocky |
| shuffle3 | 323.8, 290.8, 298.5 | **no** | thocky/neutral/thocky/neutral/clacky/creamy |
| shuffle4 | 290.8, 281, 288 | yes | silent/thocky/thocky/creamy/clacky/thocky |
| shuffle5 | 321.5, 298.5, 288 | **no** | neutral/clacky/thocky/silent/neutral/thocky |

## full catalogue (106 parts)

### 65% under RM350

| order | top-3 prices | build ids identical to seed | switch window |
|---|---|---|---|
| seed | 313.8, 290.8, 304 | yes | thocky/thocky/silent/thocky/clacky/creamy |
| reversed | NONE | **no** | clacky/clacky/creamy/clacky/none/creamy |
| shuffle1 | 288, 311, 321 | **no** | thocky/thocky/creamy/clacky/silent/thocky |
| shuffle2 | 325.8 | **no** | neutral/creamy/clacky/thocky/none/thocky |
| shuffle3 | 288, 311, 321 | **no** | neutral/clacky/clacky/creamy/clacky/thocky |
| shuffle4 | 321.5, 331.5, 318 | **no** | thocky/neutral/none/none/clacky/neutral |
| shuffle5 | 313.8, 321.5, 290.8 | **no** | creamy/creamy/thocky/clacky/neutral/silent |

### creamy 65% gaming

| order | top-3 prices | build ids identical to seed | switch window |
|---|---|---|---|
| seed | 313.8, 534.8, 323.8 | yes | creamy/creamy/none/none/none/none |
| reversed | 391, 567, 401 | **no** | creamy/none/creamy/none/none/none |
| shuffle1 | 313.8, 534.8, 323.8 | yes | creamy/none/none/creamy/creamy/none |
| shuffle2 | 358.8, 534.8, 412.8 | **no** | creamy/none/none/creamy/creamy/none |
| shuffle3 | 313.8, 534.8, 323.8 | yes | creamy/none/creamy/none/none/none |
| shuffle4 | 332, 553, 342 | **no** | none/none/none/creamy/none/creamy |
| shuffle5 | 313.8, 534.8, 323.8 | yes | creamy/creamy/none/none/creamy/none |

### silent office

| order | top-3 prices | build ids identical to seed | switch window |
|---|---|---|---|
| seed | 563, 358, 398 | yes | silent/silent |
| reversed | 513.05, 513.05, 513.05 | **no** | silent/silent |
| shuffle1 | 615, 656, 625 | **no** | silent/silent |
| shuffle2 | 556, 577, 601 | **no** | silent/silent |
| shuffle3 | 676, 575, 686 | **no** | silent/silent |
| shuffle4 | 612, 666, 706 | **no** | silent/silent |
| shuffle5 | 490, 473.05, 413 | **no** | silent/silent |

### 75%, no budget

| order | top-3 prices | build ids identical to seed | switch window |
|---|---|---|---|
| seed | 341.85, 523.8, 351.85 | yes | thocky/thocky/silent/thocky/clacky/creamy |
| reversed | 471.05, 653, 471.05 | **no** | clacky/clacky/creamy/clacky/none/creamy |
| shuffle1 | 393.05, 575, 403.05 | **no** | thocky/thocky/creamy/clacky/silent/thocky |
| shuffle2 | 341.85, 523.8, 351.85 | yes | neutral/creamy/clacky/thocky/none/thocky |
| shuffle3 | 413.05, 595, 423.05 | **no** | neutral/clacky/clacky/creamy/clacky/thocky |
| shuffle4 | 349.55, 531.5, 359.55 | **no** | thocky/neutral/none/none/clacky/neutral |
| shuffle5 | 395.85, 577.8, 403.55 | **no** | creamy/creamy/thocky/clacky/neutral/silent |

### GMK67 kit, under RM400

| order | top-3 prices | build ids identical to seed | switch window |
|---|---|---|---|
| seed | 290.8, 281, 288 | yes | thocky/thocky/silent/thocky/clacky/creamy |
| reversed | NONE | **no** | clacky/clacky/creamy/clacky/none/creamy |
| shuffle1 | 342, 375, 363 | **no** | thocky/thocky/creamy/clacky/silent/thocky |
| shuffle2 | 323.8, 290.8, 325.8 | **no** | neutral/creamy/clacky/thocky/none/thocky |
| shuffle3 | 362, 395, 390 | **no** | neutral/clacky/clacky/creamy/clacky/thocky |
| shuffle4 | 298.5, 331.5, 328 | **no** | thocky/neutral/none/none/clacky/neutral |
| shuffle5 | 344.8, 377.8, 385.5 | **no** | creamy/creamy/thocky/clacky/neutral/silent |

**Summary:** 10 of 10 intent × catalogue cases give different builds depending on row order.
