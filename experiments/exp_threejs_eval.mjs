// Experiment: evaluate Three.js as a possible addition to Lumen, and record the
// procedural-craft research surveyed on 2026-12-24 (GitHub API/raw, npm registry,
// the attached "frame" PDF by notmad42 and the attached twentyai.xyz post).
//
// Measured live on this machine:
//   - headless Chrome WebGL2 availability + software renderer identity
//   - trivial full-screen shader draw timings + 1080p JPEG screenshot timings
//     (default flags and explicit SwiftShader flags)
// Recorded snapshot (not re-fetched at run time; all accessed 2026-12-24):
//   - three@0.188.0 package metadata and published file sizes
//   - surveyed repositories and skills (stars/license read via GitHub API)
// No package or skill was installed or copied into the project.
//
// usage: node experiments/exp_threejs_eval.mjs
// Output: out/experiments/threejs_eval.json
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'out', 'experiments');
fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.LUMEN_CHROME || '/usr/bin/google-chrome';
const ACCESS_DATE = '2026-12-24';
const round = (x, n = 2) => (Number.isFinite(Number(x)) ? +Number(x).toFixed(n) : null);
const firstLine = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 20000 });
  return String(r.stdout || r.stderr || '').split('\n').map((s) => s.trim()).find(Boolean) || '';
};
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
};
const mean = (xs) => (xs.length ? round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

async function probeWebgl(name, extraArgs) {
  let browser;
  const t0 = performance.now();
  const rec = { name, flags: ['--no-sandbox', '--disable-dev-shm-usage', ...extraArgs], screenshots: [] };
  try {
    browser = await chromium.launch({ executablePath: CHROME, headless: true, args: rec.flags });
    rec.launch_ms = round(performance.now() - t0, 1);
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    await page.setContent('<!doctype html><html><body style="margin:0;background:#000"><canvas id="c" width="1920" height="1080"></canvas></body></html>');
    rec.gl = await page.evaluate(() => {
      const c = document.getElementById('c');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return { ok: false };
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        ok: true,
        version: gl.getParameter(gl.VERSION),
        vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
        renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        max_texture_size: gl.getParameter(gl.MAX_TEXTURE_SIZE),
      };
    });
    if (rec.gl.ok) {
      rec.shader = await page.evaluate(() => {
        const c = document.getElementById('c');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        const vs = gl.createShader(gl.VERTEX_SHADER);
        gl.shaderSource(vs, 'attribute vec2 p; varying vec2 v; void main(){ v=p*.5+.5; gl_Position=vec4(p,0.,1.); }');
        gl.compileShader(vs);
        const fs = gl.createShader(gl.FRAGMENT_SHADER);
        gl.shaderSource(fs, 'precision highp float; varying vec2 v; uniform float t; void main(){ vec3 col=vec3(0.1+0.8*v.x, 0.2+0.6*v.y, 0.5+0.4*sin(t+v.x*8.)); gl_FragColor=vec4(col,1.); }');
        gl.compileShader(fs);
        const pr = gl.createProgram();
        gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr); gl.useProgram(pr);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(pr, 'p');
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        const tl = gl.getUniformLocation(pr, 't');
        const px = new Uint8Array(4);
        const draw_ms = [];
        for (let i = 0; i < 6; i++) {
          const a = performance.now();
          gl.uniform1f(tl, i * 0.2); gl.viewport(0, 0, 1920, 1080); gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.readPixels(960, 540, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          draw_ms.push(Math.round((performance.now() - a) * 100) / 100);
        }
        return { draw_ms, center_pixel: [...px], gl_error: gl.getError() };
      });
    }
    for (let i = 0; i < 4; i++) {
      const a = performance.now();
      const buf = await page.screenshot({ type: 'jpeg', quality: 90 });
      rec.screenshots.push({ ms: round(performance.now() - a, 1), bytes: buf.length });
    }
  } catch (e) {
    rec.error = String(e && e.message ? e.message : e);
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
  const draws = (rec.shader && rec.shader.draw_ms) || [];
  const shots = rec.screenshots.map((s) => s.ms);
  rec.summary = {
    draws,
    first_draw_ms: draws[0] ?? null,
    steady_draw_ms: draws.slice(1),
    steady_draw_median_ms: median(draws.slice(1)),
    steady_draw_mean_ms: mean(draws.slice(1)),
    screenshot_ms: shots,
    screenshot_median_ms: median(shots),
    screenshot_mean_ms: mean(shots),
  };
  return rec;
}

const result = {
  generatedBy: 'experiments/exp_threejs_eval.mjs',
  timestamp: new Date().toISOString(),
  access_date: ACCESS_DATE,
  note: 'Live local probe is measured on this machine. Repository, skill, package and PDF facts are a recorded snapshot read on the access date; no skills, packages or repositories were installed into the project.',
  environment: {
    platform: `${os.type()} ${os.release()} ${os.arch()}`,
    cpu_model: os.cpus()[0]?.model || 'unknown',
    cpu_count: os.cpus().length,
    mem_total_gb: round(os.totalmem() / 1e9, 1),
    node: process.version,
    chrome: firstLine(CHROME, ['--version']),
    gpu: 'none reported (software WebGL)',
  },
};

// ---------------------------------------------------------------- Three.js facts
result.threejs = {
  npm_package: {
    name: 'three',
    latest_version: '0.188.0',
    license: 'MIT',
    repository: 'https://github.com/mrdoob/three.js',
    npm_metadata_url: 'https://registry.npmjs.org/three/latest',
    unpacked_size_bytes: 19225311,
    file_count: 1271,
  },
  published_file_bytes: {
    'build/three.module.js': 675006,
    'build/three.core.js': 1500958,
    'examples/jsm/renderers/SVGRenderer.js': 17925,
    'examples/jsm/postprocessing/EffectComposer.js': 8726,
    base_module_plus_core_bytes: 675006 + 1500958,
    note: 'three.module.js imports ./three.core.js; sizes fetched from unpkg/raw.githubusercontent on the access date.',
  },
  svg_renderer_documented_limitations: [
    'No advanced shading.',
    'No texture support.',
    'No shadow support.',
  ],
  svg_renderer_note: 'Quoted from the three.js examples/jsm/renderers/SVGRenderer.js source header (read 2026-12-24). It targets vector projection of simple geometry (logos/icons/diagrams), not Lumen-style shaded/procedural scene craft.',
  decision: {
    adopt_as_core_renderer: false,
    adopt_any_three_dependency_now: false,
    summary: 'Do not add Three.js to Lumen core or builds. Evaluate only as an optional, browser-side previs/3D authoring aid if a measured need appears; borrow procedural and design techniques into the existing SVG pack system.',
    reasons: [
      'Lumen frames are deterministic SVG strings from renderFrame(t, timeline, registry, ctx); checks forbid raster/external assets and Studio renders SVG live. WebGL/Three output is raster canvas and would break the code-only SVG contract unless drawn through SVGRenderer.',
      "Three's SVGRenderer explicitly supports no advanced shading, no textures and no shadows, so it cannot reproduce Lumen's lighting/rig/backdrop craft without moving that craft elsewhere.",
      'Adding three@0.188.0 means a ~2.18 MB base module+core source payload (675,006 + 1,500,958 B; 19,225,311 B unpacked npm package) plus WebGL2 browser/GPU requirements and a new dependency for a system whose value is deterministic, testable SVG frames.',
      'On this CPU-only 3.3 GB laptop, headless Chrome WebGL2 exists only through SwiftShader software rendering (ANGLE Vulkan SwiftShader), so WebGL throughput is not representative of GPU users and adds resource pressure to 1080p episode builds.',
    ],
    revisit_if: [
      'A creator-facing 3D previs/blocking tool is needed that cannot be met by SVG keyframes and pays for itself in measured workflow time.',
      'A pack-level optional adapter can emit SVG (not raster) and keeps strict checks, determinism and no-extra-dependency defaults intact.',
      'Hardware/GPU measurement is available across target machines and a concrete quality or time win is measured against the SVG pipeline.',
    ],
  },
};

// ---------------------------------------------------------------- live local probe
result.local_webgl_probe = { runs: [] };
{
  result.local_webgl_probe.runs.push(await probeWebgl('default', []));
  result.local_webgl_probe.runs.push(await probeWebgl('swiftshader_explicit', ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']));
  const okRuns = result.local_webgl_probe.runs.filter((r) => !r.error && r.gl && r.gl.ok && r.summary.draws.length > 0);
  result.local_webgl_probe.summary = {
    runs: result.local_webgl_probe.runs.length,
    webgl2_available: okRuns.length > 0,
    all_use_software_renderer: okRuns.length > 0 && okRuns.every((r) => /SwiftShader/i.test(r.gl.renderer || '')),
    renderer: okRuns[0]?.gl?.renderer || null,
    draw_median_ms_across_runs: median(okRuns.flatMap((r) => r.summary.steady_draw_ms)),
    screenshot_median_ms_across_runs: median(okRuns.flatMap((r) => r.summary.screenshot_ms)),
    caveat: 'Trivial single-triangle shader at 1920x1080 plus readPixels; software SwiftShader numbers are not real-GPU performance and only show that WebGL is present via CPU emulation.',
  };
}

// ---------------------------------------------------------------- surveyed repositories
// Stars/license/archived/pushed read from api.github.com/repos/<owner>/<name> on ACCESS_DATE.
result.surveyed_projects = [
  { repo: 'mrdoob/three.js', url: 'https://github.com/mrdoob/three.js', stars: 122236, license: 'MIT', language: 'JavaScript', role: 'renderer source', read: 'SVGRenderer.js header + source, EffectComposer.js header, npm package metadata', takeaway: 'WebGL 3D library; SVGRenderer is limited (no advanced shading/textures/shadows). Not a core-renderer fit.' },
  { repo: 'Leonxlnx/sakura-realm', url: 'https://github.com/Leonxlnx/sakura-realm', stars: 30, license: 'MIT', language: 'JavaScript', role: 'procedural scene', read: 'README', takeaway: 'Recursive branch skeleton under four competing tropisms with crown envelope; pipe-model radii + allometric lengths; blossoms placed by skylight approximation; aerodynamic petals; pure Node generator testable without GL.' },
  { repo: 'Thre4dripper/Infinity-Castle-ThreeJs', url: 'https://github.com/Thre4dripper/Infinity-Castle-ThreeJs', stars: 27, license: 'MIT', language: 'TypeScript', role: 'procedural architecture', read: 'README', takeaway: 'Architectural grammar (chapter/district/plot/room), pure coordinate+seed hashing with no stored world, plot ownership guarantees complete buildings, parts-kit furnishing, quality tiers, sound follows generation rate.' },
  { repo: 'Nonmaju/facade-studio', url: 'https://github.com/Nonmaju/facade-studio', stars: 0, license: 'MIT', language: 'JavaScript', role: 'shape grammar', read: 'README', takeaway: 'Facade grammar with split/repeat/inset/emit/nil rules as JSON, tiny expression parser without eval, per-shape path-hash seeds so one slider does not reshuffle everything, InstancedMesh per material, world-space UVs.' },
  { repo: 'richardanaya/wright-house-generator', url: 'https://github.com/richardanaya/wright-house-generator', stars: 0, license: 'none declared', language: 'TypeScript', role: 'shape grammar', read: 'README', takeaway: 'Seedable production grammar (hearth, wings, pinwheel/T/L/cruciform plans, carport, terrace, roofs, ribbon windows) using mulberry32, no Math.random during plan build; ideas only (license unclear).' },
  { repo: 'IceCreamYou/THREE.Terrain', url: 'https://github.com/IceCreamYou/THREE.Terrain', stars: 942, license: 'MIT', language: 'JavaScript', role: 'procedural terrain + agent skill', read: 'README', takeaway: 'Seeded random hook passed through generation/scatter, heightmap + filters, LOD grass; ships a SKILL.md for agents.' },
  { repo: 'jasonwebb/morphogenesis-resources', url: 'https://github.com/jasonwebb/morphogenesis-resources', stars: 2325, license: 'none declared', language: null, role: 'link collection', read: 'README + repo search result', takeaway: 'Curated morphogenesis/growth algorithms (space colonization, L-systems, differential growth, reaction-diffusion) as an idea index; link/idea reference only.' },
  { repo: 'ScottieFox/caustic-volume', url: 'https://github.com/ScottieFox/caustic-volume', stars: 194, license: 'MIT', language: 'HTML', role: 'water caustics', read: 'README', takeaway: '24 travelling waves spread by golden angle so similar lengths do not align; equal light-bending per size produces bright cells; GPU ripple simulation with CPU fallback; single-file lite demo.' },
  { repo: 'iamtechartist/water-world', url: 'https://github.com/iamtechartist/water-world', stars: 70, license: 'MIT', language: 'JavaScript', role: 'water rendering', read: 'README', takeaway: 'Water as flat sheet: sum-of-waves, bend line of sight by ripple slope to sand depth texture, depth-dependent red absorption, long-wave caustics, mirrored camera at grazing angles, waterfall ropes/drops, procedural sound.' },
  { repo: 'jeromeetienne/threex.volumetricspotlight', url: 'https://github.com/jeromeetienne/threex.volumetricspotlight', stars: 139, license: 'MIT', language: 'HTML', role: 'volumetric light', read: 'repo metadata (not read in depth)', takeaway: 'Classic volumetric spotlight cone idea for light shafts; only worth borrowing as soft SVG gradient cones in rooms/exteriors.' },
];

// ---------------------------------------------------------------- frame rubric + post
result.frame_rubric_from_pdf = {
  source: 'attached frame PDF by notmad42 ("frame for you"), 3 pages, read via pdftotext on ' + ACCESS_DATE,
  purpose: 'Creator rubric for judging any frame (AI image, film still, 3D render, photo); scores 1-5 per check, below 4 = OUT, fix weakest first.',
  checks: [
    { id: 'thumbnail', what: 'Shrink the frame to about 160 px wide; say in one line what is happening.', five: 'Subject and action read at once; details do not pull eyes off the subject.', below_four: 'You have to guess, or two things compete.' },
    { id: 'light', what: 'Name the side the key light comes from.', five: 'One clear key on the subject; the rest falls into deeper/less saturated tones or grey.', below_four: 'No clear source, or everything is lit the same.' },
    { id: 'colors', what: 'Estimate how much of the frame is loud color, and where.', five: 'Only ~10-15% is loud, sitting on the subject.', below_four: 'Loud color is spread around or pulls away from the subject.' },
    { id: 'shadows', what: 'Look inside the three darkest areas.', five: 'Deep, and you can still make out what is in them; not flat, not absolutely black.', below_four: 'Large flat-black area, or shadows washed out.' },
    { id: 'depth', what: 'Look for foreground, midground and background.', five: 'Clear foreground, midground and background; atmospheric haze can heighten it.', below_four: 'Flat/compressed depth with no readable separation.' },
  ],
  reply_format_example_from_pdf: [
    'thumbnail 5 boy and dog still read at thumbnail size',
    'light 4 sun from the top left, soft on the face',
    'colors 4 orange coat, about 12% of the frame',
    'shadows 3 bottom right is flat black',
    'depth 5 grass, boy, towers in haze',
    'OUT. shadows is below 4. fix: lift the bottom right until the grass shows.',
  ],
  adoption_plan: 'Add as a manual/independent-review rubric for Phase 6 story stills and key frames (docs/FRAME_RUBRIC.md); start human/agent-scored before automating any metric. If a judge cannot open the image it must say so and stop, per the PDF.',
};

result.instagram_post = {
  source: 'attached screenshot of post by twentyai.xyz (Instagram), read ' + ACCESS_DATE,
  subject: 'code-built Three.js cherry blossom valley with nine keyword-led techniques',
  keywords: [
    'space colonization + instanced blossoms',
    'shape grammar',
    'instancing + procedural PBR textures',
    'translucency + lantern light',
    'soft shadows + ambient occlusion',
    'refractive water',
    'caustics + koi animation',
    'volumetric light + falling petals',
    'cinematic finish',
  ],
  caveat: 'The post itself is a technique checklist/keyword post, not a tutorial. Web search for the exact post/repo returned no usable results, so each technique was researched independently via GitHub repos/skills above; texture/PBR specifics are Three.js-side ideas, not directly portable to SVG.',
};

// ---------------------------------------------------------------- skills surveyed (read only)
result.surveyed_skills = [
  { repo: 'anthropics/skills', path: 'skills/algorithmic-art, canvas-design, frontend-design, webapp-testing, skill-creator, README', url: 'https://github.com/anthropics/skills', stars: 211252, license: 'none declared in API metadata', read: 'SKILL.md headings + key rules', takeaway: 'Algorithmic-art: write an algorithmic philosophy first, seeded randomness/fields, leave room for interpretation. Frontend-design: ground in subject, 4-6 named color values, plan/critique. Webapp-testing: recon-then-action, close browsers, use helper scripts as black boxes. Skill-creator general structure. Not installed.' },
  { repo: 'mromidev/claude-animated-shorts', path: 'SKILL.md, references/STYLE_BIBLE.md, references/reports/{depth,lighting,grade,motion,outlines}.md', url: 'https://github.com/mromidev/claude-animated-shorts', stars: 7583, license: 'MIT', read: 'README, SKILL.md, STYLE_BIBLE.md, report (headings + measurements)', takeaway: 'Measured craft loop: freeze lamp per shot, ink outlines thin by distance, DOF is a deliberate per-beat choice, shadows keep hue (warm wood/green grass) rather than grey, sunset shadows violet-blue, lifted warm blacks, vignette ratio, saturated lit surfaces, no static holds; style research stays private and scripts/story are always original. (Their pipeline is Three.js+Remotion; Lumen borrows measured principles, not their code.)' },
  { repo: 'JDhruv14/line-art-animation', path: 'SKILL.md, references/*', url: 'https://github.com/JDhruv14/line-art-animation', stars: 1760, license: 'MIT', read: 'repo metadata + README', takeaway: 'Dependency-free SVG ink figures that walk/react and scenes with day/night cycles; confirms pure-SVG character animation is viable and worth borrowing ink/line techniques from (deeper code read deferred).' },
  { repo: 'rossark0/rossark-motion-skill', path: 'SKILL.md, MOTION.md', url: 'https://github.com/rossark0/rossark-motion-skill', stars: 1062, license: 'MIT', read: 'README + SKILL/MOTION headings/rules', takeaway: 'One clock per group, keyframes loop-closed, gaze/blinks timing (close ~110 ms, hold 30-50 ms, reopen ~190 ms, blinks every 3-4 s), breathing, follow-through lag 90-140 ms, no teleporting, asymmetry in arms, calm defaults, small amplitudes; validate with contact sheets and measured tracking.' },
  { repo: 'echris6/motion-video-kit', path: 'business-motion-film/SKILL.md, references/{quality-bar,gauntlet,three-js-patterns,motion-grammar}.md', url: 'https://github.com/echris6/motion-video-kit', stars: 1541, license: 'MIT', read: 'README + headings/key rules of skill and references', takeaway: 'Deterministic seekable render contract render(localTime), no RAF/timers/physics history; builder != independent critic; gauntlet catches single-frame pops, title splices, blank gaps, frozen seconds, loudness/ducking faults; quality bar: frame 0 finished, no text collisions, lead subject 60-85% in feature beats, equal spacing; lab-measured fixes instead of taste debates.' },
  { repo: 'agiwhitelist/auteur', path: 'README + skill + slopscan/motionqa descriptions', url: 'https://github.com/agiwhitelist/auteur', stars: 944, license: 'MIT', read: 'README', takeaway: 'Lock art direction before code; references/moodboard contact sheet; executable anti-slop linter gates ship; throttled-CPU Playwright motion QA; idea of automated checks for craft rules (keep our checks zero-dependency where possible).' },
  { repo: 'Moh4696/open-3d-skills', path: 'skills/threejs-scene/SKILL.md + references/performance.md', url: 'https://github.com/Moh4696/open-3d-skills', stars: 824, license: 'MIT', read: 'README + skill/reference excerpts', takeaway: 'Tone mapping + AO + bloom order, one shadow-casting sun, 38° lens, low sun 5-10° for long shadows, night dark = few lamps + bloom, instancing/merging, named camera vantages, flight arcs; performance notes: measure first, auto quality tiers, SwiftShader software numbers not comparable to real GPU. No three.js install in Lumen.' },
  { repo: 'Nutlope/hallmark', path: 'README', url: 'https://github.com/Nutlope/hallmark', stars: 72318, license: 'MIT', read: 'github repo description only', takeaway: 'Anti-AI-slop design skill; not read beyond description. Listed for survey breadth; no specific technique adopted this pass.' },
  { repo: 'remi-kailli/blender-procedural-animation-skill', path: 'README', url: 'https://github.com/remi-kailli/blender-procedural-animation-skill', stars: 245, license: 'NOASSERTION (API); unclear terms', read: 'github metadata + description only', takeaway: 'Multi-agent 3D short-film pipeline with golden poses and 12 animation principles; idea of golden-pose review sheets only (no code/content copied; Blender not adopted).' },
  { repo: 'gamedev-skills/awesome-gamedev-agent-skills', path: 'README', url: 'https://github.com/gamedev-skills/awesome-gamedev-agent-skills', stars: 17614, license: 'Apache-2.0', read: 'github description only', takeaway: 'Index confirms three.js/engine skills exist; not used directly.' },
  { repo: 'viettranx/3dviz-pro-max', path: 'README', url: 'https://github.com/viettranx/3dviz-pro-max', stars: 1845, license: 'MIT', read: 'github metadata only', takeaway: 'Three.js/Blender recipe skill catalogue; noted for future optional 3D research, not adopted.' },
  { repo: 'doorlessai/explainer-video', path: 'README', url: 'https://github.com/doorlessai/explainer-video', stars: 5762, license: 'MIT', read: 'github metadata only', takeaway: 'Three.js/Canvas style recreation skill; not read in depth or adopted.' },
];

result.borrow_backlog = [
  { id: 'space-colonization-svg-branches', priority: 'P1', phase: 'Phase 6 / backdrop detail pack', technique: 'Recursive branch skeleton under competing tropisms + crown envelope, pipe-model radii/allometric lengths, blossom density by skylight exposure; deterministic coordinate hashing/seed; pure SVG paths/ellipses.', sources: ['Leonxlnx/sakura-realm', 'jasonwebb/morphogenesis-resources'], fit: 'Fits the SVG pipeline and checks cleanly; makes shrine/hill/seaside blossom trees feel authored without raster art or new dependencies.' },
  { id: 'shape-grammar-architecture', priority: 'P1', phase: 'Phase 6 / architecture pack', technique: 'JSON shape rules split/repeat/inset/emit/nil, path-hash seeds, plot ownership guarantees complete buildings, seeded mulberry32, tiny expression parser without eval; emit SVG polygons/rects/lines.', sources: ['Nonmaju/facade-studio', 'Thre4dripper/Infinity-Castle-ThreeJs', 'richardanaya/wright-house-generator'], fit: 'Fits shrine/nightcity/classroom/train backdrops; generator can be pure Node-tested and deterministic across resolutions.' },
  { id: 'svg-use-instancing', priority: 'P1', phase: 'backdrop/symbol detail', technique: 'Define repeated primitives once in <defs> and place via <use> transform/opacity, plus grouped style reuse.', sources: ['Nonmaju/facade-studio (InstancedMesh per material)', 'Moh4696/open-3d-skills (Kit/instancing)', 'Leonxlnx/sakura-realm (instanced blossoms)'], fit: 'Fewer bytes and DOM nodes for dense blossoms/lanterns/windows/rain; measure SVG byte change and Chrome capture time.' },
  { id: 'lantern-light-contact-shadows', priority: 'P1', phase: 'Phase 6 / visual pack lighting polish', technique: 'One named key-light side per shot; retain hue in shadows instead of grey/black; soft contact shadow/ambient occlusion ellipses under figures; warm lantern halo via radial gradients; keep 10-15% loud chroma on subject; lift/preserve detail in darkest areas.', sources: ['notmad42 frame PDF', 'mromidev/claude-animated-shorts lighting/grade reports', 'Moh4696/open-3d-skills AO/bloom notes'], fit: 'Directly evaluates against the five-check rubric and existing palette/packs; no new deps.' },
  { id: 'petals-wind-secondary-motion', priority: 'P2', phase: 'Phase 6', technique: 'Seeded wind/turbulence field for petals/leaves/embers; aerodynamic flutter via sin phase offsets; foreground/midground/background layers; secondary motion lag and follow-through.', sources: ['Leonxlnx/sakura-realm', 'rossark0/rossark-motion-skill', 'twentyai.xyz post'], fit: 'Improves existing petals/storm/weather beds and depth; deterministic from frame time.' },
  { id: 'caustic-water-shimmer', priority: 'P2', phase: 'Phase 6 / seaside backdrop', technique: 'Sum of travelling sine waves with golden-angle directions; bright caustic cell network clipped to water; layered offsets for refraction shimmer; koi/rings/ripples optional.', sources: ['ScottieFox/caustic-volume', 'iamtechartist/water-world', 'twentyai.xyz post'], fit: 'Upgrades seaside scenes already in the pack with pure SVG animation; no WebGL required.' },
  { id: 'deterministic-seekable-motion-qa', priority: 'P1', phase: 'Phase 4/6 QA', technique: 'Pure pose(t)/render(t) with one clock; independent builder vs critic gauntlet; contact sheets; measure pops, title collisions, frozen stretches, loudness/ducking, line/gaze/blink timing.', sources: ['echris6/motion-video-kit', 'rossark0/rossark-motion-skill', 'agiwhitelist/auteur', 'mromidev/claude-animated-shorts'], fit: 'Lumen already has pure time-based render; add storyboard/contact-sheet and craft-metric checks in Phase 6.' },
  { id: 'optional-threejs-previs-aid', priority: 'P3', phase: 'deferred evaluation', technique: 'Optional creator-side 3D blocking/previs or browser viewer, never in core render path.', sources: ['mrdoob/three.js', 'Moh4696/open-3d-skills'], fit: 'Only if measured authoring need appears and stays out of SVG output/checks.' },
];

result.search_notes = {
  websearch_tool: 'Returned "No search results found" for all queries tried on 2026-12-24.',
  duckduckgo_html: 'Blocked by bot challenge.',
  bing: 'Returned irrelevant/regional results.',
  working_sources: ['GitHub REST API (search/repos/contents)', 'raw.githubusercontent.com', 'registry.npmjs.org', 'unpkg.com', 'attached PDF via pdftotext', 'attached image inspected directly'],
  exact_post_lookup: 'No direct tutorial/repo found for the twentyai.xyz Instagram post; techniques researched independently.',
  skills_install_status: 'No skills installed; read via raw GitHub files only.',
};

const outFile = path.join(OUT, 'threejs_eval.json');
fs.writeFileSync(outFile, JSON.stringify(result, null, 1));
console.log(`wrote out/experiments/threejs_eval.json (${fs.statSync(outFile).size} bytes)`);
console.log(JSON.stringify({
  three: result.threejs.decision.adopt_as_core_renderer,
  probe: result.local_webgl_probe.summary,
  projects: result.surveyed_projects.length,
  skills: result.surveyed_skills.length,
  backlog: result.borrow_backlog.length,
}, null, 1));
