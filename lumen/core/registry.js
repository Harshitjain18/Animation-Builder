// Visual pack registry: composes independent packs (shot libraries, SVG defs, overlays)
// into one film-agnostic registry. A pack is a plain object:
//   { id, version?, defs?(): string, shots: { [kind]: (ctx) => svgString }, overlays?: [fn] }
// Packs are data + pure functions, so the same registry runs in Node and in the browser.

export function normalizePack(p) {
  const pack = p && p.default ? p.default : p;
  if (!pack || typeof pack !== 'object') throw new Error('Visual pack must be an object');
  if (!pack.id) throw new Error('Visual pack needs an id');
  if (!pack.shots || typeof pack.shots !== 'object') throw new Error(`Visual pack "${pack.id}" needs a shots map`);
  return pack;
}

export function createVisualRegistry(packs = []) {
  const shots = Object.create(null);
  const overlays = [];
  const defsFns = [];
  const ids = [];
  for (const raw of packs) {
    const pack = normalizePack(raw);
    if (ids.includes(pack.id)) throw new Error(`Duplicate visual pack id: ${pack.id}`);
    ids.push(pack.id);
    for (const [kind, fn] of Object.entries(pack.shots)) {
      if (typeof fn !== 'function') throw new Error(`Shot "${kind}" in pack "${pack.id}" is not a function`);
      if (shots[kind]) throw new Error(`Shot kind "${kind}" is defined by both "${shots[kind].pack}" and "${pack.id}"`);
      shots[kind] = Object.assign((ctx) => fn(ctx), { pack: pack.id });
    }
    if (typeof pack.defs === 'function') defsFns.push({ id: pack.id, fn: pack.defs });
    for (const ov of pack.overlays || []) {
      if (typeof ov !== 'function') throw new Error(`Overlay in pack "${pack.id}" is not a function`);
      overlays.push(ov);
    }
  }
  let _defs = null;
  return {
    packs: ids,
    shots,
    overlays,
    has(kind) { return !!shots[kind]; },
    kinds() { return Object.keys(shots); },
    globalDefs() {
      if (_defs == null) _defs = defsFns.map(({ fn }) => fn() || '').join('\n');
      return _defs;
    },
    reset() { _defs = null; },
  };
}
