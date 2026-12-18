export function parseAforoCount(text) {
  const value = String(text).trim();
  if (!/^\d{1,3}$/.test(value) || Number(value) > 100) return null;
  return Number(value);
}
