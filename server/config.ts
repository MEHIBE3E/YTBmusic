export const PORT = Number(process.env.PORT || 3000);
export const IS_PROD = process.env.NODE_ENV === 'production';

export const VALID_ID_RE = /^[a-zA-Z0-9_-]{3,80}$/;
export const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

export const AUDIUS_APP_NAME = 'pulselite_music';

export function getYouTubeApiKey(): string {
  return String(process.env.YOUTUBE_API_KEY || process.env.YOUTUBE_DATA_API_KEY || '').trim();
}

export function hasYouTubeApiKey(): boolean {
  return getYouTubeApiKey().length > 0;
}
