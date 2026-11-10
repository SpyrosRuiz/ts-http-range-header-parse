const TOKEN_RE = /^[\x21\x23-\x27\x2a\x2b\x2d\x2e\x30-\x39\x41-\x5a\x5e-\x7a\x7c\x7e]+$/;

/**
 * Parses a single byte-range-spec (e.g. "0-499", "-500", "500-").
 * Returns {start, end} where end is inclusive, or null if malformed.
 * Suffix ranges are represented as {suffix: N} to defer resolution until
 * the total length is known; this keeps the parser pure and testable.
 */
function parseByteRangeSpec(spec, totalLength) {
  const trimmed = spec.trim();
  if (trimmed === '') return null;
  const dash = trimmed.indexOf('-');
  if (dash === -1) return null;
  const first = trimmed.slice(0, dash).trim();
  const last = trimmed.slice(dash + 1).trim();
  if (first === '' && last === '') return null;

  if (first === '') {
    // suffix-range: last N bytes
    if (!/^[0-9]+$/.test(last)) return null;
    const suffix = Number(last);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return null;
    if (totalLength === undefined) return { suffix };
    if (totalLength === 0) return null;
    const start = suffix >= totalLength ? 0 : totalLength - suffix;
    return { start, end: totalLength - 1 };
  }

  if (!/^[0-9]+$/.test(first)) return null;
  const start = Number(first);
  if (!Number.isSafeInteger(start) || start < 0) return null;

  if (last === '') {
    if (totalLength === undefined) return { start, end: undefined };
    if (start >= totalLength) return null;
    return { start, end: totalLength - 1 };
  }

  if (!/^[0-9]+$/.test(last)) return null;
  const end = Number(last);
  if (!Number.isSafeInteger(end) || end < 0) return null;
  if (end < start) return null;
  if (totalLength !== undefined && start >= totalLength) return null;
  return { start, end };
}

/**
 * Parses a Range header value (e.g. "bytes=0-499,1000-1999").
 * Returns an array of {start, end} with inclusive end, or null if the
 * header is not a valid byte-range-set. Suffix ranges without a known
 * total length are returned as {suffix: N} so the caller can resolve them.
 */
export function parseRange(headerValue, totalLength) {
  if (typeof headerValue !== 'string') return null;
  const value = headerValue.trim();
  if (!value.startsWith('bytes=')) return null;
  const specPart = value.slice(6).trim();
  if (specPart === '') return null;
  const specs = specPart.split(',');
  const ranges = [];
  for (const spec of specs) {
    const parsed = parseByteRangeSpec(spec, totalLength);
    if (parsed === null) return null;
    ranges.push(parsed);
  }
  return ranges;
}

/**
 * Parses a Content-Range header value (e.g. "bytes 0-499/1234").
 * Returns {start, end, total} where end is inclusive, or null if malformed.
 * A total of "*" is returned as null for total.
 */
export function parseContentRange(headerValue) {
  if (typeof headerValue !== 'string') return null;
  const value = headerValue.trim();
  if (!value.startsWith('bytes ')) return null;
  const rest = value.slice(6).trim();
  const slash = rest.indexOf('/');
  if (slash === -1) return null;
  const rangePart = rest.slice(0, slash).trim();
  const totalPart = rest.slice(slash + 1).trim();
  if (rangePart === '' || totalPart === '') return null;

  const dash = rangePart.indexOf('-');
  if (dash === -1) return null;
  const startStr = rangePart.slice(0, dash).trim();
  const endStr = rangePart.slice(dash + 1).trim();
  if (!/^[0-9]+$/.test(startStr) || !/^[0-9]+$/.test(endStr)) return null;
  const start = Number(startStr);
  const end = Number(endStr);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return null;
  if (end < start) return null;

  let total;
  if (totalPart === '*') {
    total = null;
  } else {
    if (!/^[0-9]+$/.test(totalPart)) return null;
    total = Number(totalPart);
    if (!Number.isSafeInteger(total)) return null;
    if (end >= total) return null;
  }

  return { start, end, total };
}

/**
 * Resolves any suffix ranges in a parsed Range header against a known
 * total length. Returns a new array with concrete {start, end} tuples,
 * or null if any range is unsatisfiable.
 */
export function resolveRanges(ranges, totalLength) {
  if (!Array.isArray(ranges)) return null;
  if (!Number.isSafeInteger(totalLength) || totalLength < 0) return null;
  const out = [];
  for (const r of ranges) {
    if (r && typeof r === 'object' && 'suffix' in r) {
      if (totalLength === 0) return null;
      const start = r.suffix >= totalLength ? 0 : totalLength - r.suffix;
      out.push({ start, end: totalLength - 1 });
    } else if (r && typeof r === 'object' && typeof r.start === 'number') {
      if (r.start >= totalLength) return null;
      const end = r.end === undefined ? totalLength - 1 : r.end;
      if (end >= totalLength) return null;
      if (end < r.start) return null;
      out.push({ start: r.start, end });
    } else {
      return null;
    }
  }
  return out;
}
