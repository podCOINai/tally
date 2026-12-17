export const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;
export const bu = (x: number) => `${Math.round(x).toLocaleString()} bu`;
export const signed = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x)).toLocaleString()}`;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const monthly = (r: number) => `${(r * 100).toFixed(r < 0.01 ? 2 : 1)}% a month`;
