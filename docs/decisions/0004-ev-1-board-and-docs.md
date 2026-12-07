---
status: accepted
date: 2026-12-07
---

# Ship an original EV-1 board and mention Arduino only in documentation


## Context and Problem Statement

The 1.0 circuits editor needs a beginner microcontroller board that behaves like the widely taught Arduino Uno (ATmega328P) without using a third-party board name or logo in the user interface.

## Considered Options

* Label the board "Arduino Uno" in the UI
* Use a third-party board silhouette
* Design an original board named EV-1, document compatibility only in docs and the README

## Decision Outcome

Chosen option: "Original EV-1 board, documentation-only compatibility wording."

The UI shows "EV-1" or "EV-1 board (ATmega328P)". Artwork is original. `npm run check:brand` and an e2e test guard the UI and the production bundle.

README and docs use this pair of notes (Spanish and English):

> Arduino is a trademark of Arduino SA. Elecvocad is not affiliated with, associated with, authorized by, or endorsed by Arduino SA. The EV-1 board is an original Elecvocad design that is pin- and sketch-compatible with Arduino Uno (ATmega328P).

The reference 3D editor and its owner are named only in the README non-affiliation notes; this project is not affiliated with them.

### Consequences

* Good, because beginners still understand the pinout and sketches.
* Good, because brand checks can be automated.
* Bad, because search and tutorials must rely on the documentation wording, not on a UI label.

