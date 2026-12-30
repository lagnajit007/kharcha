import fs from "fs";
import path from "path";

const SRC_ROOT = path.resolve(__dirname, "..");

const ALLOWED_FILES = new Set([
  path.normalize("theme/motion.ts"),
  path.normalize("components/ui/motion.ts"),
  // Dedicated brand reveal choreography with its own explicit timing constants.
  path.normalize("components/kharcha/brand-splash.tsx"),
]);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.includes(".test.")) out.push(full);
  }
  return out;
}

describe("Motion token hygiene", () => {
  it("disallows raw Easing.* or numeric duration literals outside src/theme/motion.ts", () => {
    const violations: string[] = [];
    for (const file of walk(SRC_ROOT)) {
      const rel = path.relative(SRC_ROOT, file);
      if (ALLOWED_FILES.has(rel)) continue;
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (/\bEasing\./.test(line) || /\bduration:\s*\d+/.test(line)) {
          // Allow duration: 0 / duration: 1 instant snap fallbacks for reduced motion.
          if (/duration:\s*[01]\b/.test(line) && !/\bEasing\./.test(line)) return;
          violations.push(`${rel}:${idx + 1}: ${line.trim()}`);
        }
      });
    }
    expect(violations).toEqual([]);
  });
});
