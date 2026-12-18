import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const UI_DIRS = ["app", "components", "lock"];
const HEX_ALLOWLIST = new Set(["theme.tsx", "playground.tsx", "studio-data.ts", "colors.ts"]);
const RAW_HEX_RE = /#[0-9a-fA-F]{3,8}\b/g;

function walkSourceFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSourceFiles(full, out);
    } else if ((entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) && !entry.name.includes(".test.")) {
      out.push(full);
    }
  }
  return out;
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
}

describe("UI language and consolidation guards", () => {
  it("forbids raw hex colours in screens, components, and lock UI", () => {
    const violations: string[] = [];
    for (const sub of UI_DIRS) {
      for (const file of walkSourceFiles(path.join(ROOT, sub))) {
        if (HEX_ALLOWLIST.has(path.basename(file))) continue;
        const code = stripComments(fs.readFileSync(file, "utf8"));
        const matches = code.match(RAW_HEX_RE);
        if (matches?.length) {
          violations.push(`${path.relative(ROOT, file)}: ${matches.join(", ")}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it("keeps one canonical implementation for IconButton, SegmentedControl, and screen chrome", () => {
    expect(fs.existsSync(path.join(ROOT, "components/ui/controls.tsx"))).toBe(false);
    expect(fs.existsSync(path.join(ROOT, "components/ui/ScreenHeader.tsx"))).toBe(false);

    const duplicates: string[] = [];
    for (const sub of UI_DIRS) {
      for (const file of walkSourceFiles(path.join(ROOT, sub))) {
        const rel = path.relative(ROOT, file).replace(/\\/g, "/");
        if (rel === "components/ui/primitives.tsx") continue;
        const code = fs.readFileSync(file, "utf8");
        if (/export\s+function\s+(IconButton|SegmentedControl|Segments|ScreenHeader|QuantityStepper)\b/.test(code)) {
          duplicates.push(rel);
        }
      }
    }
    expect(duplicates).toEqual([]);
  });
});
