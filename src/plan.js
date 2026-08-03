/* ============================================================================
   plan.js  —  The architectural program for a 30ft x 60ft plot,
               Jinnah Garden (FECHS), Islamabad.

   Coordinate system  (1 world unit = 1 foot)
     X : 0 .. 30   plot width      (0 = left party line, 30 = right party line)
     Z : 0 .. 60   plot depth      (0 = street / front boundary, 60 = rear boundary)
     Y : 0         natural ground level, +Y is up

   Bylaw compliance baked into the geometry:
     - 6 ft mandatory front open space   -> building starts at Z = 6
     - 6 ft mandatory rear open space    -> building ends   at Z = 54
     - no side setback (non-corner plot) -> party walls sit on X = 0 and X = 30
     - max ground footprint  30 x 48     = 1,440 sq ft
     - 3 ft cantilever projection at first floor over the porch/front
     - height limited to Ground + First + Mumty
   ========================================================================== */

const PLOT = {
  width: 30,
  depth: 60,
  frontSetback: 6,
  rearSetback: 6,
  area: 1800,
  marla: 1800 / 272,
};

/* Building envelope */
const ENV = { x1: 0, z1: 6, x2: 30, z2: 54 };

/* ---- Vertical stack -------------------------------------------------------
   plinth 2'-0"  |  GF clear 11'-6"  |  slab 1'-0"
                 |  FF clear 11'-0"  |  slab 1'-0"
                 |  roof terrace     |  mumty 9'-6"  |  slab + tank
--------------------------------------------------------------------------- */
const Y = {
  grade: 0.0,
  plinth: 2.0, // ground floor finished level
  gfWall: 11.5,
  gfCeil: 13.5, // 2.0 + 11.5
  ffFloor: 14.5, // 1 ft slab
  ffWall: 11.0,
  ffCeil: 25.5,
  roof: 26.5, // roof terrace finished level
  mumtyWall: 9.5,
  mumtyCeil: 36.0,
  mumtyTop: 37.0,
  parapet: 3.5,
};

const T = { ext: 0.75, party: 0.75, int: 0.5, thin: 0.375 };

/* Double-height atrium void, cut through the first-floor slab.
   Lights the landlocked TV lounge from a roof skylight. */
const ATRIUM = { x1: 6, z1: 32, x2: 14, z2: 40 };

/* Staircase core — stacks identically on every level */
const STAIR = { x1: 20, z1: 22, x2: 30, z2: 36 };

/* ==========================================================================
   ROOM SCHEDULE
   kind: 'room' | 'wet' | 'open' | 'service' | 'circulation' | 'void'
   ========================================================================== */

