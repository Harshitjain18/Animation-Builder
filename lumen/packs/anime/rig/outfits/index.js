// Outfit dispatch: compose shared shell, one style branch and the common finish.
import { outfitBase, outfitFinish } from './shell.js';
import { sailorOutfit } from './sailor.js';
import { coatOutfit } from './coat.js';
import { hoodieOutfit } from './hoodie.js';
import { dressOutfit } from './dress.js';
import { shirtOutfit } from './shirt.js';

const BRANCHES = {
  sailor: sailorOutfit,
  coat: coatOutfit,
  hoodie: hoodieOutfit,
  dress: dressOutfit,
  shirt: shirtOutfit,
};

export function torsoOutfit(style, cols, uid) {
  let s = outfitBase(cols, uid);
  s += (BRANCHES[style] || BRANCHES.shirt)(cols);
  s += outfitFinish(cols);
  return s;
}
