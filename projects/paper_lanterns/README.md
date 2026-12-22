# Paper Lanterns

A 1080p Lumen creative-kit pilot for Phase 2 (Directable Craft). All story, cast, look,
staging and sound decisions live in `creative.mjs`; `project.mjs` compiles the kit into a
normal Lumen project.

```bash
./bin/lumen check paper_lanterns --strict   # timeline/svg/voice/audio/delivery/build audit
./bin/lumen animatic paper_lanterns         # low-res timing preview
./bin/lumen stills paper_lanterns --nosubs  # quick look frames (needs Chrome)
./bin/lumen build paper_lanterns            # 1080p build -> out/paper_lanterns
./bin/lumen serve paper_lanterns            # Studio preview in the browser
```

See `design_philosophy.md` for the visual grammar and `contract.md` for every kit field.
