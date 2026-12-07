# Changelog

Format based on Keep a Changelog. SemVer. Changes before 1.0.1 are in the git history.

## [1.0.2] - 2026-12-07
### Changed
- `README.md` is now in English and `README.es.md` holds the Spanish version; both link to each other and keep the non-affiliation and trademark notices. They now describe the 3D view of the circuit and the EV-1 "Generate case" dialog, which were already in the app.
- Language picker: a globe icon and the full language names ("Español" / "English") with a bilingual label (*Idioma / Language*), in both Circuit and 3D design modes. Spanish stays the default and the choice is remembered after a reload.
- `check:compliance` also allows the reference-product notice in `README.es.md` (exact file name only); nothing else changed in the check.

### Fixed
- Text that stayed in Spanish with English selected: the Perspective/Orthographic button, the "(Supr)" key in the Delete tooltip, default names of new shapes and groups, the "Hola" text preset (now "Hello"), built-in theme names, terminal names in tooltips and alerts (anode, cathode, common, wiper, signal), the AA cell voltage, the simulation clock's decimal separator and the quotation marks in catalogue messages.
- Error messages in English when English is selected: opening a project file, importing STL/OBJ/SVG, loading a `.hex` file, unsupported default parameters in sketches, and missing projects or pieces.
- The example sketches (blink, traffic light, button, potentiometer, servo, melody and the empty sketch) have English comments and identifiers when English is selected.

## [1.0.1] - 2026-12-07
### Fixed
- EV-1 enclosure: the posts are wider than the board's mounting holes, so the board rests on them, and have a pilot hole for M3 screws.
- EV-1 enclosure: the USB-C and DC jack openings also have tolerance below the connector.
- EV-1 lid: header windows and the RESET hole line up once the lid is turned over, and the lip no longer hits the DC jack.
- EV-1 board: the mounting hole next to SCL overlapped the header; it moved to 5.08 mm from the connector edge.
