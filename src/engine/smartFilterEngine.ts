import {
  DuplicateStrategy,
  FileEntry,
  FilterEvaluationResult,
  FilterQuery,
  FilterRule,
} from '../types/smartfm';

export type HashProvider = (
  file: FileEntry,
  mode: 'PARTIAL' | 'FULL_SHA256' | 'FAST_MD5'
) => Promise<string>;

export async function evaluateFilterEngine(
  files: FileEntry[],
  query: FilterQuery,
  duplicateStrategy: DuplicateStrategy,
  hashProvider: HashProvider = defaultWebHashProvider,
  nowMs: number = Date.now()
): Promise<FilterEvaluationResult> {
  const start = performance.now();

  if (query.rules.length === 0) {
    return {
      matchedFiles: files,
      duplicateGroups: {},
      metadataCandidateCount: files.length,
      hashedFilesCount: 0,
      elapsedMs: Math.round((performance.now() - start) * 100) / 100,
    };
  }

  const metadataRules = query.rules.filter((r) => r.field !== 'DUPLICATE');
  const duplicateRules = query.rules.filter((r) => r.field === 'DUPLICATE');

  let hashedFilesCount = 0;
  let duplicateGroups: Record<string, FileEntry[]> = {};
  let metadataCandidateCount = files.length;
  let matchedFiles: FileEntry[] = [];

  if (query.combinator === 'AND') {
    const afterMetadata =
      metadataRules.length === 0
        ? files
        : files.filter((f) => metadataRules.every((rule) => evaluateMetadataRule(f, rule, nowMs)));

    metadataCandidateCount = afterMetadata.length;

    if (duplicateRules.length === 0) {
      matchedFiles = afterMetadata;
    } else {
      const dupEval = await detectDuplicates(afterMetadata, duplicateStrategy, hashProvider);
      hashedFilesCount = dupEval.hashedCount;
      duplicateGroups = dupEval.groups;

      matchedFiles = afterMetadata.filter((file) =>
        duplicateRules.every((rule) => {
          const isDup = dupEval.duplicateIds.has(file.id);
          return rule.negate || rule.operator === 'NOT_IN' ? !isDup : isDup;
        })
      );
    }
  } else {
    const metadataMatchedIds = new Set<string>();
    if (metadataRules.length > 0) {
      for (const file of files) {
        if (metadataRules.some((rule) => evaluateMetadataRule(file, rule, nowMs))) {
          metadataMatchedIds.add(file.id);
        }
      }
    }

    const dupMatchedIds = new Set<string>();
    if (duplicateRules.length > 0) {
      const dupEval = await detectDuplicates(files, duplicateStrategy, hashProvider);
      hashedFilesCount = dupEval.hashedCount;
      duplicateGroups = dupEval.groups;

      for (const file of files) {
        const isDup = dupEval.duplicateIds.has(file.id);
        const matchesDup = duplicateRules.some((rule) =>
          rule.negate || rule.operator === 'NOT_IN' ? !isDup : isDup
        );
        if (matchesDup) dupMatchedIds.add(file.id);
      }
    }

    matchedFiles = files.filter((f) => metadataMatchedIds.has(f.id) || dupMatchedIds.has(f.id));
    metadataCandidateCount = matchedFiles.length;
  }

  return {
    matchedFiles,
    duplicateGroups,
    metadataCandidateCount,
    hashedFilesCount,
    elapsedMs: Math.round((performance.now() - start) * 100) / 100,
  };
}

