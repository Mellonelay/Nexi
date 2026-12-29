type LearnMedia = {
  url: string;
  kind: 'image' | 'video';
  altText: string;
  width: number;
  height: number;
  duration?: number;
  poster?: string;
  captions?: string;
};

const assetPattern = /^\/assets\/learn\/[a-z0-9][a-z0-9-]{0,120}\.(?:jpg|jpeg|png|webp|mp4|vtt)$/;
const canonicalOrigin = 'https://www.nexitrading.app';
const imagePattern = /\.(?:jpg|jpeg|png|webp)$/;

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}
function learnAssetPath(value: unknown): string | undefined {
  if (typeof value !== 'string' || value !== value.trim()) return undefined;
  const path = value.startsWith(canonicalOrigin + '/') ? value.slice(canonicalOrigin.length) : value;
  return assetPattern.test(path) ? path : undefined;
}
function metadata(value: unknown) {
  if (typeof value !== 'string') return record(value);
  if (value.length > 8_192) return null;
  try { return record(JSON.parse(value)); } catch { return null; }
}
function positiveInteger(value: unknown, maximum: number): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= maximum ? value : undefined;
}
function mediaDescription(value: unknown, kind: LearnMedia['kind']): string {
  if (typeof value === 'string' && value.trim()) return value.trim();
  return kind === 'video' ? 'Lesson video' : 'Lesson illustration';
}
function optionalAsset(value: unknown, extension: RegExp) {
  const path = learnAssetPath(value);
  return path && extension.test(path) ? path : undefined;
}
function videoMetadata(meta: Record<string, unknown> | null) {
  return {
    duration: positiveInteger(meta?.duration, 3600),
    poster: optionalAsset(meta?.poster, imagePattern),
    captions: optionalAsset(meta?.captions, /\.vtt$/),
  };
}
function parseMedia(raw: unknown): LearnMedia | null {
  const item = record(raw);
  if (!item) return null;
  const url = learnAssetPath(item.url);
  if (!url || url.endsWith('.vtt')) return null;
  const kind = url.endsWith('.mp4') ? 'video' : 'image';
  const meta = metadata(item.metadata);
  return {
    url, kind,
    altText: mediaDescription(item.altText, kind),
    width: positiveInteger(meta?.width, 4096) ?? (kind === 'video' ? 720 : 810),
    height: positiveInteger(meta?.height, 4096) ?? (kind === 'video' ? 1280 : 510),
    ...(kind === 'video' ? videoMetadata(meta) : {}),
  };
}

// CMS media is data, not embed HTML. Automatically load only first-party release assets.
export function resolveLearnMedia(value: unknown): LearnMedia[] {
  if (!Array.isArray(value)) return [];
  const unique = new Map<string, LearnMedia>();
  for (const raw of value) {
    const parsed = parseMedia(raw);
    if (parsed && !unique.has(parsed.url)) unique.set(parsed.url, parsed);
  }
  return [...unique.values()];
}
export type { LearnMedia };
