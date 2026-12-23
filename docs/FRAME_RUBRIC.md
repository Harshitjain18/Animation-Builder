# Frame Rubric — the five checks before a frame goes in

Adapted for Lumen from the attached PDF **“frame for you” by notmad42** (read 2026-12-24),
with the PDF's own instruction that these are its checks and you should change them as
your own taste sharpens. Use it as an independent manual/agent review rubric on story
stills and key frames; it is **not** yet an automated check.

## How to use

1. Open the actual rendered frame image (story still, contact sheet tile or exported
   frame). Never score from a prompt, file name or timeline description.
2. If you cannot see the image, say so and stop — ask for the frame instead of guessing.
3. Look first, then score each check from **1 to 5**.
4. Any score **below 4 is OUT**. Name the weakest check first and give one concrete fix.
5. Re-render and re-score the frame. Two versions can be compared side by side; say
   which one wins.

Example answer shape (from the PDF):

```
thumbnail 5 boy and dog still read at thumbnail size
light 4 sun from the top left, soft on the face
colors 4 orange coat, about 12% of the frame
shadows 3 bottom right is flat black
depth 5 grass, boy, towers in haze

OUT. shadows is below 4.
fix: lift the bottom right until the grass shows.
```

## The five checks

| Check | Do this | 5 looks like | Below 4 when |
|---|---|---|---|
| **thumbnail** | Shrink the frame to about 160 px wide; say in one line what is happening. | Subject and action read at once; details are rendered so the eye stays on the subject. | You have to guess what is happening, or two things compete. |
| **light** | Name the side the key light comes from. | One clear key light on the subject; the rest falls into deeper, less saturated tones or shades of grey. | No clear source, or everything is lit the same. |
| **colors** | Estimate how much of the frame is loud color, and where it sits. | Only about 10–15% is loud, and it sits on the subject. | Loud color is spread around, or pulls away from the subject. |
| **shadows** | Look inside the three darkest areas. | Deep, not flat, not absolutely black; you can still make out what is in them. | A large area is flat black, or shadows are washed out/flat. |
| **depth** | Look for foreground, midground and background. | Clear foreground, midground and background; atmospheric haze can heighten it. | Depth is flat/compressed with no readable separation. |

The PDF notes that the checks work on AI images, film stills, 3D renders and photos, and
suggests changing the thresholds as your taste sharpens.

## How Lumen uses it

- **Now (Phase 6 practice):** when reviewing story stills (`out/<project>/stills/`) or
  poster candidates, run these five checks on the actual images and record any OUT
  verdict + weakest-first fix in review notes. Do not report a score unless the image was
  actually opened and judged.
- **Possible future automation (not claimed):** candidates that mirror the checks without
  pretending to be a critic — thumbnail legibility review sheet, luma/chroma statistics
  (loud-chroma share), shadow-detail histograms (deepest-percentile variance), edge-energy
  or blur separation between foreground/background. Any automated proxy must first be
  calibrated against human/agent scores on rendered Lumen frames before it becomes a
  check.
- **Craft sources behind the checks:** the lighting/grade/shadow findings in
  `docs/RESEARCH_CRAFT.md` §9 (`claude-animated-shorts` reports, `open-3d-skills`,
  procedural repos) line up with these rules: one key side, hue-preserving shadows,
  readable darks, and foreground/midground/background separation.
