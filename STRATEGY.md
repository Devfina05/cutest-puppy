# Strategy — Draw the Cutest Puppy

## The brief
One program, one image: draw a cute puppy entirely with code to
`/output/entry.png`. An AI judge compares images in pairs and picks the
cuter one at first glance. The gate is strict: a whole PNG or JPEG, at most
1 MiB and 1024×1024 px.

## The idea
A kawaii close-up portrait, not a full body — at judging size the face is
everything. The puppy fills ~70% of the frame so the charm lands instantly:

- **Huge glossy eyes** with big white highlights and tiny lashes — the
  single strongest "aww" cue.
- **Floppy chocolate ears** framing the face, with a lighter inner ear.
- **A tan patch over one eye** for character (a generic puppy loses to a
  puppy with a personality).
- **Cream muzzle, pink blush cheeks, a shiny nose, a "w" smile and a pink
  tongue** peeking out.
- **A little red bow** on one ear and a forehead tuft for extra charm.
- **A warm scene, not a blank backdrop:** peach sky gradient, a soft sun,
  clouds, floating hearts, sparkles, faint paw prints and a green hill with
  two paws at the bottom edge.

## Technique
`main.ts` is pure TypeScript with zero dependencies (only `node:fs` and
`node:zlib`), so it runs in the grader's sandbox with no network and no
install step. It implements a tiny software rasterizer: a supersampled
(2x) float RGB buffer, rotated-ellipse / polygon / capsule-stroke / bezier
primitives with alpha blending, box-filter downsampling, and a hand-rolled
PNG encoder (CRC-32 + zlib deflate level 9).

## Why this wins pairs
1. **First glance:** giant eyes + tongue-out smile read as "cute" in under
   a second, before any detail is even noticed.
2. **Craft:** warm, harmonious palette; clean composition with the face
   centered and the scene balanced around it; soft anti-aliased edges.
3. **Originality:** the one-eye patch, the bow and the tongue give it a
   specific character instead of a stock puppy face.
4. **Fit:** unmistakably a puppy, unmistakably drawn with code.

## Verification
- `node main.ts` → `/output/entry.png`, 800×800, ~26 KB (gate: ≤1 MiB,
  ≤1024×1024). Runs in ~0.4 s locally, far inside the 60 s budget.
- The image was visually inspected: eyes, ears, muzzle, tongue, bow and
  background all render as designed, with no artifacts.
