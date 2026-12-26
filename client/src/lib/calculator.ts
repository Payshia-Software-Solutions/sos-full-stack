export type CalculatorState = {
  /** What is typed, such as "1500+10%", or the last result. */
  text: string;
  /** The sum that gave the result. Only while text is a result. */
  sum?: string;
  error?: string;
};

export const EMPTY_CALCULATOR: CalculatorState = { text: "" };

const MAX_LENGTH = 40;
const NUMBER = "\\d+(?:\\.\\d*)?(?:e[+-]?\\d+)?";
const OPERATORS = /[+\-×÷]+$/;
/** The number at the end, still being typed. */
const LAST_NUMBER = /\d*\.?\d*$/;

/**
 * Works out a sum. × and ÷ go before + and −. A percent after + or − is of the amount before it,
 * so 5000+10% is 5500. Returns null for a sum that is not finished, and NaN for a division by zero.
 */
export const calculate = (text: string): number | null => {
  const tokens = text.match(new RegExp(`${NUMBER}|[+\\-×÷%]`, "g")) ?? [];
  if (tokens.length === 0 || tokens.join("") !== text) return null;
  let at = 0;

  /** A number with its minus and percent sign. */
  const factor = (): { value: number; percent: boolean } | null => {
    const negative = tokens[at] === "-";
    if (negative) at++;
    const value = Number(tokens[at++] ?? NaN);
    if (Number.isNaN(value)) return null;
    const percent = tokens[at] === "%";
    if (percent) at++;
    return { value: (negative ? -value : value) / (percent ? 100 : 1), percent };
  };

  const term = () => {
    const first = factor();
    if (!first) return null;
    let { value, percent } = first;
    while (tokens[at] === "×" || tokens[at] === "÷") {
      const divide = tokens[at++] === "÷";
      const next = factor();
      if (!next) return null;
      value = divide ? value / next.value : value * next.value;
      percent = false;
    }
    return { value, percent };
  };

  const first = term();
  if (!first) return null;
  let total = first.value;
  while (tokens[at] === "+" || tokens[at] === "-") {
    const sign = tokens[at++] === "-" ? -1 : 1;
    const next = term();
    if (!next) return null;
    total += sign * (next.percent ? total * next.value : next.value);
  }
  if (at < tokens.length) return null;
  // Drops the noise of binary fractions, such as 0.1 + 0.2 = 0.30000000000000004. The + 0 turns -0 into 0
  return Number.isFinite(total) ? Number(total.toPrecision(12)) + 0 : NaN;
};

/** The state after a key: a digit, ".", "+", "-", "×", "÷", "%", "=", "back" or "clear". */
export const pressKey = (state: CalculatorState, key: string): CalculatorState => {
  const isResult = state.sum !== undefined;
  const { text } = state;

  if (key === "clear") return EMPTY_CALCULATOR;
  if (key === "back") return isResult ? EMPTY_CALCULATOR : { text: text.slice(0, -1) };
  if (key === "=") {
    const value = isResult ? null : calculate(text);
    if (value === null) return state;
    return Number.isNaN(value) ? { text, error: "Cannot divide by zero" } : { text: String(value), sum: text };
  }

  // After a result a number starts a new sum, and an operator goes on with the result
  const isDigit = /^\d$/.test(key);
  const before = isResult && (isDigit || key === ".") ? "" : text;
  if (before.length >= MAX_LENGTH) return state;

  if (isDigit || key === ".") {
    if (before.endsWith("%")) return state;
    const number = before.match(LAST_NUMBER)![0];
    if (key === ".") return number.includes(".") ? state : { text: before + (number ? "." : "0.") };
    return { text: (number === "0" ? before.slice(0, -1) : before) + key };
  }
  if (key === "%") return /[\d.]$/.test(before) ? { text: `${before}%` } : state;

  // An operator replaces the one before it. A minus after × or ÷ makes the next number negative.
  if (key === "-" && /[×÷]$/.test(before)) return { text: `${before}-` };
  const start = before.replace(OPERATORS, "");
  if (!start) return key === "-" ? { text: "-" } : state;
  return { text: start + key };
};

/** Adds thousands commas and spaces around the operators. */
export const showSum = (text: string): string =>
  text
    .replace(new RegExp(`${NUMBER}|[+\\-×÷]`, "g"), (part, at: number) => {
      if (/^\d/.test(part)) return part.replace(/^\d+/, (whole) => whole.replace(/\B(?=(\d{3})+$)/g, ","));
      const sign = part === "-" ? "−" : part;
      return at === 0 || /[×÷]/.test(text[at - 1]) ? sign : ` ${sign} `;
    })
    .trimEnd();

/** The calculator key of a keyboard key. */
export const keyOf = (key: string): string | undefined => {
  if (/^[\d.+\-%=]$/.test(key)) return key;
  return { "*": "×", "/": "÷", Enter: "=", Backspace: "back", Delete: "clear", c: "clear", C: "clear" }[key];
};
