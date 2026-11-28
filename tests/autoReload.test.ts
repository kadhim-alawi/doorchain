import { describe, expect, it } from 'vitest';
import { shouldReload } from '../src/ui/autoReload';

const idle = { hadController: true, boxHasText: false, resultShown: false, compact: false };

describe('shouldReload (auto-refresh after an app update)', () => {
  it('reloads a returning visitor who is not in the middle of anything', () => {
    expect(shouldReload(idle)).toBe(true);
  });
  it('never reloads on a first visit', () => {
    expect(shouldReload({ ...idle, hadController: false })).toBe(false);
  });
  it('never throws away pasted text', () => {
    expect(shouldReload({ ...idle, boxHasText: true })).toBe(false);
  });
  it('never hides a result the person is reading', () => {
    expect(shouldReload({ ...idle, resultShown: true })).toBe(false);
  });
  it('never reloads the extension card, whose text cannot be recovered', () => {
    expect(shouldReload({ ...idle, compact: true })).toBe(false);
  });
});
