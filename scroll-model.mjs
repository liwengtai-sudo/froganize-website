// Distances, not wheel events, own the story. Native input is never intercepted.
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export function storyLayout(viewportHeight, mobile = false) {
  const height = Math.max(1, viewportHeight);
  const step = clamp(height * (mobile ? .78 : .92), mobile ? 450 : 560, 1000);
  const end = step * 5;
  return { step, end, height: height + end + height * .3 };
}

export function progressForScroll(pixels, step) {
  return clamp(pixels / step, 0, 5);
}

export function scrollForProgress(progress, step) {
  return clamp(progress, 0, 5) * step;
}

// Text translates exactly one CSS pixel per document pixel, in either direction.
export function copyOffset(chapter, progress, step) {
  return (chapter - progress) * step;
}

// A compact, distance-linked transition followed by a clear reading hold.
// This is deliberately linear; each visual applies its own single easing curve.
export function sceneForProgress(progress, reduced = false) {
  const p = clamp(progress, 0, 5);
  if (reduced) return Math.round(p);
  if (p === 5) return 5;
  const chapter = Math.floor(p);
  return chapter + clamp((p - chapter - .18) / .48, 0, 1);
}

// Keep manual distances untouched. Give the photo time for both names to be read.
export const AUTO_HOLDS_MS = Object.freeze([2600,2350,2650,4400,2850]);
export const AUTO_TRANSITION_MS = 1400;
export const AUTO_DURATION_MS = AUTO_HOLDS_MS.reduce((sum,n)=>sum+n,0) + AUTO_TRANSITION_MS*5;

export const PHOTO_DEMO_MS = 2700;
export function photoFrame(elapsedMs, reduced = false) {
  const ms = reduced ? PHOTO_DEMO_MS : Math.max(0, elapsedMs);
  const scan = clamp((ms-720)/1480,0,1);
  const rename = clamp((ms-2330)/370,0,1);
  return {
    phase: ms<720 ? "original" : ms<2330 ? "scanning" : rename<1 ? "renaming" : "named",
    scan, rename,
    light: Math.min(1,scan*14,(1-scan)*14)
  };
}

// A linear clock spans the whole handoff. Individual props ease their own
// movement once; the manual scroll model's compressed interval is not used.
export function automaticFrame(elapsedMs, startChapter = 0) {
  let elapsed = Math.max(0,elapsedMs);
  for(let chapter=clamp(Math.round(startChapter),0,5);chapter<5;chapter++) {
    if(elapsed < AUTO_HOLDS_MS[chapter]) return {progress:chapter,chapter,phase:"hold",holdMs:elapsed,blend:0,done:false};
    elapsed -= AUTO_HOLDS_MS[chapter];
    if(elapsed < AUTO_TRANSITION_MS) {
      const blend=elapsed/AUTO_TRANSITION_MS;
      return {progress:chapter+blend,chapter,phase:"transition",blend,done:false};
    }
    elapsed -= AUTO_TRANSITION_MS;
  }
  return {progress:5,chapter:5,phase:"end",blend:1,done:true};
}
