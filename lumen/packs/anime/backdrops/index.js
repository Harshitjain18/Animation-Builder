// Public backdrop API: setting dispatch, weather layer and symbol palette accessor.
import { getPalette } from '../palette.js';
import { hill } from './hill.js';
import { room } from './room.js';
import { street } from './street.js';
import { abstractBg } from './abstract.js';
import { classroom } from './classroom.js';
import { train } from './train.js';
import { shrine } from './shrine/index.js';
import { seaside } from './seaside.js';
import { nightcity } from './nightcity.js';
import { rooftop } from './rooftop.js';

export function drawBackdrop(opt) {
  const { setting = 'rooftop', time = 'dusk', weather = 'none', framing = 'medium', t = 0 } = opt;
  const p = getPalette(time);
  const o = { treeX: framing === 'two' ? 1186 : 1100 };
  switch (setting) {
    case 'hill': return hill(t, p, time, weather, o);
    case 'room': return room(t, p, time, weather, o);
    case 'street': return street(t, p, time, weather);
    case 'abstract': return abstractBg(t, p, time, o);
    case 'classroom': return classroom(t, p, time, weather);
    case 'train': return train(t, p, time, weather);
    case 'shrine': return shrine(t, p, time, weather);
    case 'seaside': return seaside(t, p, time, weather);
    case 'nightcity': return nightcity(t, p, time, weather);
    case 'rooftop':
    default: return rooftop(t, p, time, weather);
  }
}

export { weatherLayer } from './weather.js';

export function symbolPalette(time) {
  return getPalette(time);
}

export default drawBackdrop;
