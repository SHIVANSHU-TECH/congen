import { describe, it, expect } from 'vitest';
import { HeyGenStubProvider } from '../src/heygen/heygen-stub-provider.js';

const SAMPLE = 'https://example.com/sample.mp4';

describe('HeyGenStubProvider gating', () => {
  it('refuses to construct without explicit opt-in', () => {
    expect(
      () => new HeyGenStubProvider({ sampleVideoUrl: SAMPLE, allowStubs: '0' }),
    ).toThrow(/disabled/);
  });

  it('requires a sampleVideoUrl even when enabled', () => {
    expect(
      () => new HeyGenStubProvider({ sampleVideoUrl: '', allowStubs: '1' }),
    ).toThrow(/sampleVideoUrl/);
  });
});

describe('HeyGenStubProvider behavior (dev only)', () => {
  const make = () =>
    new HeyGenStubProvider({ sampleVideoUrl: SAMPLE, allowStubs: '1', completeAfterSeconds: 0 });

  it('marks all ids as stubs', async () => {
    const p = make();
    const avatars = await p.getAvatars();
    const voices = await p.getVoices();
    expect(avatars.every((a) => a.id.startsWith('stub-'))).toBe(true);
    expect(voices.every((v) => v.id.startsWith('stub-'))).toBe(true);
  });

  it('completes a job and yields the sample url', async () => {
    const p = make();
    const { providerJobId } = await p.generateAvatarVideo({
      script: 'hi',
      avatarId: 'stub-avatar-1',
      voiceId: 'stub-voice-1',
    });
    expect(providerJobId.startsWith('stub-')).toBe(true);
    const status = await p.getGenerationStatus(providerJobId);
    expect(status.status).toBe('completed');
    const result = await p.getVideoResult(providerJobId);
    expect(result.url).toBe(SAMPLE);
  });

  it('throws on an unknown job id', async () => {
    const p = make();
    await expect(p.getGenerationStatus('stub-nope')).rejects.toThrow(/unknown stub job/);
  });
});