async function detectDuplicates(
  candidates: FileEntry[],
  strategy: DuplicateStrategy,
  hashProvider: HashProvider
): Promise<{
  duplicateIds: Set<string>;
  groups: Record<string, FileEntry[]>;
  hashedCount: number;
}> {
  const bySize = new Map<number, FileEntry[]>();
  for (const file of candidates) {
    if (file.sizeBytes <= 0) continue;
    const arr = bySize.get(file.sizeBytes) ?? [];
    arr.push(file);
    bySize.set(file.sizeBytes, arr);
  }

  const sameSizeGroups = Array.from(bySize.entries()).filter(([, list]) => list.length > 1);
  const duplicateIds = new Set<string>();
  const groups: Record<string, FileEntry[]> = {};
  let hashedCount = 0;

  if (sameSizeGroups.length === 0) {
    return { duplicateIds, groups, hashedCount };
  }

  if (strategy === 'SIZE_ONLY') {
    for (const [size, group] of sameSizeGroups) {
      groups[`حجم متطابق · ${formatBytes(size)}`] = group;
      group.forEach((f) => duplicateIds.add(f.id));
    }
    return { duplicateIds, groups, hashedCount: 0 };
  }

  for (const [size, sizeGroup] of sameSizeGroups) {
    if (strategy === 'PARTIAL_THEN_FULL_SHA256') {
      const partialBuckets = new Map<string, FileEntry[]>();
      for (const file of sizeGroup) {
        const partial = await hashProvider(file, 'PARTIAL');
        hashedCount++;
        const bucket = partialBuckets.get(partial) ?? [];
        bucket.push(file);
        partialBuckets.set(partial, bucket);
      }

      for (const [, partialGroup] of partialBuckets) {
        if (partialGroup.length < 2) continue;
        const fullBuckets = new Map<string, FileEntry[]>();
        for (const file of partialGroup) {
          const full = await hashProvider(file, 'FULL_SHA256');
          hashedCount++;
          const bucket = fullBuckets.get(full) ?? [];
          bucket.push(file);
          fullBuckets.set(full, bucket);
        }
        for (const [hash, group] of fullBuckets) {
          if (group.length > 1) {
            groups[`SHA-256: ${hash.slice(0, 10)}… (${formatBytes(size)})`] = group;
            group.forEach((f) => duplicateIds.add(f.id));
          }
        }
      }
    } else {
      const mode = strategy === 'FAST_MD5' ? 'FAST_MD5' : 'FULL_SHA256';
      const buckets = new Map<string, FileEntry[]>();
      for (const file of sizeGroup) {
        const digest = await hashProvider(file, mode);
        hashedCount++;
        const bucket = buckets.get(digest) ?? [];
        bucket.push(file);
        buckets.set(digest, bucket);
      }
      const label = strategy === 'FAST_MD5' ? 'MD5' : 'SHA-256';
      for (const [hash, group] of buckets) {
        if (group.length > 1) {
          groups[`${label}: ${hash.slice(0, 10)}… (${formatBytes(size)})`] = group;
          group.forEach((f) => duplicateIds.add(f.id));
        }
      }
    }
  }

  return { duplicateIds, groups, hashedCount };
}

function evaluateMetadataRule(file: FileEntry, rule: FilterRule, nowMs: number): boolean {
  let raw = true;
  switch (rule.field) {
    case 'SIZE': {
      const threshold = parseSizeBytes(rule.value);
      if (threshold === null) return true;
      if (rule.operator === 'GREATER_THAN') raw = file.sizeBytes > threshold;
      else if (rule.operator === 'LESS_THAN') raw = file.sizeBytes < threshold;
      else raw = file.sizeBytes === threshold;
      break;
    }
    case 'MODIFIED_DATE':
    case 'CREATED_DATE':
    case 'ACCESSED_DATE': {
      const ts =
        rule.field === 'MODIFIED_DATE'
          ? file.modifiedAtMs
          : rule.field === 'CREATED_DATE'
            ? file.createdAtMs
            : file.accessedAtMs;
      raw = evaluateDate(ts, rule, nowMs);
      break;
    }
    case 'EXTENSION': {
      const tokens = splitTokens(rule.value).map((t) => t.replace(/^\./, '').toLowerCase());
      if (tokens.length === 0) return true;
      const ext = file.extension.replace(/^\./, '').toLowerCase();
      raw = rule.operator === 'NOT_IN' ? !tokens.includes(ext) : tokens.includes(ext);
      break;
    }
    case 'CATEGORY': {
      const tokens = splitTokens(rule.value).map((t) => t.toUpperCase());
      if (tokens.length === 0) return true;
      const matches = tokens.includes(file.category);
      raw = rule.operator === 'NOT_IN' ? !matches : matches;
      break;
    }
    case 'NAME':
      raw = evaluateText(file.name, rule);
      break;
    case 'PATH':
      raw = evaluateText(file.relativePath, rule);
      break;
    case 'DUPLICATE':
      raw = true;
      break;
  }

  return rule.negate ? !raw : raw;
}

