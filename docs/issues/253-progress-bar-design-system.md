# 253. The progress bar doesn't match the design system

Type: change · Severity: low

## Problem

My day: today's scale sits in a flat grey strip with hard edges (`bg-bg/75`, `border-b`) over the
gradient; the fill below 34 % is the `warning` token (reads brown), the track `surface-2` is barely
visible. Each progress bar is hand-written (`ProgressScale`, `MemberPanel`, `TaskGroupCard`, the
copy segments in `myday/TaskCard`).

## Plan (`ui`)

- `components/ui/Progress.tsx`: `ProgressBar` + `ProgressSegments`, one track (`bg-border`).
- "Done" bars are `success` (as on Tasks); the team load bar stays `primary`, `danger` when over.
  The 34/67 % colour steps were decoration, not a threshold: removed.
- My day: the scale in a `Card`, sticky, stuck flush under the top bar.

## Tests first

`ui.test.tsx` (ProgressBar), `MyDay.test.tsx` (card, `success` fill).

## Resolution

New `components/ui/Progress.tsx` used by My day (scale and copy segments), Checklist and the team load bar.
Fill is `success` at every percent; the warning/info/primary steps (#011) are gone, 100 % is still marked by
the glowing "All done". The scale is a sticky `Card` stuck flush under the top bar.

Follow-up: the list showed through at the stuck card's rounded top corners. `stuck-corners`
(`styles/index.css`) paints a strip behind the card there with the page gradient, offset by the top
bar's height, so no flat rectangle appears. `fade-top` can't do it: a mask on `<main>` would fade the
card too. Test: `MyDay.test.tsx` checks the class (the look needs a browser).
