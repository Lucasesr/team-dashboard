// Números sempre pelo locale escolhido, nunca por toFixed/toString.
const cache = new Map<string, Intl.NumberFormat>();
export function nf(locale: string, digits = 1): Intl.NumberFormat {
  const key = `${locale}|${digits}`;
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: 0 });
    cache.set(key, f);
  }
  return f;
}
export const fmtNum = (locale: string, n: number, digits = 1) => nf(locale, digits).format(n);
