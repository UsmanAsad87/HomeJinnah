# Jinnah Garden House — 30 ft × 60 ft

**A design study for Plot 30′ × 60′, Jinnah Garden (FECHS), Islamabad**
Ground + First + Mumty · 6.62 marla · "antique, modern and elegant"

---

## 1. How to view the model

**Double-click `index.html`.** That's it.

The model opens in any modern browser (Chrome, Edge, Safari, Firefox) straight from
the folder on your computer. Everything it needs — the 3D engine, the camera
controls, the textures — is stored inside this folder. **No internet connection is
required**, and nothing is uploaded anywhere.

### If your browser blocks local files

Some browsers tighten security around files opened directly from disk. If the page
loads black or empty, serve the folder over a local web address instead. Open
Terminal and paste this single line:

```
cd /Users/usman/HomeJinnah && python3 -m http.server 8080
```

Then open **http://localhost:8080** in your browser. Press `Ctrl + C` in Terminal
when you are finished to shut the little server down.

### What's in the folder

| Folder / file | What it is |
| --- | --- |
| `index.html` | The page you open. Start here. |
| `lib/` | The vendored 3D engine (three.js) and camera controls. Do not edit. |
| `src/plan.js` | **The architectural program** — every room, wall, door and level height. |
| `src/textures.js` | Procedurally drawn materials: marble, sandstone, teak, plaster, jali. |
| `src/builders.js` | The construction kit: walls, arches, columns, stairs, domes. |
| `README.md` | This document. |

---

## 2. Controls cheat sheet

### Mouse and trackpad

| Action | Result |
| --- | --- |
| **Left-click + drag** | Orbit around the house |
| **Right-click + drag** (or two-finger drag) | Pan / slide the view sideways |
| **Scroll wheel** (or pinch) | Zoom in and out |
| **Click a room** | Selects it and shows its name, size and area |
| **Double-click a floor** | Drops the camera to that spot |

### Keyboard

