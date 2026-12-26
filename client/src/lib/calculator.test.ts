import { describe, expect, it } from 'vitest';
import { calculate, EMPTY_CALCULATOR, keyOf, pressKey, showSum } from './calculator';

const type = (keys: string) => [...keys].reduce((state, key) => pressKey(state, key), EMPTY_CALCULATOR);

describe('calculate', () => {
  it.each([
    ['2+3×4', 14], ['10-4-3', 3], ['100÷4÷5', 5], ['0.1+0.2', 0.3], ['-5+2', -3], ['6×-2', -12], ['1.5e+21×2', 3e21], ['0×-5', 0],
  ])('%s is %d', (sum, result) => expect(calculate(sum)).toBe(result));

  it('takes a percent after + or - from the amount before it', () => {
    expect(calculate('5000+10%')).toBe(5500);
    expect(calculate('5000-10%')).toBe(4500);
    expect(calculate('5000×10%')).toBe(500);
    expect(calculate('1000+500×10%')).toBe(1050);
    expect(calculate('50%')).toBe(0.5);
  });

  it('tells an unfinished sum from a division by zero', () => {
    for (const sum of ['', '5+', '-', '5×-']) expect(calculate(sum)).toBeNull();
    expect(calculate('5÷0')).toBeNaN();
  });
});

describe('pressKey', () => {
  it('goes on with a result after an operator, and starts again after a digit', () => {
    expect(type('5+3=')).toEqual({ text: '8', sum: '5+3' });
    expect(type('5+3=×2=').text).toBe('16');
    expect(type('5+3=7')).toEqual({ text: '7' });
    expect(type('5+3=.5').text).toBe('0.5');
  });

  it('keeps the sum well formed', () => {
    expect(type('007').text).toBe('7');
    expect(type('1.2.3').text).toBe('1.23');
    expect(type('5+×3').text).toBe('5×3');
    expect(type('5×-+3').text).toBe('5+3');
    expect(type('+×5').text).toBe('5');
    expect(type('5%%3').text).toBe('5%');
    expect(type('10+0').text).toBe('10+0');
  });

  it('shows an error for a division by zero, and leaves an unfinished sum alone', () => {
    expect(type('5÷0=')).toEqual({ text: '5÷0', error: 'Cannot divide by zero' });
    expect(type('5+=')).toEqual({ text: '5+' });
    expect(pressKey(type('5÷0='), 'back')).toEqual({ text: '5÷' });
    expect(pressKey(type('5+3='), 'back')).toEqual(EMPTY_CALCULATOR);
  });
});

it('shows a sum with commas and spaces', () => {
  expect(showSum('1234567.8912+10%')).toBe('1,234,567.8912 + 10%');
  expect(showSum('-5×-2000')).toBe('−5 × −2,000');
  expect(showSum('5+')).toBe('5 +');
});

it('knows the keys of the keyboard', () => {
  expect(['7', '*', '/', 'Enter', 'Backspace', 'a', 'Tab'].map(keyOf)).toEqual(['7', '×', '÷', '=', 'back', undefined, undefined]);
});
