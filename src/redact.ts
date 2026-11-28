/**
 * Removes personal data before a ticket leaves our boundary (model call, logs).
 * Deliberately conservative: a false positive costs a little context; a miss leaks data.
 */
const luhnValid = (digits: string): boolean => {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (double) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
};

interface Rule { type: string; pattern: RegExp; test?: (match: string) => boolean }

const RULES: Rule[] = [
  { type: "secret", pattern: /\b(?:password|passcode|pwd|otp|pin)\s*(?:is|=|:)?\s*\S+/gi },
  { type: "email", pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  {
    type: "card",
    pattern: /\b(?:\d[ -]?){13,19}\b/g,
    test: (m) => { const d = m.replace(/\D/g, ""); return d.length >= 13 && d.length <= 19 && luhnValid(d); },
  },
  { type: "national_id", pattern: /\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g },
  { type: "phone", pattern: /(?:\+?\d{1,3}[ -]?)?(?:\(?\d{2,5}\)?[ -]?)\d{3,5}[ -]?\d{4,5}\b/g, test: (m) => m.replace(/\D/g, "").length >= 10 },
];

export interface Redacted { text: string; counts: Record<string, number> }

export function redact(input: string): Redacted {
  const counts: Record<string, number> = {};
  let text = input.normalize("NFKC").replace(/[​-‍﻿]/g, "");
  for (const rule of RULES) {
    text = text.replace(rule.pattern, (match) => {
      if (rule.test && !rule.test(match)) return match;
      counts[rule.type] = (counts[rule.type] ?? 0) + 1;
      return `[${rule.type.toUpperCase()}]`;
    });
  }
  return { text, counts };
}

/** Used by evals and tests: true if anything that looks like personal data survived. */
export function containsPii(text: string): boolean {
  return redact(text).text !== text.normalize("NFKC").replace(/[​-‍﻿]/g, "");
}
