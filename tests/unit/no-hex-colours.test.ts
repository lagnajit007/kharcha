import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

// Rule: no hard-coded hex colours in src/. Vendored UI Arc files and the one documented
// colours file (for the manifest / theme-color meta) are exempt.
const root = join(__dirname, "..", "..", "src");
// google-mark.tsx: Google requires its exact brand colours on the sign-in button.
const exempt = [
  join("components", "arc") + sep,
  join("lib", "theme-colors.ts"),
  join("components", "google-mark.tsx"),
];
const hex = /#[0-9a-fA-F]{3,8}\b/g;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

describe("no hard-coded hex colours", () => {
  it("src/ uses UI Arc tokens only", () => {
    const offenders = walk(root)
      .filter((f) => /\.(tsx?|css)$/.test(f))
      .filter((f) => !exempt.some((e) => relative(root, f).startsWith(e)))
      .flatMap((f) =>
        (readFileSync(f, "utf8").match(hex) ?? []).map((m) => `${relative(root, f)}: ${m}`),
      );
    expect(offenders).toEqual([]);
  });
});
