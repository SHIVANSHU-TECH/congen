/**
 * Frozen render + pipeline constants.
 *
 * These are the *proven* v7 production values (see docs / the v7 build report).
 * They are the contract between the TS layer and the Python render worker.
 * Changing a value here changes the output of every render — treat as an ABI.
 */

// ---- Canvas / encoding -----------------------------------------------------

export const VIDEO = {
  width: 1080,
  height: 1920,
  aspectRatio: '9:16',
  fps: 25,
  // libx264, slow preset, ~7.5–8 Mbps target. CRF is the primary knob; the
  // maxrate/bufsize cap the peaks so Instagram re-encode stays clean.
  videoCodec: 'libx264',
  preset: 'slow',
  crf: 18,
  maxrateKbps: 8000,
  bufsizeKbps: 12000,
  pixelFormat: 'yuv420p',
  faststart: true,
  audioCodec: 'aac',
  audioBitrateKbps: 192,
  audioSampleRate: 48000,
} as const;

// ---- Loudness targets (EBU R128) ------------------------------------------

/**
 * Final master loudness. Instagram normalizes to ~-14 LUFS; we deliver a hair
 * hotter so it survives their re-encode without being pumped.
 *
 * NOTE: single-pass loudnorm overshoots by 2–4 LUFS, so we target -10.5 and
 * trim -0.4 dB after (see AUDIO.loudnormFilter).
 */
export const LOUDNESS = {
  targetLufs: -14.64,
  truePeakDb: -1.46,
  loudnormI: -10.5,
  loudnormTP: -2.5,
  loudnormLRA: 11,
  postTrimDb: -0.4,
} as const;

// ---- Audio engine ----------------------------------------------------------

export const AUDIO = {
  /**
   * Voice cleanup + presence chain, applied to the narration/avatar track
   * BEFORE mixing. Order matters.
   */
  voiceChain: [
    'afftdn=nr=12:nf=-25:tn=1', // denoise
    'highpass=f=80', // kill rumble
    'equalizer=f=200:t=q:w=2:g=-2', // tame mud
    'equalizer=f=3000:t=q:w=1.5:g=3', // presence
    'volume=2.5', // bring up to mix level
  ] as const,

  /**
   * MANDATORY: normalize=0. With the default normalize=1, amix divides every
   * input by N and the voice collapses to ~-40 LUFS. We control levels
   * manually via per-track volume instead.
   */
  amixNormalize: 0,

  /** Final master normalization (single pass) + the corrective trim. */
  loudnormFilter:
    'loudnorm=I=-10.5:TP=-2.5:LRA=11,volume=-0.4dB',

  /** Relative mix levels (linear gain multipliers, pre-loudnorm). */
  levels: {
    voice: 1.0,
    bgm: 0.18, // BGM MUST sit under the voice
    sfx: 0.35, // 30–40% of voice
  },

  /** BGM ducks under narration by this much while voice is present. */
  bgmDuckDb: -9,
} as const;

// ---- Motion / transitions --------------------------------------------------

export const MOTION = {
  kenBurnsZoomPerFrame: 0.0008, // zoompan zoom increment / frame
  hostZoomAmount: 0.04, // 4% slow push, alternating in/out
  hostUpscale: 1.1, // upscale before zoom to avoid edge reveal
  dissolveSeconds: 0.12, // cross-dissolve between scenes
  lightLeakTransitions: 3, // light leaks on the FIRST N cuts only
  splitFeatherPx: 80, // gradient feather at the split seam
} as const;

// ---- Captions --------------------------------------------------------------

export const CAPTIONS = {
  fontFamily: 'Arial Bold',
  fontSizePt: 54,
  minFontSizePt: 30,
  autoShrinkStepPt: 4,
  maxWidthFraction: 0.88, // shrink if text exceeds 88% of frame width
  maxWordsPerLine: 6, // wrap beyond this
  pill: {
    // radius = height / 2 (full pill), bg rgba
    bg: [17, 17, 17, 220] as const,
    paddingX: 40,
    paddingY: 24,
  },
  /**
   * Face-aware vertical position (fraction of frame height, caption center).
   * Keeps captions off faces.
   */
  positionByContext: {
    host: 0.82, // avatar face is upper/center → caption low
    broll_with_face: 0.15, // face present → caption high
    broll_no_face: 0.45, // no face → caption mid
  },
} as const;

// ---- Credits (configurable via env; these are the defaults) ---------------

export const CREDITS = {
  standardRender: 1,
  premiumRender: 4,
  signupGrant: 10,
} as const;

// ---- R2 object key prefixes ------------------------------------------------

export const R2_PREFIX = {
  avatar: (projectId: string) => `projects/${projectId}/avatar`,
  assets: (projectId: string) => `projects/${projectId}/assets`,
  renders: (projectId: string) => `projects/${projectId}/renders`,
  thumbnails: (projectId: string) => `projects/${projectId}/thumbnails`,
  temp: (projectId: string) => `projects/${projectId}/temp`,
} as const;

// ---- Queue names -----------------------------------------------------------

export const QUEUE = {
  render: 'render',
} as const;

// ---- Scene-plan constraints ------------------------------------------------

export const SCENE_PLAN = {
  minScenes: 3,
  maxScenes: 30,
  minSceneSeconds: 1.0,
  maxSceneSeconds: 20.0,
  /** Duration tolerance: sum(scene durations) must be within this of target. */
  durationToleranceSeconds: 2.0,
} as const;
