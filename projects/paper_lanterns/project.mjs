// Project manifest for "paper_lanterns". It compiles ./creative.mjs into a normal Lumen project;
// keep creative decisions in creative.mjs and put reusable craft in packs, not here.
import { defineCreativeProject } from '../../lumen/creative/project.js';
import creative from './creative.mjs';

export default defineCreativeProject(creative);
