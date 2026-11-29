/* ENY Motors v23k, published main.js b58480b and manifest v16.
   Preserve its linear physical input calibration and capped spring.
   Equus additionally zeroes the spring at input idle to hold the horse. */
(() => {
'use strict';
const HERO_MAX_NOTCHES_PER_EVENT=4,HERO_PIXELS_PER_NOTCH=100,HERO_LINES_PER_NOTCH=3;
const activeVariant=window.EquusIndex||{fps:24,packets:Array(163)};
// Optional precision lens: one hundred times less addressed media distance
// per wheel detent than ENY (not a fictitious blend of two default tempos).
const precision=new URLSearchParams(location.search).get('tempo')==='100x';
const heroFramesPerNotch=precision?10/100:10;
let lastHeroWheelDiagnostics=null;const heroWheelLog=[];
const HERO_APPLE_INPUT = /Mac|iPhone|iPad|iPod/i.test(
  (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || ''
) || /Mac OS X/.test(navigator.userAgent || '');

function heroDetentsFromLegacy(legacy) {
  const magnitude = Math.abs(legacy);
  if (!magnitude || HERO_APPLE_INPUT) return 0;
  const dpr = Math.max(0.5, Number(window.devicePixelRatio) || 1);
  for (const ticks of [magnitude / 120, magnitude * dpr / 120]) {
    const whole = Math.round(ticks);
    if (whole >= 1 && whole <= HERO_MAX_NOTCHES_PER_EVENT && Math.abs(ticks - whole) <= 0.04 * whole) {
      return whole;
    }
  }
  return 0;
}

function heroDetentsFromPixels(pixels) {
  if (HERO_APPLE_INPUT) return 0;
  for (const base of [120, 100, 53, 40]) {
    const count = Math.round(pixels / base);
    if (count < 1 || count > HERO_MAX_NOTCHES_PER_EVENT) continue;
    if (Math.abs(pixels - base * count) <= Math.max(3, base * 0.08) * count) return count;
  }
  return 0;
}

function heroLegacyWheelDelta(event) {
  if (!event) return 0;
  const y = Number(event.wheelDeltaY);
  if (Number.isFinite(y) && y !== 0) return y;
  const any = Number(event.wheelDelta);
  return Number.isFinite(any) ? any : 0;
}

function normalizeHeroWheel(event) {
  const deltaY = Number(event && event.deltaY) || 0;
  // Sideways gestures (Shift+wheel, horizontal trackpad swipe) are not meant
  // for the film and are left to the browser.
  if (Math.abs(Number(event && event.deltaX) || 0) > Math.abs(deltaY)) return null;
  const deltaMode = Number(event && event.deltaMode) || 0;
  const legacy = heroLegacyWheelDelta(event);
  const direction = Math.sign(deltaY || -legacy);
  if (!direction) return null;

  let notches;
  let kind;
  const legacyDetents = Math.sign(-legacy) === direction ? heroDetentsFromLegacy(legacy) : 0;
  const pixelDetents = !legacy && deltaMode === 0 ? heroDetentsFromPixels(Math.abs(deltaY)) : 0;
  if (legacyDetents) {
    notches = legacyDetents;
    kind = 'wheel-detent';
  } else if (pixelDetents) {
    notches = pixelDetents;
    kind = 'pixel-detent';
  } else if (deltaMode === 1) {
    notches = Math.abs(deltaY) / HERO_LINES_PER_NOTCH;
    kind = 'line';
  } else if (deltaMode === 2) {
    notches = Math.abs(deltaY) * HERO_LINES_PER_NOTCH;
    kind = 'page';
  } else {
    notches = Math.abs(deltaY) / HERO_PIXELS_PER_NOTCH;
    kind = 'pixels';
  }
  notches = Math.min(HERO_MAX_NOTCHES_PER_EVENT, notches);

  const result = {
    notches: direction * notches,
    frames: direction * notches * heroFramesPerNotch,
    pixels: direction * notches * HERO_PIXELS_PER_NOTCH,
    kind
  };
  lastHeroWheelDiagnostics = {
    rawDeltaY: deltaY,
    deltaMode,
    legacyDelta: legacy,
    kind,
    notches: result.notches,
    frames: result.frames,
    framesPerNotch: heroFramesPerNotch,
    secondsPerNotch: activeVariant ? heroFramesPerNotch / activeVariant.fps : null
  };
  heroWheelLog.push({
    t: Math.round(Number(event && event.timeStamp) || performance.now()),
    deltaY,
    deltaMode,
    legacy,
    kind,
    notches: Math.round(result.notches * 1000) / 1000
  });
  if (heroWheelLog.length > 80) heroWheelLog.splice(0, heroWheelLog.length - 80);
  return result;
}

window.EquusWheel=Object.freeze({normalizeHeroWheel,profile:Object.freeze({
 framesPerNotch:heroFramesPerNotch,omega:14,maxSpeed:1.75,leadNotches:1.5,idleMs:120
})});
})();
