# Afterglow

A Lumen creative-kit project. All story, cast, look and sound decisions live in
`creative.mjs`; `project.mjs` only compiles the kit into a normal Lumen project.

```bash
./bin/lumen check afterglow               # timeline/svg/audio/delivery audit
./bin/lumen stills afterglow --nosubs     # quick look frames (needs Chrome)
./bin/lumen build afterglow               # full build -> out/afterglow
./bin/lumen serve afterglow               # Studio preview in the browser
```

Change a line, duration, framing, mood or colour in `creative.mjs` and rebuild; stage
fingerprints make unchanged stages cached. Read `design_philosophy.md` for the visual
grammar and `contract.md` for every kit field.
