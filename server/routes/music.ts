import express, {type Request, type Response, type Router} from 'express';
import {VALID_ID_RE, YOUTUBE_ID_RE} from '../config.ts';
import {proxyAudioStream} from '../http.ts';
import {getAudiusStreamUrl, searchAudiusTracks, trendingAudiusTracks} from '../providers/audius.ts';
import {
  extractYouTubeId,
  getYouTubeProviderStatus,
  resolveYouTubeTrackMetadata,
  searchYouTubeTracks,
  trendingYouTubeTracks,
} from '../providers/youtube.ts';

export function createMusicRouter(): Router {
  const router = express.Router();

  router.get('/status', (_req: Request, res: Response) => {
    const yt = getYouTubeProviderStatus();
    res.json({
      youtubeSearchAvailable: yt.youtubeSearchAvailable,
      youtubePlayback: yt.youtubePlayback,
      audiusAvailable: true,
    });
  });

  router.get('/trending', async (req: Request, res: Response) => {
    const source = String(req.query.source || 'all');
    const genre = typeof req.query.genre === 'string' ? req.query.genre.slice(0, 60) : '';

    try {
      const [audius, youtube] = await Promise.all([
        source === 'youtube' ? Promise.resolve([]) : trendingAudiusTracks(genre),
        source === 'audius' ? Promise.resolve([]) : trendingYouTubeTracks(),
      ]);

      res.json({
        youtube,
        audius,
        youtubeSearchAvailable: getYouTubeProviderStatus().youtubeSearchAvailable,
      });
    } catch {
      res.status(502).json({error: 'Unable to load music catalog right now.'});
    }
  });

  router.get('/search', async (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim().slice(0, 140);
    const source = String(req.query.source || 'youtube');
    if (!q) {
      res.json({
        tracks: [],
        youtubeCount: 0,
        audiusCount: 0,
        youtubeSearchAvailable: getYouTubeProviderStatus().youtubeSearchAvailable,
      });
      return;
    }

    const directId = extractYouTubeId(q);
    if (directId) {
      const resolved = await resolveYouTubeTrackMetadata(directId);
      res.json({
        tracks: resolved ? [resolved] : [],
        youtubeCount: resolved ? 1 : 0,
        audiusCount: 0,
        directUrlMatch: true,
        youtubeSearchAvailable: getYouTubeProviderStatus().youtubeSearchAvailable,
      });
      return;
    }

    try {
      if (source === 'audius') {
        const tracks = await searchAudiusTracks(q);
        res.json({
          tracks,
          youtubeCount: 0,
          audiusCount: tracks.length,
          youtubeSearchAvailable: getYouTubeProviderStatus().youtubeSearchAvailable,
        });
        return;
      }

      if (source === 'youtube') {
        const youtubeSearchAvailable = getYouTubeProviderStatus().youtubeSearchAvailable;
        if (!youtubeSearchAvailable) {
          res.json({
            tracks: [],
            youtubeCount: 0,
            audiusCount: 0,
            youtubeSearchAvailable: false,
            youtubeSearchRequiresKey: true,
          });
          return;
        }
        const yt = await searchYouTubeTracks(q);
        res.json({
          tracks: yt,
          youtubeCount: yt.length,
          audiusCount: 0,
          youtubeSearchAvailable: true,
        });
        return;
      }

      const youtubeSearchAvailable = getYouTubeProviderStatus().youtubeSearchAvailable;
      const [yt, audius] = await Promise.all([
        youtubeSearchAvailable ? searchYouTubeTracks(q) : Promise.resolve([]),
        searchAudiusTracks(q),
      ]);
      res.json({
        tracks: [...yt, ...audius],
        youtubeCount: yt.length,
        audiusCount: audius.length,
        youtubeSearchAvailable,
        youtubeSearchRequiresKey: !youtubeSearchAvailable,
      });
    } catch {
      res.status(502).json({error: 'Search failed. Please try again.'});
    }
  });

  router.get('/resolve', async (req: Request, res: Response) => {
    const rawUrl = String(req.query.url || '').trim().slice(0, 400);
    const videoId = extractYouTubeId(rawUrl);
    if (!videoId) {
      res.status(400).json({error: 'Please enter a valid YouTube or YouTube Music link.'});
      return;
    }
    const track = await resolveYouTubeTrackMetadata(videoId);
    if (!track) {
      res.status(404).json({error: 'Could not find metadata for that video link.'});
      return;
    }
    res.json({track});
  });

  router.get('/stream/:source/:id', async (req: Request, res: Response) => {
    const source = String(req.params.source);
    const id = String(req.params.id);

    if (!VALID_ID_RE.test(id)) {
      res.status(400).json({error: 'Invalid track ID.'});
      return;
    }

    if (source === 'youtube') {
      if (!YOUTUBE_ID_RE.test(id)) {
        res.status(400).json({error: 'Invalid YouTube video ID.'});
        return;
      }
      res.status(410).json({
        error: 'YouTube plays only through the official YouTube player. Audio stream proxying is not available.',
        code: 'YT_OFFICIAL_EMBED_ONLY',
        videoId: id,
      });
      return;
    }

    if (source === 'audius') {
      const ok = await proxyAudioStream(req, res, getAudiusStreamUrl(id), 'audio/mpeg');
      if (!ok && !res.headersSent) {
        res.status(502).json({error: 'Audius audio stream unavailable.'});
      }
      return;
    }

    res.status(400).json({error: 'Unsupported audio source.'});
  });

  return router;
}
