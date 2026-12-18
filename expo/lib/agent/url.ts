const LOCAL_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?|[^./]+\.local$|[^.:/]+$)/i;

/**
 * Turns what a person types as their agent's address into the address requests start from.
 * Returns null when it cannot be an address.
 */
export function normalizeServerUrl(input: string): string | null {
  let value = input.trim();
  if (!value) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    const host = value.split(/[/:]/)[0];
    // A home-network or same-machine address rarely has a certificate; a public name does.
    value = `${LOCAL_HOST.test(host) ? "http" : "https"}://${value}`;
  }
  if (!/^https?:\/\//i.test(value)) return null;
  // People paste the address of the docs page or of one API path.
  value = value.replace(/[?#].*$/, "").replace(/\/+$/, "");
  value = value.replace(/\/(docs|redoc|openapi\.json)$/i, "").replace(/\/api(\/.*)?$/i, "").replace(/\/+$/, "");
  const host = value.replace(/^https?:\/\//i, "");
  if (!host || /\s/.test(host)) return null;
  return value;
}
