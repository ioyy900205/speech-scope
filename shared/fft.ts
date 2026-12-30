// Radix-2 forward FFT. Write inputs to re[rev[i]] and im[rev[i]] before each transform.
export function fft(n: number) {
  const re = new Float64Array(n),
    im = new Float64Array(n),
    rev = new Uint32Array(n);
  const cos = new Float64Array(n / 2),
    sin = new Float64Array(n / 2);
  for (let i = 1; i < n; i++) rev[i] = (rev[i >> 1] >> 1) + (i % 2) * (n / 2);
  for (let i = 0; i < n / 2; i++) {
    sin[i] = Math.sin((-2 * Math.PI * i) / n);
    cos[i] = Math.cos((2 * Math.PI * i) / n);
  }
  function run() {
    for (let half = 1; half < n; half *= 2) {
      const step = n / (2 * half);
      for (let base = 0; base < n; base += 2 * half)
        for (let j = 0; j < half; j++) {
          const i = base + j,
            k = i + half,
            c = cos[j * step],
            s = sin[j * step];
          const a = re[k] * c - im[k] * s,
            b = re[k] * s + im[k] * c;
          re[k] = re[i] - a;
          im[k] = im[i] - b;
          re[i] += a;
          im[i] += b;
        }
    }
  }
  return { re, im, rev, run };
}