function evaluateDate(ts: number, rule: FilterRule, nowMs: number): boolean {
  if (rule.operator === 'OLDER_THAN_DAYS') {
    const days = Number(rule.value.trim());
    if (!Number.isFinite(days)) return true;
    return ts < nowMs - days * 86_400_000;
  }
  if (rule.operator === 'BEFORE') {
    const end = parseDateEndMs(rule.value);
    return end === null ? true : ts <= end;
  }
  if (rule.operator === 'AFTER') {
    const start = parseDateStartMs(rule.value);
    return start === null ? true : ts >= start;
  }
  if (rule.operator === 'BETWEEN') {
    const start = parseDateStartMs(rule.value);
    const end = parseDateEndMs(rule.secondaryValue ?? '');
    if (start === null || end === null) return true;
    return ts >= start && ts <= end;
  }
  return true;
}

function evaluateText(text: string, rule: FilterRule): boolean {
  const lower = text.toLowerCase();
  if (rule.operator === 'CONTAINS') {
    const terms = splitTokens(rule.value);
    if (terms.length === 0) return true;
    return terms.some((t) => lower.includes(t.toLowerCase()));
  }
  if (rule.operator === 'STARTS_WITH') {
    return lower.startsWith(rule.value.trim().toLowerCase());
  }
  if (rule.operator === 'REGEX') {
    try {
      return new RegExp(rule.value, 'i').test(text);
    } catch {
      return false;
    }
  }
  if (rule.operator === 'NOT_IN') {
    const terms = splitTokens(rule.value);
    return terms.every((t) => !lower.includes(t.toLowerCase()));
  }
  return lower.includes(rule.value.trim().toLowerCase());
}

function splitTokens(raw: string): string[] {
  return raw
    .split(/[,|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function parseSizeBytes(raw: string): number | null {
  const clean = raw.trim().toUpperCase();
  const match = /^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)?$/.exec(clean);
  if (!match) return null;
  const num = Number(match[1]);
  if (!Number.isFinite(num)) return null;
  const unit = match[2] ?? 'B';
  const mult =
    unit === 'GB' ? 1024 ** 3 : unit === 'MB' ? 1024 ** 2 : unit === 'KB' ? 1024 : 1;
  return Math.round(num * mult);
}

function parseDateStartMs(raw: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return null;
  const ms = new Date(`${raw.trim()}T00:00:00`).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function parseDateEndMs(raw: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return null;
  const ms = new Date(`${raw.trim()}T23:59:59.999`).getTime();
  return Number.isNaN(ms) ? null : ms;
}

export async function defaultWebHashProvider(
  file: FileEntry,
  mode: 'PARTIAL' | 'FULL_SHA256' | 'FAST_MD5'
): Promise<string> {
  if (file.nativeFile) {
    const chunkSize = 64 * 1024;
    let buffer: ArrayBuffer;
    if (mode === 'PARTIAL' && file.nativeFile.size > chunkSize * 2) {
      const head = await file.nativeFile.slice(0, chunkSize).arrayBuffer();
      const tail = await file.nativeFile.slice(file.nativeFile.size - chunkSize).arrayBuffer();
      const merged = new Uint8Array(head.byteLength + tail.byteLength + 16);
      merged.set(new Uint8Array(head), 0);
      merged.set(new Uint8Array(tail), head.byteLength);
      buffer = merged.buffer;
    } else {
      buffer = await file.nativeFile.arrayBuffer();
    }
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Deterministic virtual hash for simulated Android storage files
  const seed = file.contentSeed ?? `${file.id}:${file.sizeBytes}`;
  const input =
    mode === 'PARTIAL'
      ? `partial:${file.sizeBytes}:${seed.split(':')[0]}`
      : `${mode}:${file.sizeBytes}:${seed}`;
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function resolveUniqueName(desiredName: string, existingNames: Set<string>): string {
  if (!existingNames.has(desiredName)) return desiredName;
  const dot = desiredName.lastIndexOf('.');
  const base = dot > 0 ? desiredName.slice(0, dot) : desiredName;
  const ext = dot > 0 ? desiredName.slice(dot) : '';
  let n = 1;
  while (existingNames.has(`${base} (${n})${ext}`)) n++;
  return `${base} (${n})${ext}`;
}