const ROOMS = {
  ground: [
    { n: 'Car Porch',            x1: 0,  z1: 6,  x2: 14, z2: 22, kind: 'open',        note: 'Two cars, arched arcade, open to front lawn' },
    { n: 'Drawing / Guest Room', x1: 14, z1: 6,  x2: 30, z2: 22, kind: 'room',        note: 'Formal reception, twin arched windows to street' },
    { n: 'Powder Room',          x1: 0,  z1: 22, x2: 6,  z2: 27, kind: 'wet',         note: 'Guest WC off the entrance lobby' },
    { n: 'Store',                x1: 0,  z1: 27, x2: 6,  z2: 30, kind: 'service',     note: 'Coats and general store' },
    { n: 'Entrance Lobby',       x1: 6,  z1: 22, x2: 20, z2: 30, kind: 'circulation', note: 'Double-leaf teak entrance door under an arch' },
    { n: 'Staircase',            x1: 20, z1: 22, x2: 30, z2: 36, kind: 'circulation', note: 'Dog-leg stair, stone treads, wrought-iron balustrade' },
    { n: 'TV Lounge & Dining',   x1: 0,  z1: 30, x2: 20, z2: 42, kind: 'room',        note: 'Double-height atrium over the seating bay' },
    { n: 'Pantry / Store',       x1: 20, z1: 36, x2: 30, z2: 42, kind: 'service',     note: 'Dry store between stair and kitchen' },
    { n: 'Kitchen',              x1: 20, z1: 42, x2: 30, z2: 54, kind: 'service',     note: 'L-counter, island, window onto rear court' },
    { n: 'Bedroom 1 (Guest)',    x1: 0,  z1: 42, x2: 14, z2: 54, kind: 'room',        note: 'Ground-floor suite for elders / guests' },
    { n: 'Bath 1',               x1: 14, z1: 42, x2: 20, z2: 54, kind: 'wet',         note: 'Attached bath to Bedroom 1' },
    { n: 'Rear Court (OTS)',     x1: 0,  z1: 54, x2: 30, z2: 60, kind: 'open',        note: 'Mandatory 6 ft rear open space — laundry + ventilation' },
  ],

  first: [
    { n: 'Master Bedroom',       x1: 14, z1: 3,  x2: 30, z2: 22, kind: 'room',        note: '3 ft jharoka cantilever over the street, jali screens' },
    { n: 'Master Bath',          x1: 14, z1: 22, x2: 20, z2: 30, kind: 'wet',         note: 'Twin vanity, walk-in shower' },
    { n: 'Dressing',             x1: 14, z1: 30, x2: 20, z2: 36, kind: 'room',        note: 'Walk-in wardrobe' },
    { n: 'Staircase',            x1: 20, z1: 22, x2: 30, z2: 36, kind: 'circulation', note: 'Upper flight + landing, skylit' },
    { n: 'Front Terrace (OTS)',  x1: 0,  z1: 6,  x2: 14, z2: 15, kind: 'open',        note: 'Open terrace over the car porch, timber pergola' },
    { n: 'Bedroom 2',            x1: 0,  z1: 15, x2: 14, z2: 32, kind: 'room',        note: 'French doors onto the front terrace' },
    { n: 'Upper Lounge',         x1: 0,  z1: 32, x2: 14, z2: 44, kind: 'room',        note: 'Family gallery around the atrium void' },
    { n: 'Bath 2',               x1: 14, z1: 36, x2: 20, z2: 44, kind: 'wet',         note: 'Shared bath' },
    { n: 'Study / Home Office',  x1: 20, z1: 36, x2: 30, z2: 44, kind: 'room',        note: 'Opens to the rear balcony' },
    { n: 'Bedroom 3',            x1: 0,  z1: 44, x2: 16, z2: 54, kind: 'room',        note: 'Rear bedroom with attached bath' },
    { n: 'Bath 3',               x1: 16, z1: 44, x2: 22, z2: 54, kind: 'wet',         note: 'Attached to Bedroom 3' },
    { n: 'Rear Balcony (OTS)',   x1: 22, z1: 44, x2: 30, z2: 54, kind: 'open',        note: 'Glass-and-brass balustrade over the rear court' },
  ],

  mumty: [
    { n: 'Stair Mumty',          x1: 20, z1: 22, x2: 30, z2: 36, kind: 'circulation', note: 'Stair enclosure + overhead water tanks above' },
    { n: 'Roof Room / Store',    x1: 14, z1: 22, x2: 20, z2: 36, kind: 'service',     note: 'Optional servant room / roof store' },
  ],
};

/* Terrace zones that read as "open" on the roof level */
const ROOF_OPEN = [
  { n: 'Roof Terrace',   x1: 0, z1: 6,  x2: 14, z2: 54, kind: 'open', note: 'Pergola, planters, evening seating' },
  { n: 'Roof Terrace E', x1: 14, z1: 36, x2: 30, z2: 54, kind: 'open', note: 'Solar array + water harvesting recharge point' },
  { n: 'Roof Terrace N', x1: 14, z1: 6,  x2: 30, z2: 22, kind: 'open', note: 'Front roof deck over the master suite' },
];

/* ==========================================================================
   WALLS
   Each entry:  [ [x1,z1], [x2,z2], thickness, [openings...] ]
   Opening: { at, w, h, sill, kind }
     at   = centre of the opening measured along the wall from its start point
     kind = 'door' | 'win' | 'arch' | 'archwin' | 'cased' | 'void'
   ========================================================================== */

