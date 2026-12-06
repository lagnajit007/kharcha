import fs from "node:fs";
import path from "node:path";
import { checkCopyString, scanBetaCopySource } from "./copy-lint";

describe("copy lint rules", () => {
  it("rejects banned slop words, exclamation marks, nagging confirms, and founder TODOs", () => {
    expect(checkCopyString("Seamlessly track your finances")).not.toEqual([]);
    expect(checkCopyString("Unlock insights now")).not.toEqual([]);
    expect(checkCopyString("Oops! Something went wrong")).not.toEqual([]);
    expect(checkCopyString("Are you sure you want to delete?")).not.toEqual([]);
    expect(checkCopyString("All caught up!")).not.toEqual([]);
    expect(checkCopyString("TODO: add founder bio")).not.toEqual([]);
  });

  it("allows factual Kharcha copy including app-lock unlock terminology", () => {
    expect(checkCopyString("Spent in December so far")).toEqual([]);
    expect(checkCopyString("Unlock Kharcha")).toEqual([]);
    expect(checkCopyString("Unlock with fingerprint or face")).toEqual([]);
    expect(checkCopyString("Items stay as bought. Split a payment before tagging items.")).toEqual([]);
    expect(checkCopyString("Thanks. We got it.")).toEqual([]);
  });

  it("passes across all beta mobile UI screens and copy modules", () => {
    const srcRoot = path.resolve(__dirname, "..");
    const targets = ["app", "components", "lock", "lib/about-content.ts", "lib/home-comparison.ts", "lib/updates.ts"];
    const findings: string[] = [];

    const walk = (entry: string) => {
      const full = path.join(srcRoot, entry);
      if (!fs.existsSync(full)) return;
      const stat = fs.statSync(full);
      if (stat.isDirectory()) {
        for (const child of fs.readdirSync(full)) walk(path.join(entry, child));
        return;
      }
      if (!/\.(ts|tsx)$/.test(entry) || /\.test\.(ts|tsx)$/.test(entry)) return;
      const source = fs.readFileSync(full, "utf8");
      for (const issue of scanBetaCopySource(source)) {
        findings.push(`${entry}:${issue.line}: ${issue.reason} -> ${issue.text}`);
      }
    };

    for (const target of targets) walk(target);
    expect(findings).toEqual([]);
  });
});