| Key | Result |
| --- | --- |
| `1` | Isolate the **Ground Floor** |
| `2` | Isolate the **First Floor** |
| `3` | Isolate the **Mumty and roof terrace** |
| `0` | Show the whole house again |
| `R` | Show / hide the roof and upper slabs (doll's-house cutaway) |
| `V` | Cycle the preset viewpoints — street, front lawn, rear court, aerial |
| `L` | Toggle the lighting between morning, afternoon and evening |
| `H` | Show / hide the on-screen help panel |

### Walkthrough mode

| Key | Result |
| --- | --- |
| `F` | Enter (or leave) **first-person walkthrough** — eye height, human scale |
| `W` `A` `S` `D` | Walk forward, left, back, right |
| **Move the mouse** | Look around |
| `Shift` (held) | Walk faster |
| `Space` / `C` | Rise / descend (useful for hopping to the roof terrace) |
| `Esc` | Return to the orbiting view |

> The on-screen help panel (`H`) always lists the live keys for the version you have
> in front of you — treat it as the final word if anything here differs.

---

## 3. The brief and the architectural idea

The brief was three words: **antique, modern and elegant.** Those pull in opposite
directions, and the house is designed around that tension rather than around a
compromise between them.

**The antique lives on the outside and in the details.** From the street you read a
composition that would be at home in Lahore or Bahawalpur: an **arcaded car porch**
of round arches on fluted columns, a deep **jharoka** — the projecting first-floor
bay — riding 3 ft out over the porch on **carved corbels**, its openings filled with
**pierced jali screens** that throw a moving lattice of light across the master
bedroom floor all afternoon. Horizontal **sandstone banding** wraps the plaster at
plinth, sill and cornice level, tying the two floors into one mass. A pair of small
domed **chhatri kiosks** sit at the parapet corners, and a stone string course runs
the length of the front elevation. The entrance is a single tall arch with double-leaf
teak doors.

**The modern lives on the inside and in the plan.** Behind that traditional face the
ground floor is essentially one continuous space. The entrance lobby, the TV lounge
and the dining area flow into each other through a 10 ft **cased opening** with no
door in it. The kitchen opens through a pantry rather than down a corridor. Glazing
is large — twin 5 ft arched windows to the drawing room, a 6 ft window from the guest
suite onto the rear court, a 6 ft opening from the lounge — so the house is
daylit from both the front lawn and the rear court, front to back, all day.

**The elegance is the double-height atrium.** An 8 ft × 8 ft void is cut through
the first-floor slab above the lounge seating bay, opening it to 25 ft of clear
height and a roof skylight. The upper lounge on the first floor becomes a gallery
running around three sides of that void, so the family can talk between floors. The
landlocked centre of a 30 ft-wide plot — normally the darkest and deadest part of any
Islamabad row house — becomes the brightest and most social room in this one.

The circulation is deliberately simple: one 10 ft × 14 ft stair core stacked
identically on all three levels, hard against the right party wall, skylit from the
mumty above. Every level is entered from the same place, which is what lets the rest
of the plan stay open.

**The vertical stack**

| Level | Finished floor | Clear height | Notes |
| --- | --- | --- | --- |
| Plinth | +2 ft 0 in | — | House raised 2 ft above natural ground |
| Ground Floor | +2 ft 0 in | 11 ft 6 in | Ceiling at +13 ft 6 in, 1 ft slab |
| First Floor | +14 ft 6 in | 11 ft 0 in | Ceiling at +25 ft 6 in, 1 ft slab |
| Roof terrace | +26 ft 6 in | open | 3 ft 6 in parapet all round |
| Mumty | +26 ft 6 in | 9 ft 6 in | Slab at +36 ft, tanks to +37 ft |

Overall height to the top of the water tanks: **37 ft**, comfortably inside a
Ground + First + Mumty envelope.

---

## 4. Room schedule

Areas are gross, measured to wall centre-lines, in square feet.
*OTS = open to sky.*

### Ground Floor

| Room | Size (ft) | Area (sq ft) | Notes |
| --- | --- | ---: | --- |
| Drawing / Guest Room | 16 × 16 | 256 | Formal reception, twin arched windows to street |
| TV Lounge & Dining | 20 × 12 | 240 | Double-height atrium over the seating bay |
| Bedroom 1 (Guest) | 14 × 12 | 168 | Ground-floor suite for elders / guests |
| Bath 1 | 6 × 12 | 72 | Attached bath to Bedroom 1 |
| Kitchen | 10 × 12 | 120 | L-counter, island, window onto rear court |
| Pantry / Store | 10 × 6 | 60 | Dry store between stair and kitchen |
| Entrance Lobby | 14 × 8 | 112 | Double-leaf teak entrance door under an arch |
| Staircase | 10 × 14 | 140 | Dog-leg stair, stone treads, wrought-iron balustrade |
| Powder Room | 6 × 5 | 30 | Guest WC off the entrance lobby |
| Store | 6 × 3 | 18 | Coats and general store |
| **Covered subtotal** | | **1,216** | |
| Car Porch *(OTS)* | 14 × 16 | 224 | Two cars, arched arcade, open to front lawn |
| Rear Court *(OTS)* | 30 × 6 | 180 | Mandatory rear open space — laundry + ventilation |
| **Open subtotal** | | **404** | |

### First Floor

| Room | Size (ft) | Area (sq ft) | Notes |
| --- | --- | ---: | --- |
| Master Bedroom | 16 × 19 | 304 | 3 ft jharoka cantilever over the street, jali screens |
| Master Bath | 6 × 8 | 48 | Twin vanity, walk-in shower |
| Dressing | 6 × 6 | 36 | Walk-in wardrobe |
| Bedroom 2 | 14 × 17 | 238 | French doors onto the front terrace |
| Bedroom 3 | 16 × 10 | 160 | Rear bedroom with attached bath |
| Bath 3 | 6 × 10 | 60 | Attached to Bedroom 3 |
| Bath 2 | 6 × 8 | 48 | Shared bath |
| Upper Lounge | 14 × 12 | 168 | Family gallery around the atrium void |
| Study / Home Office | 10 × 8 | 80 | Opens to the rear balcony |
| Staircase | 10 × 14 | 140 | Upper flight + landing, skylit |
| *less* Atrium void | 8 × 8 | −64 | Open to the lounge 25 ft below |
| **Covered subtotal** | | **1,218** | |
| Front Terrace *(OTS)* | 14 × 9 | 126 | Open terrace over the car porch, timber pergola |
| Rear Balcony *(OTS)* | 8 × 10 | 80 | Glass-and-brass balustrade over the rear court |
| **Open subtotal** | | **206** | |

### Mumty / Roof Level

| Space | Size (ft) | Area (sq ft) | Notes |
| --- | --- | ---: | --- |
| Stair Mumty | 10 × 14 | 140 | Stair enclosure + overhead water tanks above |
| Roof Room / Store | 6 × 14 | 84 | Optional servant room / roof store |
| **Covered subtotal** | | **224** | |
| Roof Terrace (west) | 14 × 48 | 672 | Pergola, planters, evening seating |
| Roof Terrace (east) | 16 × 18 | 288 | Solar array + water-harvesting recharge point |
| Roof Terrace (north) | 16 × 16 | 256 | Front roof deck over the master suite |
| **Open subtotal** | | **1,216** | |

### Totals

| | Area (sq ft) |
| --- | ---: |
| Plot | 1,800 (6.62 marla) |
| Maximum permitted ground footprint (30 × 48) | 1,440 |
| Ground Floor covered | 1,216 |
| First Floor covered | 1,218 |
| Mumty covered | 224 |
| **Total covered area** | **2,658** |
| Ground coverage of the plot | 67.6 % |

The ground floor uses 1,216 sq ft of its 1,440 sq ft allowance. The remaining
224 sq ft is exactly the car porch — open on three sides and unroofed at ground
level — so the permitted footprint is fully used without a single square foot of
enclosure exceeding it.

**Bedroom count:** 3 bedrooms with attached baths (one on the ground floor for
elders or guests), plus a study that converts to a fourth, plus an optional roof
room. 5 bathrooms including the powder room.

---

## 5. Bylaw compliance (CDA / FECHS)

| Requirement | How this design satisfies it |
| --- | --- |
| **6 ft mandatory front open space** | The building line is held at Z = 6 ft from the front boundary across the full 30 ft width. The front lawn and the drive apron occupy that strip. |
| **6 ft mandatory rear open space** | The building stops at Z = 54 ft, leaving a full-width 30 × 6 ft rear court (180 sq ft), open to sky, used for laundry, ventilation and service access. |
| **Side setbacks — non-corner plot** | None required. This is an intermediate plot, so 9 in party walls sit directly on the left and right boundaries at X = 0 and X = 30, shared with the neighbours. All habitable rooms take light from the front, the rear or the atrium skylight — **no room depends on a side window**, so the design is unaffected if either neighbour builds up to the line. |
| **Maximum ground footprint 30 × 48 = 1,440 sq ft** | Total ground-level envelope is exactly 1,440 sq ft, of which 1,216 sq ft is enclosed and 224 sq ft is the open car porch. Nothing projects beyond the envelope at ground level. |
| **Height limit: Ground + First + Mumty** | Three levels only. Ground 11 ft 6 in clear, First 11 ft 0 in clear, roof terrace at +26 ft 6 in, mumty 9 ft 6 in clear with tanks topping out at +37 ft. No fourth storey. |
| **3 ft first-floor cantilever permitted over the front** | The jharoka projects exactly 3 ft — the first floor front wall sits at Z = 3 ft where the ground floor sits at Z = 6 ft. 3 ft of clear front open space remains below it. No projection anywhere over the rear or the party lines. |
| **Rainwater harvesting / recharge well** | Roof terrace drainage is collected at the east terrace recharge point and routed to a recharge well in the rear court. Mark the well location and bore depth on the submission drawings; the society requires it before completion. |
| **PCATP-registered architect stamp** | **Required.** Drawings must be prepared and stamped by an architect registered with the Pakistan Council of Architects and Town Planners before they are submitted to the FECHS Jinnah Garden society office for approval. This model carries no stamp and is not a submission document. |
| **Neighbour NOC for a basement** | No basement is modelled. If one is added later, a No Objection Certificate from **both** adjoining plot owners is required, along with a shoring and dewatering method statement, because excavation goes below the neighbouring party-wall footings. |
| **Water tanks and services** | Overhead tanks are on the mumty slab at +36 to +37 ft, screened by the parapet. Underground tank and septic/sewer connection sit in the front open space — confirm the society's connection point before finalising levels. |

---

## 6. What this is — and what it is not

**This is** a design study and a massing-and-space model. It is here so you can walk
through the house before it exists: judge whether the lounge feels big enough,
whether the atrium is worth the floor area it costs, whether the drawing room gets
the morning light you want, whether the stair lands where you expect it to.
The dimensions are real, the setbacks are real, the room sizes are real, and the
areas quoted above are arithmetically correct to the centre-lines of the walls.

**This is not:**

- a stamped construction drawing set;
- a structural design — no columns have been sized, no beams designed, no
  foundations laid out, no reinforcement detailed, and nothing has been checked
  against seismic Zone 2B requirements;
- a plumbing, drainage, water-supply or sewerage design;
- an electrical, lighting or earthing design;
- an HVAC or ventilation design;
- a cost estimate or a bill of quantities;
- a survey — the plot is assumed to be a clean, level 30 × 60 ft rectangle. It will
  not be. Have it surveyed.

Finishes, furniture and planting in the model are indicative and are there to give
the eye scale and warmth, not to specify products.

**Before anyone builds from this**, a PCATP-registered architect and a registered
structural engineer must produce a full, approved drawing set based on an actual
site survey and soil investigation. Treat this model as a well-argued brief to hand
them, not as a substitute for them.

---

## 7. How to customise

**Everything about the layout lives in one file: `src/plan.js`.** You do not need to
touch `builders.js` or `textures.js` — they only read what `plan.js` tells them. Open
it in any plain-text editor.

Inside you will find:

| Block | What it controls |
| --- | --- |
| `PLOT`, `ENV` | Plot size and the buildable envelope (the setbacks). |
| `Y` | Every level height — plinth, ceilings, roof, mumty, parapet. |
| `T` | Wall thicknesses: `ext` 9 in, `party` 9 in, `int` 6 in, `thin` 4.5 in. |
| `ATRIUM`, `STAIR` | The double-height void and the stair core rectangles. |
| `ROOMS` | Every room, as a rectangle `{x1, z1, x2, z2}` plus a name and a note. |
| `WALLS` | Every wall, as a line from point `a` to point `b`, with its openings. |

Two conventions to keep in mind:

- **Coordinates are in feet.** `x` runs 0 → 30 across the plot; `z` runs 0 → 60 from
  the street (Z = 0) to the rear boundary (Z = 60).
- **An opening's `at` value is measured along its own wall, starting from point `a`.**
  So `D(6, 2.5, 7)` on a wall that starts at `[14, 42]` means a 2 ft 6 in wide,
  7 ft high door whose centre is 6 ft along the wall — at Z = 48.

### Worked example: widen the ground-floor guest bedroom by 1 ft

Bedroom 1 is 14 ft wide and its attached Bath 1 is 6 ft. Say you want the bedroom at
15 ft and the bath at 5 ft. The wall between them currently runs along X = 14, so
three lines move — and they all move to 15.

**1. The bedroom rectangle**, in `ROOMS.ground`:

```js
{ n: 'Bedroom 1 (Guest)',    x1: 0,  z1: 42, x2: 14, z2: 54, ... }
//                                           ^^^^^^  change to  x2: 15
```

**2. The bathroom rectangle**, the very next line:

```js
{ n: 'Bath 1',               x1: 14, z1: 42, x2: 20, z2: 54, ... }
//                           ^^^^^^^  change to  x1: 15
```

**3. The wall itself**, in `WALLS.ground`:

```js
{ a: [14, 42], b: [14, 54], t: T.int, o: [D(6, 2.5, 7)] },   // bedroom 1 | bath 1
//    ^^         ^^          change both 14s to 15
```

Save the file and refresh the browser. The wall, its door, the floor plate, the
labels and the area figures all follow automatically — the door stays 6 ft along the
wall from Z = 42, so it does not need touching.

### The rule to remember

**Room rectangles and wall lines are two separate lists that must agree.** If you
move a wall, move every room edge that sits on it. If a room looks like it has no
wall, or a wall floats through the middle of a room, that is the mistake — go back
and make the numbers match.

### Adding an opening

Append one of the shorthand helpers to a wall's `o: [ ]` array:

```js
D(at, w, h)              // door
AD(at, w, h)             // arched doorway
WIN(at, w, h, sill)      // rectangular window
AWIN(at, w, h, sill)     // arched window
CASED(at, w, h)          // cased opening — no leaf, no glass
```

For example, adding `WIN(4, 4, 5, 3)` to the rear wall gives a 4 ft × 5 ft window
with its sill 3 ft above the floor, centred 4 ft along that wall.

### If something breaks

Nothing you do in `plan.js` can harm the model permanently. If a change goes wrong,
undo it and refresh. If the page goes blank, press `F12` to open the browser console
— a mistyped comma or a missing bracket will be named there, with the line number.

---

*Prepared as a design study for the client. Not for construction.*
