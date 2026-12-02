function randomInt(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do {
    globalThis.crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return buf[0] % max;
}

export function drawCycle(ids: string[]): [string, string][] {
  const n = ids.length;
  if (n < 3) {
    throw new Error('São necessários pelo menos 3 participantes');
  }
  const p = [...ids];
  for (let i = n - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p.map((g, i) => [g, p[(i + 1) % n]]);
}
