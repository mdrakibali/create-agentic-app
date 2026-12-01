import { createHash } from 'node:crypto';
import { CUSTOM_SLUG_RE } from '../constants.mjs';

function stripControlChars(raw) {
  let out = '';
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    if (code >= 0x20 && code !== 0x7f) {
      out += ch;
    }
  }
  return out;
}

function sanitizeTextFragment(raw, maxLen) {
  const withoutControls = stripControlChars(raw);
  const cleaned = withoutControls
    .replace(/`+/g, '')
    .replace(/-{3,}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return maxLen > 0 ? cleaned.slice(0, maxLen).trim() : cleaned;
}

/**
 * Parse a non-empty comma-separated list, rejecting empty items and preserving order.
 */
export function parseCommaList(raw, label = 'list') {
  if (typeof raw !== 'string') {
    throw new Error(
      `Invalid ${label}: expected a non-empty comma-separated string.`,
    );
  }
  if (raw.trim() === '') {
    throw new Error(`Invalid ${label}: value cannot be empty.`);
  }
  const seen = new Set();
  const items = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (trimmed === '') {
      throw new Error(`Invalid ${label}: empty entry in "${raw}".`);
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      items.push(trimmed);
    }
  }
  return items;
}

/**
 * Convert arbitrary text into a lowercase ASCII hyphenated slug.
 */
export function slugify(raw) {
  if (typeof raw !== 'string') {
    throw new TypeError('slugify expects a string.');
  }
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Sanitize a user-provided label for safe inclusion in generated docs and configs.
 */
export function sanitizeCustomLabel(raw) {
  if (typeof raw !== 'string') {
    throw new Error('Custom label must be a string.');
  }
  const cleaned = sanitizeTextFragment(raw, 64);
  if (cleaned.length === 0) {
    throw new Error('Custom label cannot be empty.');
  }
  return cleaned;
}

/**
 * Normalize a custom technology specification from "Name[:category]" or object input.
 */
export function normalizeCustomTechItem(input) {
  let rawName;
  let rawCategory;
  let rawNotes;

  if (typeof input === 'string') {
    const colonIdx = input.indexOf(':');
    if (colonIdx !== -1) {
      rawName = input.slice(0, colonIdx);
      rawCategory = input.slice(colonIdx + 1);
      if (rawCategory.trim() === '') {
        throw new Error('Custom technology category cannot be empty after ":".');
      }
    } else {
      rawName = input;
    }
  } else if (input && typeof input === 'object' && !Array.isArray(input)) {
    rawName = input.name;
    rawCategory = input.category;
    rawNotes = input.notes;
  } else {
    throw new Error('Custom technology entry must be a string or plain object.');
  }

  const name = sanitizeCustomLabel(rawName);
  const slug = slugify(name);
  if (!CUSTOM_SLUG_RE.test(slug)) {
    throw new Error(`Invalid custom technology slug "${slug}" from "${name}".`);
  }

  let category = 'optional-modules';
  if (rawCategory !== undefined && rawCategory !== null) {
    if (typeof rawCategory !== 'string') {
      throw new Error('Custom technology category must be a string.');
    }
    const cleanCat = slugify(sanitizeTextFragment(rawCategory, 64));
    if (!CUSTOM_SLUG_RE.test(cleanCat)) {
      throw new Error(`Invalid custom technology category "${rawCategory}".`);
    }
    category = cleanCat;
  }

  let notes = '';
  if (rawNotes !== undefined && rawNotes !== null) {
    if (typeof rawNotes !== 'string') {
      throw new Error('Custom technology notes must be a string.');
    }
    notes = sanitizeTextFragment(rawNotes, 240);
  }

  return {
    name,
    slug,
    category,
    origin: 'user-specified',
    notes,
  };
}

/**
 * Return lowercase hex SHA-256 digest of UTF-8 text or Buffer content.
 */
export function sha256(content) {
  if (typeof content !== 'string' && !Buffer.isBuffer(content)) {
    throw new TypeError('sha256 expects a string or Buffer.');
  }
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Count physical lines matching wc -l / ESLint max-lines semantics.
 */
export function countLines(content) {
  if (typeof content !== 'string') {
    throw new TypeError('countLines expects a string.');
  }
  if (content === '') {
    return 0;
  }
  const trimmed = content.endsWith('\n') ? content.slice(0, -1) : content;
  return trimmed.split(/\r?\n/).length;
}

/**
 * Convert CRLF line endings to LF.
 */
export function normalizeNewlines(content) {
  if (typeof content !== 'string') {
    throw new TypeError('normalizeNewlines expects a string.');
  }
  return content.replace(/\r\n/g, '\n');
}

