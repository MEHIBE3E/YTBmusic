export type MusicSource = 'youtube' | 'audius';

export interface ApiTrack {
  id: string;
  source: MusicSource;
  title: string;
  artist: string;
  album?: string;
  artworkUrl: string;
  duration: number;
  genre?: string;
  views?: number;
  externalUrl?: string;
}

export interface ProviderStatus {
  youtubeSearchAvailable: boolean;
  youtubePlayback: 'official-embed';
  audiusAvailable: boolean;
}
