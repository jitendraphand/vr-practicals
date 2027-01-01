# VR practicals

Hands-on science practicals for Meta Quest 3, opened from a web link. The first one is **Coefficient of static friction** by the inclined plane method, for Class 9 (Dr. Homi Bhabha Balvaidnyanik practice).

The student puts a block on a plane, raises the plane by its handle until the block slips, reads the height on a scale, fills a six-row observation table, works out μ = h ÷ b, and answers three questions. It is marked out of 10.

The same link works in three ways:

- **Quest 3, bare hands:** pinch to hold things, poke the panel with a fingertip.
- **Quest 3, controllers:** trigger or grip to hold, point and press for the panel.
- **Phone or laptop:** drag things on the screen.

## Run it

```
npm ci
npm run dev            # http://localhost:5173
npm test               # physics and record-sheet tests
npm run build
CHROME=/usr/bin/google-chrome npm run test:headset   # plays the whole practical in a pretend Quest 3
```

Add `?emulate=1` to the address to try the headset version on a computer, and `?seed=5` to repeat the same bench.

## How it is put together

| Folder | What it does | Changes for a new practical? |
|---|---|---|
| `src/base` | Room, bench, hands and controllers, panels, sound, offline | No |
| `src/practicals/friction/content.ts` | Every word the student reads | New file |
| `src/practicals/friction/physics.ts` | The science, with no graphics | New file |
| `src/practicals/friction/session.ts` | Readings, checks and marks | New file |
| `src/practicals/friction/bench.ts` | The apparatus | New file |

A practical gives the base two things: what can be picked up, and a `Sheet` (steps, a line of help, a table, and the place to answer). The base draws that sheet on panels in the headset and as a web page on a phone.

## Made with

three.js, TypeScript, Vite and Meta's IWER headset emulator, all open source (MIT or Apache 2.0). This code is under the MIT licence. There are no image, sound or model files: everything is drawn by code.
