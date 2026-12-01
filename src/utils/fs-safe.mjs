import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { PROJECT_NAME_RE, TMP_DIR, WINDOWS_RESERVED_RE } from '../constants.mjs';

const { O_RDONLY, O_WRONLY, O_CREAT, O_EXCL } = fs.constants;
const O_NOFOLLOW = fs.constants.O_NOFOLLOW ?? 0;
const OS_ROOT_SYMLINKS = new Set([
  '/tmp', '/var', '/etc', '/home', '/bin', '/lib', '/lib64', '/sbin',
]);

function withCode(message, code) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function assertNonEmptyPath(value, label) {
  if (typeof value !== 'string' || value.length === 0 || value.includes('\0')) {
    throw new Error(`Invalid ${label}.`);
  }
}

function lstatOrNull(targetPath) {
  try {
    return fs.lstatSync(targetPath);
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

function assertSafeRelSegments(rel, allowBackslashOnPosix) {
  const abs =
    path.isAbsolute(rel) || path.posix.isAbsolute(rel) || path.win32.isAbsolute(rel);
  const badSlash = !allowBackslashOnPosix && process.platform !== 'win32' && rel.includes('\\');
  if (rel.includes(':') || abs || badSlash) {
    throw new Error(`Unsafe path: ${rel}`);
  }
  const parts = rel.split(/[\\/]/);
  for (const part of parts) {
    if (
      !part || part === '.' || part === '..' ||
      /[ .]$/.test(part) || WINDOWS_RESERVED_RE.test(part.split('.')[0])
    ) {
      throw new Error(`Unsafe path: ${rel}`);
    }
  }
  return parts;
}

function assertNotSymlinkParent(targetPath) {
  const st = lstatOrNull(targetPath);
  if (!st) return;
  if (process.platform !== 'win32' && OS_ROOT_SYMLINKS.has(targetPath)) return;
  if (st.isSymbolicLink() || !st.isDirectory()) {
    throw new Error(`Refusing symbolic link or non-directory parent: ${targetPath}`);
  }
}

function assertRealParentChain(root, dir) {
  if (typeof dir === 'string' && dir.length > 0 && !path.isAbsolute(dir)) {
    let relCur = path.resolve('.');
    for (const seg of dir.split(/[\\/]/)) {
      if (!seg || seg === '.') continue;
      relCur = path.resolve(relCur, seg);
      if (relCur === root) break;
      assertNotSymlinkParent(relCur);
    }
  }
  const fsRoot = path.parse(root).root;
  let cur = path.dirname(root);
  while (cur && cur !== fsRoot) {
    assertNotSymlinkParent(cur);
    const next = path.dirname(cur);
    if (next === cur) break;
    cur = next;
  }
}

/** Validate a project directory basename against slug and Windows device rules. */
export function validateProjectName(name) {
  if (typeof name !== 'string' || !PROJECT_NAME_RE.test(name)) {
    throw new Error(
      'Use a lowercase project name starting with a letter, letters/numbers/hyphens only.',
    );
  }
  if (WINDOWS_RESERVED_RE.test(name)) {
    throw new Error(`Project name "${name}" is a reserved Windows device name.`);
  }
  return name;
}

/** Validate target workspace root for create, init, update, doctor, check, or info. */
export function validateTargetRoot(dir, command) {
  if (dir !== undefined && (typeof dir !== 'string' || dir.includes('\0'))) {
    throw new Error('Invalid target directory path.');
  }
  if (command === 'create' && (!dir || dir.trim() === '')) {
    throw new Error('Supply a project name. See --help.');
  }
  if (dir && dir.trim() === '') {
    throw new Error('Target directory cannot be empty whitespace.');
  }
  const root = path.resolve(dir || '.');
  if (command === 'create') validateProjectName(path.basename(root));

  const st = lstatOrNull(root);
  if (st !== null) {
    if (st.isSymbolicLink() || !st.isDirectory()) {
      throw new Error('Target must be a real directory.');
    }
    if (command === 'create' && fs.readdirSync(root).length > 0) {
      throw new Error('Target is not empty. Use agentic init for existing projects.');
    }
  } else if (command !== 'create') {
    throw new Error('Existing directory required.');
  }
  if (command === 'create') assertRealParentChain(root, dir);
  return { root, existed: st !== null };
}

/** Resolve a safe regular-file path inside root while blocking traversal and symlinks. */
export function safePath(root, rel, { allowBackslashOnPosix = false } = {}) {
  assertNonEmptyPath(root, 'root path');
  assertNonEmptyPath(rel, 'relative path');
  const resolvedRoot = path.resolve(root);
  const parts = assertSafeRelSegments(rel, allowBackslashOnPosix);
  const target = path.resolve(resolvedRoot, ...parts);
  const relFromRoot = path.relative(resolvedRoot, target);
  if (
    !relFromRoot || relFromRoot === '..' ||
    relFromRoot.startsWith(`..${path.sep}`) || path.isAbsolute(relFromRoot)
  ) {
    throw new Error('Path escape');
  }
  let current = resolvedRoot;
  for (let i = 0; i < parts.length; i += 1) {
    current = path.join(current, parts[i]);
    const st = lstatOrNull(current);
    if (!st) continue;
    if (st.isSymbolicLink()) throw withCode(`Refusing symbolic link: ${current}`, 'ELOOP');
    const isLast = i === parts.length - 1;
    if (!isLast && !st.isDirectory()) {
      throw withCode(`Expected directory at ${current}`, 'ENOTDIR');
    }
    if (isLast && st.isDirectory()) {
      throw withCode(`Target path is a directory: ${current}`, 'EISDIR');
    }
    if (isLast && !st.isFile()) throw new Error(`Refusing non-regular file: ${current}`);
  }
  return target;
}

function ensureRealDir(dirPath, recursive = false) {
  let st = lstatOrNull(dirPath);
  if (!st) {
    try {
      fs.mkdirSync(dirPath, { recursive });
    } catch (err) {
      if (err?.code !== 'EEXIST') throw err;
    }
    st = fs.lstatSync(dirPath);
  }
  if (st.isSymbolicLink() || !st.isDirectory()) {
    throw new Error(`Target must be a real directory: ${dirPath}`);
  }
}

/** Create a relative directory hierarchy step by step while rejecting symlinks. */
export function ensureDirNoSymlink(resolvedRoot, relDir) {
  assertNonEmptyPath(resolvedRoot, 'root path');
  const root = path.resolve(resolvedRoot);
  ensureRealDir(root, true);
  if (relDir === '' || relDir === '.') return root;
  assertNonEmptyPath(relDir, 'directory path');

  let current = root;
  for (const part of assertSafeRelSegments(relDir, false)) {
    current = path.join(current, part);
    ensureRealDir(current, false);
  }
  return current;
}

/** Inspect a path without following symlinks. */
export function statRegularFileNoFollow(filePath) {
  assertNonEmptyPath(filePath, 'file path');
  const st = lstatOrNull(filePath);
  if (!st) return 'missing';
  if (st.isSymbolicLink()) return 'symlink';
  if (st.isFile()) return 'file';
  if (st.isDirectory()) return 'dir';
  return 'other';
}

function assertPrecheck(filePath, { allowMissing, createOnly }) {
  const kind = statRegularFileNoFollow(filePath);
  if (kind === 'missing') return allowMissing;
  if (kind === 'symlink') throw withCode(`Refusing symbolic link: ${filePath}`, 'ELOOP');
  if (kind === 'dir') throw withCode(`Target path is a directory: ${filePath}`, 'EISDIR');
  if (kind !== 'file') throw new Error(`Refusing non-regular file: ${filePath}`);
  if (createOnly) throw withCode(`File already exists: ${filePath}`, 'EEXIST');
  return true;
}

function openNoFollow(filePath, flags, mode) {
  try {
    return fs.openSync(filePath, flags, mode);
  } catch (err) {
    if (err?.code === 'ELOOP') throw withCode(`Refusing symbolic link: ${filePath}`, 'ELOOP');
    throw err;
  }
}

function assertFdIsRegularFile(fd, filePath) {
  const st = fs.fstatSync(fd);
  if (st.isDirectory()) throw withCode(`Target path is a directory: ${filePath}`, 'EISDIR');
  if (!st.isFile()) throw new Error(`Refusing non-regular file: ${filePath}`);
  return st;
}

/** Read a regular file without following symlinks and enforce optional byte limits. */
export function readFileNoFollow(filePath, { maxBytes, encoding = 'utf8' } = {}) {
  if (!assertPrecheck(filePath, { allowMissing: false, createOnly: false })) {
    return { exists: false, content: null };
  }
  let fd;
  try {
    fd = openNoFollow(filePath, O_RDONLY | O_NOFOLLOW);
    const st = assertFdIsRegularFile(fd, filePath);
    if (maxBytes !== undefined && st.size > maxBytes) {
      throw new Error(`File exceeds ${maxBytes} byte limit: ${filePath}`);
    }
    const raw = fs.readFileSync(fd);
    if (maxBytes !== undefined && raw.length > maxBytes) {
      throw new Error(`File exceeds ${maxBytes} byte limit: ${filePath}`);
    }
    return { exists: true, content: encoding ? raw.toString(encoding) : raw };
  } catch (err) {
    if (err?.code === 'ENOENT') return { exists: false, content: null };
    throw err;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function writeAllFd(fd, body) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8');
  let offset = 0;
  while (offset < buf.length) {
    offset += fs.writeSync(fd, buf, offset, buf.length - offset);
  }
}

/** Write a regular file safely without following symlinks or truncating special files. */
export function writeFileNoFollow(filePath, body, { createOnly = false } = {}) {
  assertPrecheck(filePath, { allowMissing: true, createOnly });
  if (typeof body !== 'string' && !Buffer.isBuffer(body)) {
    throw new TypeError('File body must be a string or Buffer.');
  }
  let fd;
  try {
    try {
      fd = openNoFollow(filePath, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0o666);
      writeAllFd(fd, body);
      return;
    } catch (err) {
      if (err?.code !== 'EEXIST' || createOnly) throw err;
    }
    fd = openNoFollow(filePath, O_WRONLY | O_NOFOLLOW);
    assertFdIsRegularFile(fd, filePath);
    fs.ftruncateSync(fd, 0);
    writeAllFd(fd, body);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/** Write content via an exclusive temp file under .agentic/tmp and rename atomically. */
export function writeAtomicTempRename(root, relPath, body) {
  const resolvedRoot = path.resolve(root);
  const target = safePath(resolvedRoot, relPath);
  ensureDirNoSymlink(resolvedRoot, path.dirname(relPath));
  const tmpDir = ensureDirNoSymlink(resolvedRoot, TMP_DIR);
  const tmpPath = path.join(
    tmpDir,
    `tmp-${process.pid}-${Date.now()}-${randomBytes(6).toString('hex')}`,
  );
  try {
    writeFileNoFollow(tmpPath, body, { createOnly: true });
    assertPrecheck(target, { allowMissing: true, createOnly: false });
    fs.renameSync(tmpPath, target);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {}
    throw err;
  }
}
