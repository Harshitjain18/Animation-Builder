// Visual pack for "The Last Light": wraps the lighthouse shot library and its SVG defs
// behind the generic Lumen visual-pack contract. No engine code imports this directly.
import { atmosphereDefs } from '../../src/art/atmosphere.js';
import { lighthouseDefs } from '../../src/art/lighthouse.js';
import { lampRoomDefs } from '../../src/art/lamp.js';
import { galleryDefs } from '../../src/art/gallery.js';
import { SHOTS, titleDefs, sceneDefs } from '../../src/film/shots.js';

export default {
  id: 'last-light',
  version: '1.0.0',
  defs() {
    // Same definition order as the v1 composer so frames stay byte-identical.
    return [atmosphereDefs(), lighthouseDefs(), lampRoomDefs(), galleryDefs(), titleDefs(), sceneDefs()].join('\n');
  },
  shots: SHOTS,
};
