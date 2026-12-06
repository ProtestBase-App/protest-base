import { statusFromSignals } from '@/utils/deviceIntegrity';

const CLEAN = { debuggerAttached: false, hooked: false, tampered: false, rooted: false };

describe('statusFromSignals', () => {
  it('is ok when nothing is found', () => {
    expect(statusFromSignals(CLEAN)).toBe('ok');
  });

  it.each(['debuggerAttached', 'hooked', 'tampered'] as const)('blocks when %s', (signal) => {
    expect(statusFromSignals({ ...CLEAN, [signal]: true })).toBe('blocked');
  });

  it('only warns on a rooted or jailbroken phone', () => {
    expect(statusFromSignals({ ...CLEAN, rooted: true })).toBe('rooted');
  });

  it('blocks a rooted phone that also has an active attack', () => {
    expect(statusFromSignals({ ...CLEAN, rooted: true, hooked: true })).toBe('blocked');
  });
});
