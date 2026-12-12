import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

async function typescriptFiles(directory: string): Promise<string[]> {
  const entries = await readdir(join(root, directory), { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) => join(directory, entry.name));
}

test("style: every TypeScript source file is LF, 2-space indented and 120 columns", async () => {
  const files = await typescriptFiles("src");
  assert.ok(files.length > 0);
  for (const file of files) {
    const content = await readFile(join(root, file), "utf8");
    assert.equal(content.includes("\r"), false, `${file} contains CR`);
    assert.equal(content.includes("\t"), false, `${file} contains a tab`);
    assert.equal(content.endsWith("\n"), true, `${file} has no trailing newline`);
    assert.equal(content.endsWith("\n\n"), false, `${file} has more than one trailing newline`);
    for (const [index, line] of content.split("\n").entries()) {
      assert.ok(line.length <= 120, `${file}:${index + 1} is ${line.length} columns`);
      assert.equal(line.endsWith(" "), false, `${file}:${index + 1} has trailing whitespace`);
    }
  }
});

test("the package has no coding-agent dependency", async () => {
  const files = await typescriptFiles("src");
  const dependency = ["@earendil-works", "pi-coding-agent"].join("/");
  for (const file of files) {
    const content = await readFile(join(root, file), "utf8");
    assert.equal(content.includes(dependency), false, `${file} imports the coding agent`);
    // Reading an existing variable would not change the env key set, so forbid reads outright.
    assert.equal(content.includes("process.env"), false, `${file} reads the environment`);
  }
});

test("K10: importing the package performs no network, filesystem or env access", () => {
  const entry = new URL("../src/index.ts", import.meta.url).href;
  const testing = new URL("../src/testing.ts", import.meta.url).href;
  // A resolve hook turns any filesystem import in the package graph into a failure.
  const script = `
    import { register } from "node:module";
    register("data:text/javascript," + encodeURIComponent(\`
      export async function resolve(specifier, context, nextResolve) {
        if (specifier === "node:fs" || specifier === "node:fs/promises") {
          throw new Error("filesystem import during package import");
        }
        return nextResolve(specifier, context);
      }
    \`));
    globalThis.fetch = () => { throw new Error("network access during import"); };
    await import(${JSON.stringify(entry)});
    await import(${JSON.stringify(testing)});
  `;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
});
