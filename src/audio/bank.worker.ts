import { RECIPES, render } from './synth';

// One sound at a time, so the first ones can be heard while the rest are still being worked out
RECIPES.forEach((_, i) => {
  const s = render(i);
  (self as unknown as { postMessage: (m: unknown, t: Transferable[]) => void }).postMessage(s, [s.data.buffer as ArrayBuffer]);
});
