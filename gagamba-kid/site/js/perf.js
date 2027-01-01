// Chromebook & Low-Power Hardware Auto-Detection, Quality Presets & Adaptive Resolution Scaling.
// Keeps WebGL2 locked smoothly near 60 FPS on Intel Celeron/N-series UHD, ARM Mali/MediaTek,
// and SwiftShader Chromebooks while preserving full 2048px PCF visuals on desktop GPUs.

export const PERF_ORDER = ['fast', 'balanced', 'high'];

export const PERF_PRESETS = {
  fast: {
    id: 'fast',
    label: 'FAST',
    buttonLabel: '⚡ Fast [F10]',
    title: 'Chromebook / Fast (No Shadow Pass, Early-Z Sky, LOD)',
    shadowQuality: 0,      // 0 = off (relies on crisp sun/hemi + blob shadows)
    shadowSize: 512,
    shadowEveryN: 3,
    skyQuality: 0,         // 0 = fast 1-octave soft clouds
    antialias: false,
    maxDpr: 0.9,
    minResScale: 0.60,
    maxResScale: 1.0,
    drawDist: 118,
    detailDist: 42,
    maxParticles: 56,
    maxDebris: 24,
    minimapHz: 12,
    anisotropy: 1,
    trilinear: false,
    lowPolyFx: true,
    fastCss: true,
  },
  balanced: {
    id: 'balanced',
    label: 'MED',
    buttonLabel: '⚡ Med [F10]',
    title: 'Balanced (1024px 1-Tap Shadows @ 30Hz, 2-Octave Sky)',
    shadowQuality: 1,      // 1 = 1-tap shadow lookup
    shadowSize: 1024,
    shadowEveryN: 2,
    skyQuality: 1,         // 1 = 2-octave clouds
    antialias: false,
    maxDpr: 1.15,
    minResScale: 0.72,
    maxResScale: 1.0,
    drawDist: 158,
    detailDist: 66,
    maxParticles: 96,
    maxDebris: 42,
    minimapHz: 20,
    anisotropy: 2,
    trilinear: false,
    lowPolyFx: true,
    fastCss: false,
  },
  high: {
    id: 'high',
    label: 'HIGH',
    buttonLabel: '⚡ High [F10]',
    title: 'High Quality (2048px 5-Tap PCF Shadows, Full Sky)',
    shadowQuality: 2,      // 2 = 5-tap PCF
    shadowSize: 2048,
    shadowEveryN: 1,
    skyQuality: 2,         // 2 = full 4-octave FBM clouds
    antialias: true,
    maxDpr: 1.5,
    minResScale: 0.80,
    maxResScale: 1.0,
    drawDist: 195,
    detailDist: 96,
    maxParticles: 160,
    maxDebris: 75,
    minimapHz: 30,
    anisotropy: 4,
    trilinear: true,
    lowPolyFx: false,
    fastCss: false,
  },
};

export function detectHardwareProfile(env = null) {
  const nav = env || (typeof navigator !== 'undefined' ? navigator : {});
  const ua = String(nav.userAgent || '');
  const cores = Number(nav.hardwareConcurrency || 0);
  const memGb = Number(nav.deviceMemory || 0);
  const glRenderer = String(nav.glRenderer || '');

  const isChromebook = /\bCrOS\b/i.test(ua);
  const isSoftwareGL = /SwiftShader|llvmpipe|Software|Microsoft Basic Render/i.test(glRenderer);
  const isLowEndGPU = /Mali-G5|Mali-G7[12]|Mali-T|Adreno \(TM\) [345]|PowerVR|Intel\(R\) UHD Graphics 60[05]|Intel\(R\) HD Graphics [45]\d\d/i.test(glRenderer);
  const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);
  const isLowSpec = (cores > 0 && cores <= 4) || (memGb > 0 && memGb <= 4);

  if (isChromebook || isSoftwareGL || isLowEndGPU || (isMobile && isLowSpec)) {
    return { tier: 'fast', isChromebook, isSoftwareGL, isLowEnd: true };
  }
  if (isMobile || isLowSpec) {
    return { tier: 'balanced', isChromebook, isSoftwareGL, isLowEnd: false };
  }
  return { tier: 'high', isChromebook, isSoftwareGL, isLowEnd: false };
}

export function loadSavedTier(storageKey, fallbackTier) {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(storageKey);
      if (saved && PERF_PRESETS[saved]) return saved;
    }
  } catch {}
  return fallbackTier;
}

export function saveTier(storageKey, tier) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(storageKey, tier);
  } catch {}
}

export function probeGlRendererName(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) return String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return String(gl.getParameter(gl.RENDERER) || '');
  } catch {
    return '';
  }
}

export class AdaptivePerfController {
  constructor(initialTier = 'fast') {
    this.tier = PERF_PRESETS[initialTier] ? initialTier : 'fast';
    this.resScale = 1.0;
    this.emaMs = 16.6;
    this.fps = 60;
    this.adjustCooldown = 1.5;
    this.slowStreak = 0;
    this.fastStreak = 0;
    this.frameCount = 0;
    this.fpsSampleTime = 0;
    this.fpsSampleFrames = 0;
  }

  getPreset() {
    return PERF_PRESETS[this.tier];
  }

  setTier(tier) {
    if (!PERF_PRESETS[tier]) return this.getPreset();
    this.tier = tier;
    this.resScale = 1.0;
    this.slowStreak = 0;
    this.fastStreak = 0;
    this.adjustCooldown = 1.0;
    return this.getPreset();
  }

  cycleTier() {
    const idx = PERF_ORDER.indexOf(this.tier);
    return this.setTier(PERF_ORDER[(idx + 1) % PERF_ORDER.length]);
  }

  recordFrame(rawDtSec) {
    const dt = Math.max(0.001, Math.min(0.1, rawDtSec));
    const ms = dt * 1000;
    this.frameCount += 1;
    this.emaMs = this.emaMs * 0.90 + ms * 0.10;

    this.fpsSampleTime += dt;
    this.fpsSampleFrames += 1;
    if (this.fpsSampleTime >= 0.45) {
      this.fps = Math.round(this.fpsSampleFrames / this.fpsSampleTime);
      this.fpsSampleTime = 0;
      this.fpsSampleFrames = 0;
    }

    if (this.adjustCooldown > 0) {
      this.adjustCooldown = Math.max(0, this.adjustCooldown - dt);
      return this.resScale;
    }

    const p = this.getPreset();
    if (this.emaMs > 23.0) {
      this.slowStreak += dt;
      this.fastStreak = 0;
      if (this.slowStreak >= 0.65 && this.resScale > p.minResScale) {
        this.resScale = Math.max(p.minResScale, Math.round((this.resScale - 0.08) * 20) / 20);
        this.slowStreak = 0;
        this.adjustCooldown = 0.85;
      }
    } else if (this.emaMs < 15.2) {
      this.fastStreak += dt;
      this.slowStreak = 0;
      if (this.fastStreak >= 2.2 && this.resScale < p.maxResScale) {
        this.resScale = Math.min(p.maxResScale, Math.round((this.resScale + 0.05) * 20) / 20);
        this.fastStreak = 0;
        this.adjustCooldown = 1.25;
      }
    } else {
      this.slowStreak = Math.max(0, this.slowStreak - dt * 0.5);
      this.fastStreak = Math.max(0, this.fastStreak - dt * 0.5);
    }
    return this.resScale;
  }
}
