export function normalizeBase(baseUrl: string = import.meta.env.BASE_URL || '/'): string {
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

export function withBase(path: string, baseUrl: string = import.meta.env.BASE_URL || '/'): string {
  const cleanBase = normalizeBase(baseUrl);
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return `${cleanBase}${cleanPath}`;
}

export function toolUrl(slug: string, baseUrl?: string): string {
  return withBase(`tools/${slug}/`, baseUrl);
}
