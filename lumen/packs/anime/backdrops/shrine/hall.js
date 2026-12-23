// Shrine hall facade seen through the torii gate.
import { shade, path, ellipse, circle, rect, line } from '../../../../core/svg.js';

export function shrineHall(p, time) {
  let hall = '';
  hall += path('M 512 392 C 548 352 592 346 640 346 C 688 346 732 352 768 392 L 748 410 L 532 410 Z', { fill: shade(p.wood, -0.28) });
  hall += path('M 512 392 C 556 364 724 364 768 392 L 758 404 C 716 380 564 380 522 404 Z', { fill: p.wood });
  hall += path('M 540 406 C 584 384 696 384 740 406 L 734 420 C 692 400 588 400 546 420 Z', { fill: shade(p.wood, -0.2) });
  hall += rect(552, 418, 176, 138, { fill: p.woodShade });
  hall += rect(552, 418, 176, 142, { fill: 'none', stroke: shade(p.wood, -0.32), 'stroke-width': 5 });
  for (let i = 0; i < 4; i++) {
    const px = 564 + i * 48;
    hall += rect(px, 424, 12, 136, { fill: p.wood });
    hall += rect(px + 8, 424, 4, 136, { fill: p.ink, opacity: 0.28 });
  }
  hall += rect(612, 444, 56, 92, { rx: 2, fill: p.window, opacity: 0.86 });
  hall += rect(612, 444, 56, 92, { rx: 2, fill: 'none', stroke: shade(p.wood, -0.3), 'stroke-width': 4 });
  hall += line(640, 444, 640, 536, { stroke: shade(p.wood, -0.3), 'stroke-width': 3.4, opacity: 0.8 });
  for (let i = 0; i < 4; i++) hall += line(614, 462 + i * 20, 666, 462 + i * 20, { stroke: shade(p.wood, -0.3), 'stroke-width': 2.2, opacity: 0.5 });
  hall += ellipse(640, 492, 96, 90, { fill: `url(#an-windowglow-${time})`, opacity: time === 'day' ? 0.25 : 0.72 });
  hall += rect(534, 552, 212, 12, { rx: 3, fill: shade(p.wood, -0.34) });
  hall += rect(534, 552, 212, 4, { fill: p.rim, opacity: 0.2 });
  // offering box + bell rope in the doorway
  hall += rect(604, 538, 72, 16, { rx: 2, fill: shade(p.wood, -0.38) });
  hall += circle(640, 470, 9, { fill: '#d5b06a', stroke: shade(p.wood, -0.4), 'stroke-width': 2 });
  hall += line(640, 479, 640, 534, { stroke: p.rim, 'stroke-width': 4, opacity: 0.6 });
  return hall;
}
