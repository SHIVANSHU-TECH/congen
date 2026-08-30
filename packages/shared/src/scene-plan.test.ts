import { describe, it, expect } from 'vitest';
import { parseScenePlan, ScenePlan } from './scene-plan.js';

/** A minimal valid 3-scene, 30s plan. */
function validPlan() {
  return {
    title: 'Why the sky is blue',
    hook: 'Ever wondered why the sky is blue?',
    duration: 30,
    scenes: [
      {
        id: 1,
        start: 0,
        end: 10,
        narration: 'Sunlight looks white but is made of every color.',
        visual_type: 'host',
        visual_prompt: 'host explaining to camera',
        asset_query: null,
        caption: 'Sunlight is every color',
        caption_emphasis: [{ text: 'every color' }],
        layout: 'host',
        motion: 'none',
        sfx: 'none',
        bgm_mood: 'calm',
      },
      {
        id: 2,
        start: 10,
        end: 20,
        narration: 'Air scatters blue light more than red.',
        visual_type: 'broll_video',
        visual_prompt: 'blue sky timelapse',
        asset_query: 'blue sky clouds timelapse',
        caption: 'Air scatters blue light',
        caption_emphasis: [],
        layout: 'broll',
        motion: 'zoom_in',
        sfx: 'whoosh',
        bgm_mood: 'uplifting',
      },
      {
        id: 3,
        start: 20,
        end: 30,
        narration: 'So we see a blue sky. Follow for more.',
        visual_type: 'graphic',
        visual_prompt: 'stat card',
        asset_query: null,
        caption: 'Follow for more',
        caption_emphasis: [],
        layout: 'auto',
        motion: 'cta',
        sfx: 'pop',
        bgm_mood: 'triumph',
      },
    ],
    cta: { text: 'Follow for more science' },
  };
}

describe('ScenePlan', () => {
  it('accepts a well-formed plan', () => {
    const res = parseScenePlan(validPlan());
    expect(res.ok).toBe(true);
  });

  it('applies defaults for optional scene fields', () => {
    const plan = validPlan();
    // strip defaulted fields from scene 1
    const s = plan.scenes[0] as Record<string, unknown>;
    delete s.caption_emphasis;
    delete s.layout;
    delete s.motion;
    delete s.sfx;
    delete s.bgm_mood;
    const parsed = ScenePlan.parse(plan);
    expect(parsed.scenes[0]!.layout).toBe('auto');
    expect(parsed.scenes[0]!.motion).toBe('none');
    expect(parsed.scenes[0]!.caption_emphasis).toEqual([]);
  });

  it('rejects a first scene that does not start at 0', () => {
    const plan = validPlan();
    plan.scenes[0]!.start = 2;
    const res = parseScenePlan(plan);
    expect(res.ok).toBe(false);
  });

  it('rejects gaps/overlaps between scenes', () => {
    const plan = validPlan();
    plan.scenes[1]!.start = 11; // scene 0 ends at 10 → gap
    const res = parseScenePlan(plan);
    expect(res.ok).toBe(false);
  });

  it('rejects duplicate scene ids', () => {
    const plan = validPlan();
    plan.scenes[1]!.id = 1;
    const res = parseScenePlan(plan);
    expect(res.ok).toBe(false);
  });

  it('rejects total duration far from declared duration', () => {
    const plan = validPlan();
    plan.duration = 60; // scenes only sum to 30
    const res = parseScenePlan(plan);
    expect(res.ok).toBe(false);
  });

  it('rejects emphasis text not present in the caption', () => {
    const plan = validPlan();
    plan.scenes[0]!.caption_emphasis = [{ text: 'not in caption' }];
    const res = parseScenePlan(plan);
    expect(res.ok).toBe(false);
  });

  it('rejects too few scenes', () => {
    const plan = validPlan();
    plan.scenes = [plan.scenes[0]!];
    plan.scenes[0]!.end = 30;
    const res = parseScenePlan(plan);
    expect(res.ok).toBe(false);
  });

  it('rejects a scene whose end precedes its start', () => {
    const plan = validPlan();
    plan.scenes[0]!.end = 0;
    const res = parseScenePlan(plan);
    expect(res.ok).toBe(false);
  });
});
