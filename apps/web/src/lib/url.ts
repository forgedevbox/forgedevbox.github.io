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

export function navigateTo(url: string): void {
  if (typeof window === 'undefined') return;
  if (document.querySelector('meta[name="astro-view-transitions-enabled"]')) {
    import('astro:transitions/client')
      .then(({ navigate }) => navigate(url))
      .catch(() => {
        window.location.href = url;
      });
    return;
  }
  window.location.href = url;
}
