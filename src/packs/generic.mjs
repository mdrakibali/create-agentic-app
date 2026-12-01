import { CUSTOM_SLUG_RE } from '../constants.mjs';
import { sanitizeCustomLabel, slugify } from '../utils/text.mjs';

function sanitizeNotes(raw) {
  if (typeof raw !== 'string') {
    return '';
  }
  let clean = '';
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    if (code >= 0x20 && code !== 0x7f) {
      clean += ch;
    }
  }
  return clean
    .replace(/`+/g, '')
    .replace(/-{3,}/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240)
    .trim();
}

function normalizeGenericInput(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    throw new Error('createGenericPack expects a normalized custom technology object.');
  }
  const name = sanitizeCustomLabel(item.name);
  const rawSlug = typeof item.slug === 'string' && item.slug.trim() ? item.slug : name;
  const slug = slugify(rawSlug);
  if (!CUSTOM_SLUG_RE.test(slug)) {
    throw new Error(`Invalid generic pack slug "${slug}" from "${name}".`);
  }

  const rawCategory =
    typeof item.category === 'string' && item.category.trim()
      ? item.category
      : 'optional-modules';
  const cleanCategoryLabel = sanitizeCustomLabel(rawCategory);
  const category = slugify(cleanCategoryLabel);
  if (!CUSTOM_SLUG_RE.test(category)) {
    throw new Error(`Invalid generic pack category "${rawCategory}".`);
  }

  const rawOrigin =
    typeof item.origin === 'string' && item.origin.trim()
      ? item.origin
      : 'user-specified';
  const origin = sanitizeCustomLabel(rawOrigin);
  const notes = sanitizeNotes(item.notes);

  return { name, slug, category, origin, notes };
}

/**
 * Builds a sanitized, non-executable [generic] pack descriptor for custom or generic technologies.
 *
 * @param {{ name: string, slug?: string, category?: string, origin?: string, notes?: string }} item
 * @returns {{
 *   id: string,
 *   name: string,
 *   slug: string,
 *   category: string,
 *   origin: string,
 *   notes: string,
 *   supportTier: 'generic',
 *   ruleFragment: string,
 *   customChecklistSection: string,
 * }}
 */
export function createGenericPack(item) {
  const { name, slug, category, origin, notes } = normalizeGenericInput(item);
  const id = `generic:${category}:${slug}`;
  const noteSuffix = notes ? ` Context: ${notes}.` : '';

  const ruleFragment = [
    `[generic] ${name} (category: ${category}, origin: ${origin}):`,
    'No built-in template assumptions or auto-installed packages are provided.',
    'Inspect actual repository dependencies, config files, scripts, and official vendor documentation before writing code or suggesting SDK APIs.',
    noteSuffix.trim(),
  ]
    .filter(Boolean)
    .join(' ');

  const checklistLines = [
    `### ${name} [generic]`,
    '',
    `- **Pack ID:** \`${id}\``,
    `- **Category:** \`${category}\``,
    `- **Origin:** ${origin}`,
    ...(notes ? [`- **Notes:** ${notes}`] : []),
    '- **Support Tier:** `generic` (advisory checklist only — zero generated deps, scripts, or executable code)',
    '',
    '#### Verification Checklist',
    `- [ ] Inspect \`package.json\`, lockfiles, or native manifests for installed \`${name}\` packages and exact versions.`,
    `- [ ] Read official vendor documentation for \`${name}\` matching the repository's installed version and runtime.`,
    '- [ ] Document required environment variables (without secret values) in `.env.example` and runtime bindings.',
    '- [ ] Define boundary schemas, error handling, and idempotency/retry behavior before implementation.',
    '- [ ] Add focused unit and integration tests using test-only or isolated sandbox credentials.',
  ];

  return Object.freeze({
    id,
    name,
    slug,
    category,
    origin,
    notes,
    supportTier: 'generic',
    ruleFragment,
    customChecklistSection: checklistLines.join('\n'),
  });
}

/**
 * Deduplicates and constructs [generic] packs from user customTechnologies and generic catalog options.
 */
export function collectGenericPacks(config, compat) {
  const byKey = new Map();

  for (const item of config?.customTechnologies ?? []) {
    const pack = createGenericPack(item);
    byKey.set(`${pack.category}:${pack.slug}`, pack);
  }

  for (const g of compat?.genericItems ?? []) {
    if (!g || g.value === 'custom') {
      continue;
    }
    const pack = createGenericPack({
      name: g.label || g.value,
      slug: g.value,
      category: g.dimension,
      origin: 'dimension-catalog',
      notes: `Selected in ${g.dimension} dimension`,
    });
    const key = `${pack.category}:${pack.slug}`;
    if (!byKey.has(key)) {
      byKey.set(key, pack);
    }
  }

  return Object.freeze([...byKey.values()]);
}
