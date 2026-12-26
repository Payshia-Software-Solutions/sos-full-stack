import { describe, expect, it } from 'vitest';
import { passwordProblem, problemText } from './password-reset';

describe('passwordProblem', () => {
  it('accepts two equal passwords of 6 characters', () => expect(passwordProblem('abc 12', 'abc 12')).toBe(''));
  it('refuses a short one', () => expect(passwordProblem('abc12', 'abc12')).toContain('6 characters'));
  it('refuses two different ones', () => expect(passwordProblem('abcdef', 'abcdeg')).toContain('not the same'));
  it('refuses a space at an end', () => {
    expect(passwordProblem('abcdef ', 'abcdef ')).toContain('space');
    expect(passwordProblem(' abcdef', ' abcdef')).toContain('space');
  });
});

describe('problemText', () => {
  it('explains when there is no answer', () => expect(problemText(new TypeError('Failed to fetch'), 'x')).toContain('Could not reach'));
  it('keeps what the server says', () => expect(problemText(new Error('Wrong code'), 'x')).toBe('Wrong code'));
  it('falls back', () => expect(problemText(null, 'x')).toBe('x'));
});
