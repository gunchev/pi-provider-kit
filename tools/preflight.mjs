#!/usr/bin/env node
/**
 * Cross-repo release preflight shared by pi-provider-kit, pi-provider-opper and
 * pi-provider-local. Run it from any of the three checkouts (`make preflight`).
 *
 * Checks:
 * - the installed pi version against every `<!-- tested-pi -->...<!-- /tested-pi -->`
 *   span in README.md, AGENTS.md and docs/PRD.md;
 * - the published pi-provider-kit version against both consumers' dependency ranges;
 * - local re-implementations of pi-provider-kit exports in the consumers (warning);
 * - pi-ai's KnownProvider list against the local reserved provider ids;
 * - relative markdown links in README.md, AGENTS.md and docs/PRD.md.
 *
 * Usage:
 *   node tools/preflight.mjs            check everything
 *   node tools/preflight.mjs --sync-pi  rewrite the tested-pi spans in place
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

const REPOS = ["pi-provider-kit", "pi-provider-opper", "pi-provider-local"];
const DOC_FILES = ["README.md", "AGENTS.md", join("docs", "PRD.md")];
const PI_MARKER = /<!--\s*tested-pi\s*-->([^<]*)<!--\s*\/tested-pi\s*-->/gu;
const reposDir = process.env.REPOS_DIR ?? resolve(process.cwd(), "..");
const syncPi = process.argv.includes("--sync-pi");
const problems = [];
const warnings = [];

const read = (path) => (existsSync(path) ? readFileSync(path, "utf8") : undefined);
const manifest = (repo) => {
  const text = read(join(reposDir, repo, "package.json"));
  return text ? JSON.parse(text) : undefined;
};

function compareVersions(left, right) {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    if ((a[index] ?? 0) !== (b[index] ?? 0)) return (a[index] ?? 0) - (b[index] ?? 0);
  }
  return 0;
}

/** Just enough caret-range semantics for `^x.y.z` (the house style). */
function satisfies(version, range) {
  // npm hides prereleases unless the range names one; house ranges never do.
  if (version.includes("-")) return false;
  if (range === version) return true;
  const match = /^\^(\d+)\.(\d+)\.(\d+)$/u.exec(range);
  if (!match) return false;
  const [major, minor, patch] = version.split(".").map(Number);
  const want = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (compareVersions(version, want.join(".")) < 0) return false;
  if (want[0] > 0) return major === want[0];
  if (want[1] > 0) return major === 0 && minor === want[1];
  // npm treats ^0.0.z as exactly 0.0.z.
  return major === 0 && minor === 0 && patch === want[2];
}

// --- 1. pi version: installed vs the marked spans -----------------------------
const installedPi = (process.env.PI_VERSION ?? read(join(homedir(), ".pi", "agent", "install", "current-version")))?.trim();
if (!installedPi) {
  problems.push("cannot read the installed pi version (~/.pi/agent/install/current-version)");
} else {
  for (const repo of REPOS) {
    for (const file of DOC_FILES) {
      const path = join(reposDir, repo, file);
      const text = read(path);
      if (!text) continue;
      if (syncPi) {
        const updated = text.replace(PI_MARKER, () => `<!-- tested-pi -->${installedPi}<!-- /tested-pi -->`);
        if (updated !== text) writeFileSync(path, updated);
        continue;
      }
      for (const match of text.matchAll(PI_MARKER)) {
        const documented = match[1].trim();
        if (documented !== installedPi) {
          problems.push(`${repo}/${file}: tested pi is "${documented}", installed is ${installedPi} (make sync-pi)`);
        }
      }
    }
  }
}

// --- 2. kit version vs both consumers' ranges ---------------------------------
const kit = manifest("pi-provider-kit");
if (!kit) {
  problems.push(`pi-provider-kit: checkout absent at ${join(reposDir, "pi-provider-kit")}`);
} else {
  for (const repo of ["pi-provider-opper", "pi-provider-local"]) {
    const consumer = manifest(repo);
    if (!consumer) {
      problems.push(`${repo}: checkout absent at ${join(reposDir, repo)}`);
      continue;
    }
    const range = consumer.dependencies?.["pi-provider-kit"];
    if (!range) problems.push(`${repo}: no pi-provider-kit dependency`);
    else if (!satisfies(kit.version, range)) problems.push(`${repo}: depends on ${range} but the kit is ${kit.version}`);
  }
}

