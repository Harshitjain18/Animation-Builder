# __TITLE__

A Lumen creative-kit project. All story, cast, look and sound decisions live in
`creative.mjs`; `project.mjs` only compiles the kit into a normal Lumen project.

```bash
./bin/lumen check __SLUG__               # timeline/svg/audio/delivery audit
./bin/lumen stills __SLUG__ --nosubs     # quick look frames (needs Chrome)
./bin/lumen build __SLUG__               # full build -> out/__SLUG__
./bin/lumen serve __SLUG__               # Studio preview in the browser
```

Change a line, duration, framing, mood or colour in `creative.mjs` and rebuild; stage
fingerprints make unchanged stages cached. Read `design_philosophy.md` for the visual
grammar and `contract.md` for every kit field.
