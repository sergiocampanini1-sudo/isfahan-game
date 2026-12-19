# Isfahan game: working notes

## Coordinate frame
- 1 unit = 1 m. Origin = centre of Naqsh-e Jahan (35 m W and 36.5 m N of 32.6575 N 51.6778 E).
- +x = the square's east side, -z = the square's north end. The square's long axis is bearing 349 (11 deg west of north),
  so true north is rotated 11 deg from -z. `tools/geo.py` converts OpenStreetMap extracts in `data/` into this frame (`src/geo.json`).
- Other cities later: each gets its own frame and origin; `tools/geo.py` is the template.

## Measurements used and where sources disagree
- Square, inside the arcade fronts: built 520 x 160 m. Wikipedia (EN/FA/DE): 560 x 160. One Persian source: 520 x 158. OSM facade lines: about 523 x 170; OSM pedestrian outline 500 x 146.
- Pool: 80 x 29.5 m (OSM). Lawns and hedges: OSM polygons.
- Shah Mosque: courtyard 75 x 55 m and 43 deg turn from OSM; portal 27.5 m; portal minarets 42 m (FA sources; EN Wikipedia says 33.5); sanctuary minarets 48 m; qibla iwan 33 m; outer dome top 52 m, about 25 m across.
- Sheikh Lotfollah: footprint from OSM; chamber 23 m outside (19 inside); dome top 32 m, 22 m across, 16 drum windows; portal axis 6.5 m north of the dome; four steps.
- Ali Qapu: built 36 m (`ALI_QAPU_HEIGHT`). Sources say 48 m (most), 38 m, 34 m. 18 columns, 11 m. Terrace 28 x 16 m is an estimate.
- Qeysarieh gate: recess plan from OSM (21.6 m mouth, 12 m deep, 8.3 m back wall). Height 17 m is a guess (`QEYSARIEH_HEIGHT`).
- Bridges (not built yet): Si-o-se-pol 294 x 13.5 m, bearing 6.5; Khaju about 133 m, bearing 165. Outlines are in `src/geo.json`.

## Assets
- Horse, white horse, donkey, cat: Quaternius, CC0, via poly.pizza. Rigged with skeletal animation.
- All tile, brick and inscription surfaces are procedural stand-ins drawn in `src/util.js`.
- Tools installed outside the project: Node 22 in `~/.local/opt/node`, Blender 5.3.1 in `~/.local/opt/Blender.app`.

## Run
`~/.local/opt/node/bin/node node_modules/vite/bin/vite.js --host` then open the printed address.