const D = (at, w, h) => ({ at, w, h, sill: 0, kind: 'door' });
const AD = (at, w, h) => ({ at, w, h, sill: 0, kind: 'arch' }); // arched doorway
const WIN = (at, w, h, sill) => ({ at, w, h, sill, kind: 'win' });
const AWIN = (at, w, h, sill) => ({ at, w, h, sill, kind: 'archwin' });
const CASED = (at, w, h) => ({ at, w, h, sill: 0, kind: 'cased' }); // no leaf, no glass

const WALLS = {
  ground: [
    /* ---- exterior shell ---- */
    { a: [0, 6],   b: [0, 54],  t: T.party, ext: true,  o: [] },                 // left party wall
    { a: [30, 6],  b: [30, 54], t: T.party, ext: true,  o: [] },                 // right party wall
    { a: [14, 6],  b: [30, 6],  t: T.ext,   ext: true,  o: [AWIN(4, 5, 7.5, 2.0), AWIN(12, 5, 7.5, 2.0)] },
    { a: [0, 54],  b: [30, 54], t: T.ext,   ext: true,  o: [WIN(5, 6, 6.5, 2.5), WIN(17, 3, 4, 5.5), WIN(23.5, 6, 5, 3.5), D(28, 3, 7.5)] },

    /* ---- interior partitions ---- */
    { a: [14, 6],  b: [14, 22], t: T.ext,   o: [] },                             // porch | drawing
    { a: [0, 22],  b: [14, 22], t: T.ext,   o: [AD(10, 5, 9)] },                 // porch | lobby   (main door)
    { a: [14, 22], b: [30, 22], t: T.int,   o: [AD(3, 4, 8)] },                  // drawing | lobby
    { a: [6, 22],  b: [6, 30],  t: T.thin,  o: [D(2.5, 2.5, 7), D(6.5, 2.5, 7)] },
    { a: [0, 27],  b: [6, 27],  t: T.thin,  o: [] },                             // powder | store
    { a: [0, 30],  b: [20, 30], t: T.int,   o: [CASED(12, 10, 9.5)] },           // lobby | lounge
    { a: [20, 22], b: [20, 42], t: T.int,   o: [AD(4, 6, 9.5), D(17, 3.5, 7.5)] },
    { a: [20, 36], b: [30, 36], t: T.thin,  o: [D(5, 3, 7.5)] },                 // stair | pantry
    { a: [20, 42], b: [30, 42], t: T.thin,  o: [D(4, 3.5, 7.5)] },               // pantry | kitchen
    { a: [0, 42],  b: [20, 42], t: T.int,   o: [D(7, 3.5, 7.5)] },               // lounge | bedroom 1
    { a: [14, 42], b: [14, 54], t: T.int,   o: [D(6, 2.5, 7)] },                 // bedroom 1 | bath 1
    { a: [20, 42], b: [20, 54], t: T.int,   o: [] },                             // bath 1 | kitchen
  ],

  first: [
    /* ---- exterior shell ---- */
    { a: [0, 6],   b: [0, 54],  t: T.party, ext: true, o: [] },
    { a: [30, 3],  b: [30, 54], t: T.party, ext: true, o: [] },
    { a: [14, 3],  b: [30, 3],  t: T.ext,   ext: true, o: [AWIN(3.2, 3.6, 7.8, 1.6), AWIN(8, 3.6, 7.8, 1.6), AWIN(12.8, 3.6, 7.8, 1.6)] },
    { a: [0, 54],  b: [22, 54], t: T.ext,   ext: true, o: [WIN(6, 6, 6.5, 2.5), WIN(19, 3, 4, 5.5)] },
    { a: [14, 3],  b: [14, 22], t: T.ext,   ext: true, o: [AD(8, 3.5, 8)] },     // master -> terrace
    { a: [0, 15],  b: [14, 15], t: T.ext,   ext: true, o: [AD(7, 5, 8)] },       // bedroom 2 -> terrace
    { a: [22, 44], b: [30, 44], t: T.ext,   ext: true, o: [AD(4, 5, 8)] },       // study -> rear balcony
    { a: [22, 44], b: [22, 54], t: T.ext,   ext: true, o: [WIN(5, 2.5, 4, 5.5)] },

    /* ---- interior partitions ---- */
    { a: [14, 22], b: [20, 22], t: T.int,  o: [D(3, 3, 7.5)] },                  // master | master bath
    { a: [20, 22], b: [30, 22], t: T.int,  o: [AD(4, 3.5, 8)] },                 // master | stair landing
    { a: [20, 22], b: [20, 36], t: T.int,  o: [D(11, 3, 7.5)] },                 // stair | dressing
    { a: [14, 30], b: [20, 30], t: T.thin, o: [D(3, 2.5, 7)] },                  // master bath | dressing
    { a: [14, 22], b: [14, 36], t: T.int,  o: [] },
    { a: [0, 32],  b: [14, 32], t: T.int,  o: [D(4, 3.5, 7.5)] },                // bedroom 2 | lounge
    { a: [14, 36], b: [20, 36], t: T.thin, o: [] },
    { a: [14, 36], b: [14, 44], t: T.int,  o: [D(4, 2.5, 7)] },                  // lounge | bath 2
    { a: [20, 36], b: [30, 36], t: T.int,  o: [AD(5, 3.5, 8)] },                 // stair | study
    { a: [0, 44],  b: [22, 44], t: T.int,  o: [D(7, 3.5, 7.5), D(19, 2.5, 7)] }, // lounge | bedroom3 / bath3
    { a: [16, 44], b: [16, 54], t: T.int,  o: [D(4, 2.5, 7)] },                  // bedroom 3 | bath 3
    { a: [20, 36], b: [20, 44], t: T.int,  o: [] },                              // bath 2 | study
  ],

  mumty: [
    { a: [14, 22], b: [30, 22], t: T.ext, ext: true, o: [AWIN(11, 3.5, 6.5, 2.5), AWIN(18, 3.5, 6.5, 2.5)] },
    { a: [30, 22], b: [30, 36], t: T.ext, ext: true, o: [] },
    { a: [14, 36], b: [30, 36], t: T.ext, ext: true, o: [D(3, 3, 7.5), AD(11, 3.5, 8)] },
    { a: [14, 22], b: [14, 36], t: T.ext, ext: true, o: [WIN(7, 3, 4.5, 4)] },
    { a: [20, 22], b: [20, 36], t: T.int, o: [D(7, 3, 7.5)] },
  ],
};

/* ==========================================================================
   AREA MATH  (gross, measured to wall centre-lines)
   ========================================================================== */
const areaOf = (r) => (r.x2 - r.x1) * (r.z2 - r.z1);
const sum = (list, pred) => list.filter(pred).reduce((s, r) => s + areaOf(r), 0);

const AREAS = (() => {
  const gCov = sum(ROOMS.ground, (r) => r.kind !== 'open');
  const fCov = sum(ROOMS.first, (r) => r.kind !== 'open') - areaOf(ATRIUM);
  const mCov = sum(ROOMS.mumty, () => true);
  return {
    plot: PLOT.area,
    marla: PLOT.marla,
    footprint: 30 * 48,
    ground: gCov,
    first: fCov,
    mumty: mCov,
    total: gCov + fCov + mCov,
    porch: areaOf(ROOMS.ground[0]),
    terrace: areaOf(ROOMS.first[4]),
    balcony: areaOf(ROOMS.first[11]),
    rearCourt: areaOf(ROOMS.ground[11]),
    coverage: ((gCov / PLOT.area) * 100),
  };
})();

window.PLAN = { PLOT, ENV, Y, T, ATRIUM, STAIR, ROOMS, ROOF_OPEN, WALLS, AREAS, areaOf };
