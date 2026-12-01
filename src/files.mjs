import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
export const manifestPath = ".agentic/manifest.json";
const hash = (s) => createHash("sha256").update(s).digest("hex");
export function safePath(root, rel) {
  if (
    path.isAbsolute(rel) ||
    rel.split(/[\\/]/).some((p) => p === ".." || p === "")
  )
    throw Error(`Unsafe path: ${rel}`);
  const target = path.resolve(root, rel);
  if (!target.startsWith(root + path.sep)) throw Error("Path escape");
  let current = root;
  for (const part of rel.split("/")) {
    current = path.join(current, part);
    try {
      if (fs.lstatSync(current).isSymbolicLink())
        throw Error(`Refusing symbolic link: ${current}`);
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
  }
  return target;
}
export function readManifest(root) {
  const file = safePath(root, manifestPath);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}
export function applyFiles(
  root,
  files,
  { previous = null, meta, dry = false, update = false } = {},
) {
  const next = { ...(previous?.managed || {}) },
    changes = [],
    conflicts = [];
  // Preflight every path before writing anything; manifest is checked too.
  safePath(root, manifestPath);
  for (const [rel, body] of Object.entries(files)) {
    const target = safePath(root, rel);
    const exists = fs.existsSync(target);
    const current = exists ? hash(fs.readFileSync(target)) : null;
    const wanted = hash(body);
    if (current === wanted) {
      if (!exists || previous?.managed?.[rel] === current) next[rel] = wanted;
      continue;
    }
    if (exists && (!update || previous?.managed?.[rel] !== current)) {
      conflicts.push(rel);
      continue;
    }
    changes.push({ rel, body, action: exists ? "update" : "create" });
    next[rel] = wanted;
  }
  if (!dry) {
    fs.mkdirSync(root, { recursive: true });
    for (const { rel, body } of changes) {
      const file = safePath(root, rel);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, body, { flag: "w" });
    }
    const file = safePath(root, manifestPath);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      JSON.stringify({ ...meta, version: "0.2.0", managed: next }, null, 2) +
        "\n",
    );
  }
  return {
    changes: changes.map(({ rel, action }) => ({ rel, action })),
    conflicts,
  };
}
