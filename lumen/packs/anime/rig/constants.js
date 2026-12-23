// Shared rig geometry, mood table and gaze vectors.
export const FACE = 'M 0 -124 C 52 -124 92 -92 94 -34 C 96 12 88 52 66 84 C 44 112 20 130 0 134 C -20 130 -44 112 -66 84 C -88 52 -96 12 -94 -34 C -92 -92 -52 -124 0 -124 Z';
export const BODY = 'M -44 150 C -86 152 -132 168 -166 198 C -184 214 -198 250 -206 300 C -214 352 -218 392 -222 430 L 222 430 C 218 392 214 352 206 300 C 198 250 184 214 166 198 C 132 168 86 152 44 150 Z';

export const MOODS = {
  neutral: { eye: 1, browY: 0, browRot: 0, blush: 0.12, mouth: 'neutral' },
  soft: { eye: 0.8, browY: 1, browRot: -2, blush: 0.26, mouth: 'soft' },
  smile: { eye: 0.94, browY: -1, browRot: -3, blush: 0.32, mouth: 'smile' },
  resolve: { eye: 0.76, browY: 3, browRot: 12, blush: 0.08, mouth: 'resolve' },
  sad: { eye: 0.9, browY: -2, browRot: -12, blush: 0.16, mouth: 'sad' },
  surprise: { eye: 1.1, browY: -8, browRot: -4, blush: 0.16, mouth: 'surprise', irisScale: 0.84 },
  angry: { eye: 0.7, browY: 4, browRot: 15, blush: 0.1, mouth: 'angry' },
};

export const GAZE_VEC = {
  camera: { x: 0, y: 0 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
};