// --- 3. kit exports re-implemented in a consumer ------------------------------
function kitExports() {
  const names = new Set();
  const index = read(join(reposDir, "pi-provider-kit", "src", "index.ts")) ?? "";
  for (const match of index.matchAll(/export \* from "\.\/(.+)\.ts"/gu)) {
    const text = read(join(reposDir, "pi-provider-kit", "src", `${match[1]}.ts`)) ?? "";
    for (const exported of text.matchAll(/^export (?:async )?(?:function|const|class) (\w+)/gmu)) {
      names.add(exported[1]);
    }
  }
  return names;
}
const exports = kitExports();
for (const repo of ["pi-provider-opper", "pi-provider-local"]) {
  const sourceDir = join(reposDir, repo, "src");
  if (!existsSync(sourceDir)) continue;
  for (const file of readdirSync(sourceDir).filter((entry) => entry.endsWith(".ts"))) {
    const text = read(join(sourceDir, file)) ?? "";
    for (const name of exports) {
      const local = new RegExp(`^(?:export )?(?:async )?(?:function|const|class) ${name}\\b`, "mu");
      if (local.test(text)) {
        warnings.push(`${repo}/src/${file}: local ${name} shadows a kit export (delegating wrapper? otherwise adopt the kit's)`);
      }
    }
  }
}

// --- 4. pi-ai KnownProvider vs the local reserved ids -------------------------
const localConfig = read(join(reposDir, "pi-provider-local", "src", "config.ts"));
const knownTypes = read(
  join(reposDir, "pi-provider-local", "node_modules", "@earendil-works", "pi-ai", "dist", "types.d.ts"),
);
if (localConfig && !knownTypes) {
  warnings.push("pi-provider-local: cannot check reserved ids (no linked pi-ai types; run make link)");
} else if (localConfig && knownTypes) {
  const array = /BUILTIN_PROVIDER_IDS[^=]*=\s*\[([\s\S]*?)\]/u.exec(localConfig);
  const reserved = new Set([...(array?.[1] ?? "").matchAll(/"([^"]+)"/gu)].map((match) => match[1]));
  const union = /export type KnownProvider = ([^;]+);/u.exec(knownTypes);
  const known = new Set([...(union?.[1] ?? "").matchAll(/"([^"]+)"/gu)].map((match) => match[1]));
  const missing = [...known].filter((id) => !reserved.has(id));
  const extra = [...reserved].filter((id) => !known.has(id));
  if (missing.length > 0) problems.push(`pi-provider-local: reserved ids miss pi-ai's ${missing.join(", ")}`);
  if (extra.length > 0) warnings.push(`pi-provider-local: reserved ids not in pi-ai: ${extra.join(", ")}`);
}

// --- 5. relative documentation links ------------------------------------------
for (const repo of REPOS) {
  for (const file of DOC_FILES) {
    const path = join(reposDir, repo, file);
    const text = read(path);
    if (!text) continue;
    // Links inside fenced examples are illustrations, not navigation.
    const prose = text.replace(/```[\s\S]*?```/gu, "");
    for (const match of prose.matchAll(/\[[^\]]*\]\(([^)]+)\)/gu)) {
      const target = match[1].split("#")[0].trim();
      if (!target || /^[a-z][a-z0-9+.-]*:/iu.test(target)) continue;
      if (!existsSync(resolve(dirname(path), target))) {
        problems.push(`${repo}/${file}: broken link ${match[1]}`);
      }
    }
  }
}

// --- report ------------------------------------------------------------------
function currentPackageName() {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")).name;
  } catch {
    console.error("preflight: run from a package root (no readable package.json here)");
    process.exit(2);
  }
}

console.log(`preflight: ${currentPackageName()} (repos: ${reposDir})`);
if (installedPi) console.log(`  installed pi: ${installedPi}`);
for (const warning of warnings) console.log(`  warning: ${warning}`);
if (problems.length === 0 && warnings.length === 0 && !syncPi) console.log("  all checks passed");
if (problems.length > 0) {
  console.error("problems:");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
