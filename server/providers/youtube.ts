import {getYouTubeApiKey, hasYouTubeApiKey, YOUTUBE_ID_RE} from '../config.ts';
import {fetchJsonWithTimeout, isSafeHttpsUrl} from '../http.ts';
import {type ApiTrack} from '../types.ts';

const YOUTUBE_DATA_API = 'https://www.googleapis.com/youtube/v3';

function ytThumb(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

function parseIsoDuration(iso?: string): number {
  if (!iso || typeof iso !== 'string') return 0;
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  return Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
}

function pickThumbnail(thumbnails?: Record<string, {url?: string}>): string {
  if (!thumbnails) return '';
  const url =
    thumbnails.medium?.url ||
    thumbnails.high?.url ||
    thumbnails.standard?.url ||
    thumbnails.default?.url ||
    '';
  return url && isSafeHttpsUrl(url) ? url : '';
}

function mapTrack(partial: {
  id: string;
  title?: string;
  artist?: string;
  artworkUrl?: string;
  duration?: number;
  views?: number;
}): ApiTrack {
  return {
    id: partial.id,
    source: 'youtube',
    title: String(partial.title || 'Untitled').slice(0, 200),
    artist: String(partial.artist || 'YouTube').replace(/\s*-\s*Topic$/i, '').slice(0, 120),
    artworkUrl: partial.artworkUrl || ytThumb(partial.id),
    duration: Math.max(0, Number(partial.duration) || 0),
    genre: 'YouTube Music',
    views: typeof partial.views === 'number' ? partial.views : undefined,
    externalUrl: `https://music.youtube.com/watch?v=${partial.id}`,
  };
}

export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (YOUTUBE_ID_RE.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').replace(/^m\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return YOUTUBE_ID_RE.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'music.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v && YOUTUBE_ID_RE.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (embedIdx >= 0 && parts[embedIdx + 1] && YOUTUBE_ID_RE.test(parts[embedIdx + 1])) {
        return parts[embedIdx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function getYouTubeProviderStatus(): {youtubeSearchAvailable: boolean; youtubePlayback: 'official-embed'} {
  return {
    youtubeSearchAvailable: hasYouTubeApiKey(),
    youtubePlayback: 'official-embed',
  };
}

async function fetchYouTubeDataApi(path: string): Promise<any> {
  const key = getYouTubeApiKey();
  if (!key) throw new Error('YouTube Data API key is not configured.');
  const separator = path.includes('?') ? '&' : '?';
  return fetchJsonWithTimeout(`${YOUTUBE_DATA_API}${path}${separator}key=${encodeURIComponent(key)}`, 6000);
}

async function enrichDurations(tracks: ApiTrack[]): Promise<ApiTrack[]> {
  const ids = Array.from(new Set(tracks.map((t) => t.id))).slice(0, 50);
  if (ids.length === 0) return tracks;
  try {
    const data = await fetchYouTubeDataApi(
      `/videos?part=contentDetails,statistics,status&id=${encodeURIComponent(ids.join(','))}&maxResults=50`
    );
    const items = Array.isArray(data?.items) ? data.items : [];
    const byId = new Map<string, {duration: number; views?: number; embeddable: boolean}>();
    for (const item of items) {
      if (!item?.id) continue;
      byId.set(String(item.id), {
        duration: parseIsoDuration(item.contentDetails?.duration),
        views: item.statistics?.viewCount ? Number(item.statistics.viewCount) : undefined,
        embeddable: item.status?.embeddable !== false,
      });
    }
    return tracks
      .filter((track) => byId.get(track.id)?.embeddable !== false)
      .map((track) => {
        const extra = byId.get(track.id);
        return extra
          ? {...track, duration: extra.duration || track.duration, views: extra.views ?? track.views}
          : track;
      });
  } catch {
    return tracks;
  }
}

async function resolveYouTubeOEmbed(videoId: string): Promise<ApiTrack | null> {
  try {
    const oembed = await fetchJsonWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      4000
    );
    if (!oembed?.title) return null;
    return mapTrack({
      id: videoId,
      title: oembed.title,
      artist: oembed.author_name,
      artworkUrl:
        typeof oembed.thumbnail_url === 'string' && isSafeHttpsUrl(oembed.thumbnail_url)
          ? oembed.thumbnail_url
          : ytThumb(videoId),
    });
  } catch {
    return null;
  }
}

async function resolveYouTubeDataApi(videoId: string): Promise<ApiTrack | null> {
  if (!hasYouTubeApiKey()) return null;
  try {
    const data = await fetchYouTubeDataApi(
      `/videos?part=snippet,contentDetails,statistics,status&id=${encodeURIComponent(videoId)}`
    );
    const item = Array.isArray(data?.items) ? data.items[0] : null;
    if (!item?.id) return null;
    const snippet = item.snippet || {};
    return mapTrack({
      id: videoId,
      title: snippet.title,
      artist: snippet.channelTitle,
      artworkUrl: pickThumbnail(snippet.thumbnails) || ytThumb(videoId),
      duration: parseIsoDuration(item.contentDetails?.duration),
      views: item.statistics?.viewCount ? Number(item.statistics.viewCount) : undefined,
    });
  } catch {
    return null;
  }
}

export async function searchYouTubeTracks(query: string): Promise<ApiTrack[]> {
  if (!hasYouTubeApiKey()) return [];
  try {
    const data = await fetchYouTubeDataApi(
      `/search?part=snippet&type=video&videoEmbeddable=true&maxResults=20&q=${encodeURIComponent(query)}`
    );
    const items = Array.isArray(data?.items) ? data.items : [];
    const tracks: ApiTrack[] = [];
    for (const item of items) {
      const id = String(item?.id?.videoId || '');
      if (!YOUTUBE_ID_RE.test(id)) continue;
      const snippet = item.snippet || {};
      tracks.push(
        mapTrack({
          id,
          title: snippet.title,
          artist: snippet.channelTitle,
          artworkUrl: pickThumbnail(snippet.thumbnails) || ytThumb(id),
        })
      );
    }
    return enrichDurations(tracks);
  } catch {
    return [];
  }
}

export async function trendingYouTubeTracks(): Promise<ApiTrack[]> {
  if (!hasYouTubeApiKey()) return [];
  try {
    const data = await fetchYouTubeDataApi(
      '/videos?part=snippet,contentDetails,statistics,status&chart=mostPopular&videoCategoryId=10&maxResults=20'
    );
    const items = Array.isArray(data?.items) ? data.items : [];
    const tracks: ApiTrack[] = [];
    for (const item of items) {
      const id = String(item?.id || '');
      if (!YOUTUBE_ID_RE.test(id) || item?.status?.embeddable === false) continue;
      const snippet = item.snippet || {};
      tracks.push(
        mapTrack({
          id,
          title: snippet.title,
          artist: snippet.channelTitle,
          artworkUrl: pickThumbnail(snippet.thumbnails) || ytThumb(id),
          duration: parseIsoDuration(item.contentDetails?.duration),
          views: item.statistics?.viewCount ? Number(item.statistics.viewCount) : undefined,
        })
      );
    }
    return tracks;
  } catch {
    return [];
  }
}

export async function resolveYouTubeTrackMetadata(videoId: string): Promise<ApiTrack | null> {
  const fromApi = await resolveYouTubeDataApi(videoId);
  if (fromApi) return fromApi;
  const fromOembed = await resolveYouTubeOEmbed(videoId);
  if (fromOembed) return fromOembed;
  return mapTrack({id: videoId, title: 'YouTube video', artist: 'YouTube'});
}
