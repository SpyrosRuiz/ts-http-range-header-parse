# ts-http-range-header-parse

Parses HTTP `Range` and `Content-Range` header values into structured interval tuples.

```js
import { parseRange, resolveRanges, parseContentRange } from './src/index.js';

parseRange('bytes=0-499,1000-1999');
// [{ start: 0, end: 499 }, { start: 1000, end: 1999 }]

parseRange('bytes=-500');
// [{ suffix: 500 }]  (needs a total length to resolve)

resolveRanges(parseRange('bytes=-500'), 1000);
// [{ start: 500, end: 999 }]

parseContentRange('bytes 0-499/1234');
// { start: 0, end: 499, total: 1234 }
```

## Why this exists

The `Range` header has three shapes that are easy to get subtly wrong: a closed
interval (`0-499`), a suffix request (`-500`), and an open-ended request (`500-`).
The first shape can be validated on its own; the other two depend on the total
resource length, which the header does not carry. Rather than guess a length or
return partially-validated data, this library keeps the parser pure: `parseRange`
returns `{suffix: N}` for suffix ranges when no total is supplied, and
`resolveRanges` turns those into concrete intervals once the caller knows the
length. The trade-off is one extra call for the common suffix case, in exchange
for a parser that never invents a total.

## Edge case to know about

A suffix range larger than the resource (`bytes=-5000` on a 1000-byte file)
is not an error; it resolves to the whole resource (`0-999`). A zero-length
suffix (`bytes=-0`) is malformed and `parseRange` returns `null`.

## Design notes

The window stores values eagerly rather than keeping running aggregates. Running
sums drift with floating point over long streams, and recomputing from a small
buffer is cheap enough that the drift is not worth the speed.

