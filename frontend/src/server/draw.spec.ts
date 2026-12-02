import { describe, it, expect } from 'vitest';
import { drawCycle } from './draw';

describe('drawCycle', () => {
  it('throws for fewer than 3 participants', () => {
    expect(() => drawCycle([])).toThrow();
    expect(() => drawCycle(['a'])).toThrow();
    expect(() => drawCycle(['a', 'b'])).toThrow();
  });

  it('produces a single cycle without self assignment', () => {
    for (let n = 3; n <= 20; n++) {
      const ids = Array.from({ length: n }, (_, i) => `p${i}`);
      for (let run = 0; run < 50; run++) {
        const pairs = drawCycle(ids);
        expect(pairs.length).toBe(n);
        const givers = new Set(pairs.map(([g]) => g));
        const receivers = new Set(pairs.map(([, r]) => r));
        expect(givers.size).toBe(n);
        expect(receivers.size).toBe(n);
        for (const id of ids) {
          expect(givers.has(id)).toBe(true);
          expect(receivers.has(id)).toBe(true);
        }
        for (const [g, r] of pairs) {
          expect(g).not.toBe(r);
        }
        const next = new Map(pairs);
        const start = ids[0];
        let cur = start;
        let steps = 0;
        do {
          cur = next.get(cur)!;
          steps++;
        } while (cur !== start && steps <= n);
        expect(steps).toBe(n);
      }
    }
  });
});
