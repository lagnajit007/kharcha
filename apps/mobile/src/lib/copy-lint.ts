export type CopyIssue = {
  line: number;
  reason: string;
  text: string;
};

const BANNED_PHRASES: { pattern: RegExp; label: string }[] = [
  { pattern: /\b(seamless|seamlessly)\b/i, label: "banned word: seamless" },
  { pattern: /\b(effortless|effortlessly)\b/i, label: "banned word: effortless" },
  { pattern: /\bempower\w*\b/i, label: "banned word: empower" },
  { pattern: /\bleverage\w*\b/i, label: "banned word: leverage" },
  { pattern: /\bsupercharge\w*\b/i, label: "banned word: supercharge" },
  { pattern: /\belevate\w*\b/i, label: "banned word: elevate" },
  { pattern: /\bjourney\b/i, label: "banned word: journey" },
  { pattern: /\bdelve\b/i, label: "banned word: delve" },
  { pattern: /\bsmart insights\b/i, label: "banned phrase: smart insights" },
  { pattern: /\bpowered by ai\b/i, label: "banned phrase: powered by AI" },
  { pattern: /\btailored\b/i, label: "banned word: tailored" },
  { pattern: /\boops\b/i, label: "banned phrase: Oops" },
  { pattern: /\bare you sure\b/i, label: "banned phrase: Are you sure" },
  { pattern: /\bplease note\b/i, label: "banned phrase: Please note" },
  { pattern: /\bwelcome back\b/i, label: "banned phrase: Welcome back" },
  { pattern: /\bTODO[:\s]/i, label: "unfilled TODO placeholder" },
];

function hasDisallowedUnlock(text: string): boolean {
  if (!/\bunlock\b/i.test(text)) return false;
  // Allow device/app-lock UI phrases while blocking marketing hype like "Unlock insights".
  if (/^\s*unlock(\s+kharcha|\s+with\s+fingerprint)/i.test(text)) return false;
  if (/\b(can't|cannot)\s+be\s+unlocked\b/i.test(text)) return false;
  if (/\b(fingerprint|face)\s+unlock\b/i.test(text)) return false;
  return true;
}

export function checkCopyString(text: string): string[] {
  const reasons: string[] = [];
  for (const rule of BANNED_PHRASES) {
    if (rule.pattern.test(text)) reasons.push(rule.label);
  }
  if (hasDisallowedUnlock(text)) reasons.push("banned word: unlock");
  if (text.includes("!")) reasons.push("exclamation mark in user copy");
  return reasons;
}

function isLikelyUiString(text: string, line: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 3 || !/[a-zA-Z]/.test(trimmed)) return false;
  if (/^(https?:|\/|\.|@\/|\.\.?\/|#)/.test(trimmed)) return false;
  if (/\b(import|from|className|accessibilityRole|keyboardType|font-sans|bg-|text-|border-)\b/.test(line) && !trimmed.includes(" ")) {
    return false;
  }
  if (/^[a-z0-9._-]+$/.test(trimmed)) return false;
  return true;
}

export function scanBetaCopySource(source: string): CopyIssue[] {
  const issues: CopyIssue[] = [];
  const lines = source.split(/\r?\n/);
  let inBlockComment = false;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const rawLine = lines[idx]!;
    const trimmed = rawLine.trim();
    if (inBlockComment) {
      if (trimmed.includes("*/")) inBlockComment = false;
      continue;
    }
    if (trimmed.startsWith("/*")) {
      if (!trimmed.includes("*/")) inBlockComment = true;
      continue;
    }
    if (trimmed.startsWith("//") || trimmed.startsWith("import ") || trimmed.startsWith("export type ")) continue;
    if (/^\s*className=/.test(rawLine)) continue;

    // Inspect quoted strings and JSX text spans on this line.
    const candidates: string[] = [];
    const quoteRe = /(["'])((?:\\.|(?!\1).)*)\1/g;
    let m: RegExpExecArray | null;
    while ((m = quoteRe.exec(rawLine)) !== null) {
      const value = m[2] ?? "";
      if (isLikelyUiString(value, rawLine)) candidates.push(value);
    }

    const jsxTextRe = /<[A-Za-z][^>]*>([^<>{}]+)</g;
    while ((m = jsxTextRe.exec(rawLine)) !== null) {
      const value = (m[1] ?? "").trim();
      if (isLikelyUiString(value, rawLine)) candidates.push(value);
    }

    for (const candidate of candidates) {
      for (const reason of checkCopyString(candidate)) {
        issues.push({ line: idx + 1, reason, text: candidate });
      }
    }
  }

  return issues;
}
