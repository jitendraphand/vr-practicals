# VR practicals

![The inclined plane on a teak bench in a sunlit school laboratory, as seen in the headset](docs/headset.webp)

**Open it: <https://jitendraphand.github.io/vr-practicals/>**

Hands-on science for Meta Quest 3, opened from a web link, for Class 9 (Dr. Homi Bhabha Balvaidnyanik practice). Two activities share one laboratory:

- **The slide race** is a guided lesson about friction, about ten minutes long. Five balls roll down five surfaces, a Friction Lens shows why some are slower, three short scenes show friction at work, and a Final Quiz of five cases shows which ideas to look at again.
- **When does the block slip?** is a practical: measure the coefficient of static friction by the inclined plane method.

![The five slides, with arrows for gravity and friction](docs/lesson.webp)

The link opens on the lesson. Add `?open=measure` to open on the practical.

In the practical, the student puts a block on a plane, raises the plane by its handle until the block slips, reads the height on a scale, fills a six-row observation table, works out μ = h ÷ b, and answers three questions. It is marked out of 10.

The same link works in three ways:

- **Quest 3, bare hands:** pinch to hold things, press the keys with a fingertip.
- **Quest 3, controllers:** trigger or grip to hold, point and press for the keys.
- **Moving about:** left stick walks, right stick turns, pressing a stick goes back to the bench. With bare hands, point at the floor and pinch.
- **Phone or laptop:** drag things on the screen.

## Run it

```
npm ci
npm run dev            # http://localhost:5173
npm test               # physics, lesson and record-sheet tests
npm run build
CHROME=/usr/bin/google-chrome npm run test:headset   # plays the lesson and the practical in a pretend Quest 3
```

Add `?emulate=1` to the address to try the headset version on a computer, and `?seed=5` to repeat the same bench.

## How it is designed

- **One thing to do at a time.** A single card says what is next. Marigold, on the bench and on the cards, always means "this, now".
- **Keys come to the hand.** The touch card appears only when there is something to type or answer, about 45 cm from the eyes, and its keys go in when pressed.
- **The bench explains itself.** A ring marks what to pick up, dots lead to where it goes, and a ghost waits there. It turns green when letting go will work.
- **Mistakes are met kindly.** Every message says what happened and what to do about it.
- **A calm voice reads each new step once.** It turns the other sounds down while it speaks, shortens what has been heard before, and can be muted or heard again.
- **Walking is gentle.** A real walking pace, turning in steps, and softly shaded edges while moving. Turning can be made smooth and the shading switched off.
- **The room is light to draw.** Daylight is worked out once on a computer and saved as a picture, so the headset draws about 60 things for each eye, with one live shadow.

## How it is put together

| Place | What it does | Changes for a new practical? |
|---|---|---|
| `src/base` | Room, hands and controllers, sound, offline | No |
| `src/base/lab` | The laboratory as a list of boxes, and its baked light | No |
| `src/base/ui` | The look, the headset panels and the phone screen | No |
| `src/practicals/friction/content.ts` | Every word the student reads | New file |
| `src/practicals/friction/physics.ts` | The science, with no graphics | New file |
| `src/practicals/friction/session.ts` | Readings, checks, marks, and the one next step | New file |
| `src/practicals/friction/apparatus.ts`, `bench.ts`, `cues.ts` | How the apparatus looks, behaves and glows | New files |
| `src/practicals/slides` | The lesson, in the same parts: `content`, `physics`, `session`, then `track`, `lens` and `scenes` for what is seen | |

A practical gives the base two things: what can be picked up, and a `Sheet` (the next step, a table, and a card when there is something to type or answer). The base draws that sheet on panels in the headset and as a web page on a phone.

After moving furniture in `src/base/lab/layout.ts`, run `npm run light` to work out the daylight again for both activities. `scripts/make-pictures.py` draws the wood, stone and garden.

### The friction values in the lesson

A ball that rolls is held back by rolling resistance, so a slide's friction value is its rolling value *k*: the ball gains speed at (5/7) g (sin θ − k cos θ). The slides are tilted 13° and 2 m long, and every time on the board is worked out from that. These values are much smaller than the μ of a sliding block, which the practical measures.

Answers are shown to the student at the end and are not stored or sent anywhere.

### The voice

The words are in each activity's `narration.en.json`. To change them, edit that file on the `narration` branch: GitHub records the clips again with Kokoro, checks each one by transcribing it, and saves them under `recorded/` on that branch. Copy them to `src/assets/voice/en` (the practical) or `src/assets/voice/slides` (the lesson).

## Made with

three.js, TypeScript, Vite and Meta's IWER headset emulator, all open source (MIT or Apache 2.0). This code is under the MIT licence. The wood, stone, light and sounds are all made by code in this repository. The rest comes from others, with their licences in `licences/`:

- hand and controller models from WebXR Input Profiles (MIT)
- the narration clips, recorded with the Kokoro voice model (Apache 2.0, not included here)
- the Anek Latin and Kalam typefaces, and one letter from Inter (SIL Open Font License)
