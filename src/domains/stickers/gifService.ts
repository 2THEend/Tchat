export type GifProvider = 'tenor' | 'giphy' | null;

export interface GifItem {
  id: string;
  title: string;
  previewUrl: string;
  fullUrl: string;
  width?: number;
  height?: number;
}

export interface GifSearchResult {
  items: GifItem[];
  isConfigured: boolean;
  provider: GifProvider;
  error: string | null;
}

function getTenorKey(): string {
  return (import.meta.env.VITE_TENOR_API_KEY || '').trim();
}

function getGiphyKey(): string {
  return (import.meta.env.VITE_GIPHY_API_KEY || '').trim();
}

export function getConfiguredGifProvider(): GifProvider {
  if (getTenorKey()) return 'tenor';
  if (getGiphyKey()) return 'giphy';
  return null;
}

export function isGifSearchConfigured(): boolean {
  return getConfiguredGifProvider() !== null;
}

export async function searchGifs(query: string, limit = 20): Promise<GifSearchResult> {
  const tenorKey = getTenorKey();
  const giphyKey = getGiphyKey();
  const trimmed = query.trim();

  if (tenorKey) {
    try {
      const endpoint = trimmed
        ? `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(trimmed)}&key=${encodeURIComponent(tenorKey)}&client_key=tchat_web&limit=${limit}&contentfilter=medium&media_filter=tinygif,gif`
        : `https://tenor.googleapis.com/v2/featured?key=${encodeURIComponent(tenorKey)}&client_key=tchat_web&limit=${limit}&contentfilter=medium&media_filter=tinygif,gif`;
      const res = await fetch(endpoint);
      if (!res.ok) {
        return {
          items: [],
          isConfigured: true,
          provider: 'tenor',
          error: 'Could not load GIFs right now.',
        };
      }
      const json = await res.json();
      const results = Array.isArray(json?.results) ? json.results : [];
      const items: GifItem[] = results
        .map((r: any) => {
          const tiny = r?.media_formats?.tinygif;
          const full = r?.media_formats?.gif;
          const previewUrl = tiny?.url || full?.url;
          const fullUrl = full?.url || tiny?.url;
          if (!previewUrl || !fullUrl) return null;
          return {
            id: String(r.id),
            title: String(r.content_description || r.title || 'GIF'),
            previewUrl,
            fullUrl,
            width: Array.isArray(tiny?.dims) ? Number(tiny.dims[0]) : undefined,
            height: Array.isArray(tiny?.dims) ? Number(tiny.dims[1]) : undefined,
          };
        })
        .filter(Boolean) as GifItem[];
      return { items, isConfigured: true, provider: 'tenor', error: null };
    } catch {
      return {
        items: [],
        isConfigured: true,
        provider: 'tenor',
        error: 'Network error while searching GIFs.',
      };
    }
  }

  if (giphyKey) {
    try {
      const endpoint = trimmed
        ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(giphyKey)}&q=${encodeURIComponent(trimmed)}&limit=${limit}&rating=pg`
        : `https://api.giphy.com/v1/gifs/trending?api_key=${encodeURIComponent(giphyKey)}&limit=${limit}&rating=pg`;
      const res = await fetch(endpoint);
      if (!res.ok) {
        return {
          items: [],
          isConfigured: true,
          provider: 'giphy',
          error: 'Could not load GIFs right now.',
        };
      }
      const json = await res.json();
      const results = Array.isArray(json?.data) ? json.data : [];
      const items: GifItem[] = results
        .map((r: any) => {
          const preview = r?.images?.fixed_width_small || r?.images?.fixed_width;
          const full = r?.images?.downsized || r?.images?.original || preview;
          const previewUrl = preview?.url || full?.url;
          const fullUrl = full?.url || preview?.url;
          if (!previewUrl || !fullUrl) return null;
          return {
            id: String(r.id),
            title: String(r.title || 'GIF'),
            previewUrl,
            fullUrl,
            width: preview?.width ? Number(preview.width) : undefined,
            height: preview?.height ? Number(preview.height) : undefined,
          };
        })
        .filter(Boolean) as GifItem[];
      return { items, isConfigured: true, provider: 'giphy', error: null };
    } catch {
      return {
        items: [],
        isConfigured: true,
        provider: 'giphy',
        error: 'Network error while searching GIFs.',
      };
    }
  }

  return {
    items: [],
    isConfigured: false,
    provider: null,
    error: null,
  };
}

export async function fetchGifAsFile(gif: GifItem): Promise<{ file: File | null; error: string | null }> {
  try {
    const res = await fetch(gif.fullUrl);
    if (!res.ok) {
      return { file: null, error: 'Could not fetch selected GIF.' };
    }
    const blob = await res.blob();
    const safeName =
      (gif.title || 'gif')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32) || 'gif';
    const file = new File([blob], `${safeName}.gif`, { type: blob.type || 'image/gif' });
    return { file, error: null };
  } catch {
    return { file: null, error: 'Could not download selected GIF.' };
  }
}
