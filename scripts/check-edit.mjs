// Claude Code PostToolUse hook: lint the edited file and typecheck the project.
// Exit 2 sends the errors back to Claude so it fixes them before moving on.
import { execFileSync } from "node:child_process";
import { relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
let input = "";
for await (const chunk of process.stdin) input += chunk;

let file;
try {
  const data = JSON.parse(input);
  file = data.tool_input?.file_path ?? data.tool_response?.filePath;
} catch {
  process.exit(0);
}
if (!file) process.exit(0);

const rel = relative(root, resolve(file));
const inProject =
  !rel.startsWith("..") &&
  !rel.startsWith("node_modules") &&
  !rel.startsWith(".next") &&
  !rel.startsWith("apps/mobile") &&
  !rel.startsWith("apps\\mobile");
if (!inProject || !/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(rel)) process.exit(0);

const run = (args) => {
  try {
    execFileSync(process.execPath, args, { cwd: root, stdio: "pipe", encoding: "utf8" });
    return "";
  } catch (e) {
    return `${e.stdout ?? ""}${e.stderr ?? ""}`.trim();
  }
};

const problems = [];
const lint = run([resolve(root, "node_modules/eslint/bin/eslint.js"), rel]);
if (lint) problems.push(`ESLint (${rel}):\n${lint}`);
if (/\.(ts|tsx)$/.test(rel)) {
  const tscArgs = [
    resolve(root, "node_modules/typescript/bin/tsc"),
    "--noEmit",
    "--pretty",
    "false",
  ];
  // Route types (PageProps<"/x">, LayoutProps) live in .next/ and go stale when routes change.
  const typegen = () => run([resolve(root, "node_modules/next/dist/bin/next"), "typegen"]);
  if (/^src[\\/]app[\\/]/.test(rel)) typegen();
  let tsc = run(tscArgs);
  if (tsc && tsc.split("\n").every((l) => !/^\S.*\(\d+,\d+\)/.test(l) || l.startsWith(".next"))) {
    typegen();
    tsc = run(tscArgs);
  }
  if (tsc) problems.push(`TypeScript:\n${tsc}`);
}

if (problems.length) {
  process.stderr.write(problems.join("\n\n") + "\n");
  process.exit(2);
}
