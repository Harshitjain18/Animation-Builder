// Visual pack for "Signal" — a project-owned, pure-SVG shot library.
//
// Contract (lumen/core/registry.js):
//   { id, version, defs(), shots: { [kind]: (ctx) => svgString } }
// Everything is deterministic code: no DOM, no files, no raster images, no clock.
// Four shots: radioRoom, carrierScope, antennaField, dawnDish (with end-card title).
// Coordinates are authored for 1280×720; the composer supplies the frame size in ctx.
import { packDefs } from './art/common.js';
import { radioRoom } from './art/radio_room.js';
import { carrierScope } from './art/carrier_scope.js';
import { antennaField } from './art/antenna_field.js';
import { dawnDish } from './art/dawn_dish.js';

export default {
  id: 'signal',
  version: '1.0.0',
  defs() {
    return packDefs();
  },
  shots: {
    radioRoom,
    carrierScope,
    antennaField,
    dawnDish,
  },
};
