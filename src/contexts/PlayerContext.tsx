import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {EQ_BANDS, EQ_PRESETS} from '../lib/eqPresets';
import {getLocalAudioBlobUrl} from '../lib/localAudioDb';
import {getFallbackArtwork, getStreamUrl} from '../lib/musicApi';
import type {YouTubePlayerInstance} from '../lib/youtubeIframeApi';
import {youtubeErrorMessage} from '../lib/youtubeIframeApi';
import {
  getTrackKey,
  type EqPresetId,
  type PlayerTab,
  type RepeatMode,
  type StreamErrorState,
  type Track,
} from '../types/music';
import {useLibrary} from './LibraryContext';

interface PlayerContextValue {
  currentTrack: Track | null;
  queue: Track[];
  queueIndex: number;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  playbackRate: number;
  eqBands: [number, number, number, number, number];
  eqPreset: EqPresetId;
  audioOnly: boolean;
  oledMode: boolean;
  sleepTimerMinutes: number;
  sleepTimerEnd: number | null;
  streamError: StreamErrorState | null;
  nowPlayingOpen: boolean;
  playerTab: PlayerTab;
  eqAvailable: boolean;
  playTrack: (track: Track, newQueue?: Track[]) => void;
  addToQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  togglePlayPause: () => void;
  playNext: () => void;
  playPrevious: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setPlaybackRate: (rate: number) => void;
  setEqBand: (index: number, gainDb: number) => void;
  applyEqPreset: (presetId: Exclude<EqPresetId, 'custom'>) => void;
  setAudioOnly: (enabled: boolean) => void;
  setOledMode: (enabled: boolean) => void;
  setSleepTimer: (minutes: number) => void;
  retryStream: () => void;
  setNowPlayingOpen: (open: boolean) => void;
  setPlayerTab: (tab: PlayerTab) => void;
  bindYouTubePlayer: (player: YouTubePlayerInstance | null) => void;
  notifyYouTubeReady: () => void;
  notifyYouTubeState: (state: number) => void;
  notifyYouTubeError: (code: number) => void;
  notifyYouTubeTime: (time: number, duration: number) => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod/.test(ua) || (ua.includes('macintosh') && navigator.maxTouchPoints > 1);
}

function nearestYouTubeRate(rate: number, available: number[]): number {
  if (available.length === 0) return rate;
  return available.reduce((best, candidate) =>
    Math.abs(candidate - rate) < Math.abs(best - rate) ? candidate : best
  );
}

export const PlayerProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {prefs, updatePrefs, recordPlayHistory} = useLibrary();

  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.9);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState(0);
  const [sleepTimerEnd, setSleepTimerEnd] = useState<number | null>(null);
  const [streamError, setStreamError] = useState<StreamErrorState | null>(null);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [playerTab, setPlayerTab] = useState<PlayerTab>('upNext');
  const [eqAvailable, setEqAvailable] = useState(true);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const activeBlobUrlRef = useRef<string | null>(null);
  const youtubePlayerRef = useRef<YouTubePlayerInstance | null>(null);
  const pendingYouTubeIdRef = useRef<string | null>(null);
  const currentTrackRef = useRef<Track | null>(null);
  const queueRef = useRef<Track[]>([]);
  const queueIndexRef = useRef<number>(-1);
  const shuffleRef = useRef(false);
  const repeatRef = useRef<RepeatMode>('off');
  const sleepTimerMinutesRef = useRef(0);
  const volumeRef = useRef(0.9);
  const mutedRef = useRef(false);
  const playNextRef = useRef<() => void>(() => undefined);

  currentTrackRef.current = currentTrack;
  queueRef.current = queue;
  queueIndexRef.current = queueIndex;
  shuffleRef.current = shuffle;
  repeatRef.current = repeatMode;
  sleepTimerMinutesRef.current = sleepTimerMinutes;
  volumeRef.current = volume;
  mutedRef.current = isMuted;

  const ensureAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audioCtxRef.current) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      if (!Ctx) {
        setEqAvailable(false);
        return;
      }
      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(audio);
      const filters = EQ_BANDS.map((band, idx) => {
        const filter = ctx.createBiquadFilter();
        if (idx === 0) filter.type = 'lowshelf';
        else if (idx === EQ_BANDS.length - 1) filter.type = 'highshelf';
        else filter.type = 'peaking';
        filter.frequency.value = band.freq;
        filter.Q.value = idx === 0 || idx === EQ_BANDS.length - 1 ? 0.7 : 1.1;
        filter.gain.value = prefs.eqBands[idx] || 0;
        return filter;
      });
      let node: AudioNode = source;
      for (const f of filters) {
        node.connect(f);
        node = f;
      }
      node.connect(ctx.destination);
      audioCtxRef.current = ctx;
      filtersRef.current = filters;
      setEqAvailable(true);
    } catch {
      setEqAvailable(false);
    }
  }, [prefs.eqBands]);

  useEffect(() => {
    const hasCustomEq = prefs.eqBands.some((gain) => Math.abs(gain) > 0.01);
    if (hasCustomEq && !audioCtxRef.current && currentTrackRef.current?.source !== 'youtube') {
      ensureAudioGraph();
    }
    filtersRef.current.forEach((filter, idx) => {
      filter.gain.value = prefs.eqBands[idx] || 0;
    });
  }, [ensureAudioGraph, prefs.eqBands]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.playbackRate = prefs.playbackRate;
      const pitchAware = audio as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
        mozPreservesPitch?: boolean;
      };
      if ('preservesPitch' in pitchAware) pitchAware.preservesPitch = true;
      if ('webkitPreservesPitch' in pitchAware) pitchAware.webkitPreservesPitch = true;
      if ('mozPreservesPitch' in pitchAware) pitchAware.mozPreservesPitch = true;
    }
    const yt = youtubePlayerRef.current;
    if (yt) {
      try {
        const available = yt.getAvailablePlaybackRates?.() || [];
        yt.setPlaybackRate(nearestYouTubeRate(prefs.playbackRate, available));
      } catch {
        // Official player may reject unsupported rates
      }
    }
  }, [prefs.playbackRate]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.volume = isMuted ? 0 : volume;
    const yt = youtubePlayerRef.current;
    if (!yt) return;
    try {
      yt.setVolume(Math.round((isMuted ? 0 : volume) * 100));
      if (isMuted || volume === 0) yt.mute();
      else yt.unMute();
    } catch {
      // Player may not be ready yet
    }
  }, [volume, isMuted]);

  const updateMediaSessionPosition = useCallback((pos: number, dur: number, rate: number) => {
    if (!('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') return;
    if (!Number.isFinite(dur) || dur <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: dur,
        playbackRate: rate,
        position: Math.max(0, Math.min(dur, pos)),
      });
    } catch {
      // Ignore position clamping errors on some browsers
    }
  }, []);

  const applyYouTubeControls = useCallback((player: YouTubePlayerInstance) => {
    try {
      player.setVolume(Math.round((mutedRef.current ? 0 : volumeRef.current) * 100));
      if (mutedRef.current || volumeRef.current === 0) player.mute();
      else player.unMute();
      const available = player.getAvailablePlaybackRates?.() || [];
      player.setPlaybackRate(nearestYouTubeRate(prefs.playbackRate, available));
    } catch {
      // Ignore until the official player is fully ready
    }
  }, [prefs.playbackRate]);

  const loadYouTubeVideo = useCallback((videoId: string) => {
    const player = youtubePlayerRef.current;
    pendingYouTubeIdRef.current = videoId;
    setStreamError(null);
    setIsBuffering(true);
    setCurrentTime(0);
    setDuration(currentTrackRef.current?.duration || 0);
    audioRef.current?.pause();
    if (!player) return;
    try {
      player.loadVideoById(videoId);
      applyYouTubeControls(player);
      pendingYouTubeIdRef.current = null;
    } catch {
      // Host will retry once the official player is bound
    }
  }, [applyYouTubeControls]);

  const loadAndPlayAudio = useCallback(
    async (track: Track, retry = false) => {
      const audio = audioRef.current;
      if (!audio) return;

      try {
        youtubePlayerRef.current?.stopVideo();
      } catch {
        // Official player may already be idle
      }

      setStreamError(null);
      setIsBuffering(true);
      setCurrentTime(0);
      setDuration(track.duration || 0);

      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = null;
      }

      let srcUrl = '';
      if (track.source === 'local') {
        const blobUrl = await getLocalAudioBlobUrl(track.id);
        if (!blobUrl) {
          setIsBuffering(false);
          setIsPlaying(false);
          setStreamError({
            trackKey: getTrackKey(track),
            message: 'This local MP3 file is not stored on this device.',
            canRetry: false,
            canOpenYouTube: false,
          });
          return;
        }
        activeBlobUrlRef.current = blobUrl;
        srcUrl = blobUrl;
      } else {
        srcUrl = getStreamUrl(track, retry);
      }

      const hasCustomEq = prefs.eqBands.some((gain) => Math.abs(gain) > 0.01);
      if (!isIOSDevice() || hasCustomEq) {
        ensureAudioGraph();
      }
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => undefined);
      }

      audio.crossOrigin = track.source === 'local' ? null : 'anonymous';
      audio.src = srcUrl;
      audio.playbackRate = prefs.playbackRate;
      audio.load();

      try {
        await audio.play();
        setIsPlaying(true);
        setIsBuffering(false);
      } catch (err) {
        const errName = (err as {name?: string})?.name;
        if (errName === 'AbortError') return;
        setIsBuffering(false);
        setIsPlaying(false);
        setStreamError({
          trackKey: getTrackKey(track),
          message:
            errName === 'NotAllowedError'
              ? 'Tap Play to start audio playback on iPhone Safari.'
              : 'Unable to play this audio stream right now.',
          canRetry: track.source !== 'local',
          canOpenYouTube: false,
        });
      }
    },
    [ensureAudioGraph, prefs.eqBands, prefs.playbackRate]
  );

  const startTrack = useCallback(
    (track: Track) => {
      setCurrentTrack(track);
      void recordPlayHistory(track);
      if (track.source === 'youtube') {
        loadYouTubeVideo(track.id);
      } else {
        void loadAndPlayAudio(track, false);
      }
    },
    [loadAndPlayAudio, loadYouTubeVideo, recordPlayHistory]
  );

  const playTrack = useCallback(
    (track: Track, newQueue?: Track[]) => {
      if (newQueue && newQueue.length > 0) {
        const idx = newQueue.findIndex((t) => getTrackKey(t) === getTrackKey(track));
        setQueue(newQueue);
        setQueueIndex(idx >= 0 ? idx : 0);
      } else {
        const existingIdx = queueRef.current.findIndex((t) => getTrackKey(t) === getTrackKey(track));
        if (existingIdx >= 0) {
          setQueueIndex(existingIdx);
        } else {
          setQueue([track]);
          setQueueIndex(0);
        }
      }
      startTrack(track);
      if (track.source === 'youtube') setNowPlayingOpen(true);
    },
    [startTrack]
  );

  const playNext = useCallback(() => {
    const q = queueRef.current;
    if (q.length === 0) return;
    let nextIdx = queueIndexRef.current + 1;
    if (shuffleRef.current && q.length > 1) {
      let candidate = queueIndexRef.current;
      while (candidate === queueIndexRef.current) {
        candidate = Math.floor(Math.random() * q.length);
      }
      nextIdx = candidate;
    } else if (nextIdx >= q.length) {
      if (repeatRef.current === 'all') nextIdx = 0;
      else {
        setIsPlaying(false);
        return;
      }
    }
    const nextTrack = q[nextIdx];
    setQueueIndex(nextIdx);
    startTrack(nextTrack);
  }, [startTrack]);

  playNextRef.current = playNext;

  const playPrevious = useCallback(() => {
    const track = currentTrackRef.current;
    const yt = youtubePlayerRef.current;
    const audio = audioRef.current;
    const elapsed =
      track?.source === 'youtube'
        ? yt?.getCurrentTime?.() || 0
        : audio?.currentTime || 0;
    if (elapsed > 3) {
      if (track?.source === 'youtube') {
        yt?.seekTo(0, true);
        setCurrentTime(0);
      } else if (audio) {
        audio.currentTime = 0;
        setCurrentTime(0);
      }
      return;
    }
    const q = queueRef.current;
    if (q.length === 0) return;
    const prevIdx = queueIndexRef.current <= 0 ? q.length - 1 : queueIndexRef.current - 1;
    const prevTrack = q[prevIdx];
    setQueueIndex(prevIdx);
    startTrack(prevTrack);
  }, [startTrack]);

  const togglePlayPause = useCallback(() => {
    const track = currentTrackRef.current;
    if (!track) return;
    if (track.source === 'youtube') {
      const yt = youtubePlayerRef.current;
      if (!yt) {
        loadYouTubeVideo(track.id);
        return;
      }
      try {
        const state = yt.getPlayerState();
        if (state === 1 || state === 3) {
          yt.pauseVideo();
          setIsPlaying(false);
        } else {
          yt.playVideo();
        }
      } catch {
        loadYouTubeVideo(track.id);
      }
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => undefined);
      }
      if (!audio.src || streamError) {
        void loadAndPlayAudio(track, Boolean(streamError));
      } else {
        void audio.play().then(() => setIsPlaying(true)).catch(() => undefined);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [loadAndPlayAudio, loadYouTubeVideo, streamError]);

  const seekTo = useCallback(
    (seconds: number) => {
      const track = currentTrackRef.current;
      const max = duration || 0;
      const clamped = Math.max(0, max > 0 ? Math.min(max, seconds) : seconds);
      if (track?.source === 'youtube') {
        youtubePlayerRef.current?.seekTo(clamped, true);
        setCurrentTime(clamped);
        updateMediaSessionPosition(clamped, duration || 0, prefs.playbackRate);
        return;
      }
      const audio = audioRef.current;
      if (!audio) return;
      const audioMax = duration || audio.duration || 0;
      const next = Math.max(0, Math.min(audioMax || clamped, seconds));
      audio.currentTime = next;
      setCurrentTime(next);
      updateMediaSessionPosition(next, audioMax, prefs.playbackRate);
    },
    [duration, prefs.playbackRate, updateMediaSessionPosition]
  );

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.setAttribute('playsinline', '');
    audio.setAttribute('webkit-playsinline', '');
    audioRef.current = audio;

    const onTimeUpdate = () => {
      if (currentTrackRef.current?.source === 'youtube') return;
      setCurrentTime(audio.currentTime || 0);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
        updateMediaSessionPosition(audio.currentTime, audio.duration, audio.playbackRate);
      }
    };
    const onLoadedMetadata = () => {
      if (currentTrackRef.current?.source === 'youtube') return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onWaiting = () => {
      if (currentTrackRef.current?.source !== 'youtube') setIsBuffering(true);
    };
    const onPlaying = () => {
      if (currentTrackRef.current?.source === 'youtube') return;
      setIsBuffering(false);
      setIsPlaying(true);
      setStreamError(null);
    };
    const onPause = () => {
      if (currentTrackRef.current?.source !== 'youtube') setIsPlaying(false);
    };
    const onEnded = () => {
      if (currentTrackRef.current?.source === 'youtube') return;
      if (sleepTimerMinutesRef.current === -1) {
        setSleepTimerMinutes(0);
        setSleepTimerEnd(null);
        setIsPlaying(false);
        return;
      }
      if (repeatRef.current === 'one') {
        audio.currentTime = 0;
        void audio.play().catch(() => undefined);
        return;
      }
      playNextRef.current();
    };
    const onError = () => {
      const track = currentTrackRef.current;
      if (!track || track.source === 'youtube') return;
      setIsBuffering(false);
      setIsPlaying(false);
      setStreamError({
        trackKey: getTrackKey(track),
        message: 'Audio stream could not be loaded.',
        canRetry: track.source !== 'local',
        canOpenYouTube: false,
      });
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      if (activeBlobUrlRef.current) URL.revokeObjectURL(activeBlobUrlRef.current);
    };
  }, [updateMediaSessionPosition]);

  const bindYouTubePlayer = useCallback((player: YouTubePlayerInstance | null) => {
    youtubePlayerRef.current = player;
    if (player && pendingYouTubeIdRef.current) {
      try {
        player.loadVideoById(pendingYouTubeIdRef.current);
        pendingYouTubeIdRef.current = null;
      } catch {
        // Keep pending until the next ready event
      }
    }
  }, []);

  const notifyYouTubeReady = useCallback(() => {
    const player = youtubePlayerRef.current;
    if (!player) return;
    applyYouTubeControls(player);
    if (pendingYouTubeIdRef.current) {
      player.loadVideoById(pendingYouTubeIdRef.current);
      pendingYouTubeIdRef.current = null;
    }
  }, [applyYouTubeControls]);

  const notifyYouTubeState = useCallback((state: number) => {
    if (currentTrackRef.current?.source !== 'youtube') return;
    if (state === 1) {
      setIsPlaying(true);
      setIsBuffering(false);
      setStreamError(null);
    } else if (state === 2) {
      setIsPlaying(false);
      setIsBuffering(false);
    } else if (state === 3) {
      setIsBuffering(true);
    } else if (state === 0) {
      setIsPlaying(false);
      setIsBuffering(false);
      if (sleepTimerMinutesRef.current === -1) {
        setSleepTimerMinutes(0);
        setSleepTimerEnd(null);
        return;
      }
      if (repeatRef.current === 'one') {
        youtubePlayerRef.current?.seekTo(0, true);
        youtubePlayerRef.current?.playVideo();
        return;
      }
      playNextRef.current();
    }
  }, []);

  const notifyYouTubeError = useCallback((code: number) => {
    const track = currentTrackRef.current;
    if (!track || track.source !== 'youtube') return;
    setIsBuffering(false);
    setIsPlaying(false);
    setStreamError({
      trackKey: getTrackKey(track),
      message: youtubeErrorMessage(code),
      canRetry: true,
      canOpenYouTube: true,
    });
  }, []);

  const notifyYouTubeTime = useCallback(
    (time: number, nextDuration: number) => {
      if (currentTrackRef.current?.source !== 'youtube') return;
      setCurrentTime(time);
      if (Number.isFinite(nextDuration) && nextDuration > 0) {
        setDuration(nextDuration);
        updateMediaSessionPosition(time, nextDuration, prefs.playbackRate);
      }
    },
    [prefs.playbackRate, updateMediaSessionPosition]
  );

  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    const artSrc = currentTrack.artworkUrl || getFallbackArtwork(currentTrack.id);
    const absoluteArt = artSrc.startsWith('http') ? artSrc : `${window.location.origin}${artSrc}`;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.source === 'youtube' ? 'YouTube · PulseLite' : 'PulseLite Music',
        artwork: [
          {src: absoluteArt, sizes: '256x256', type: 'image/jpeg'},
          {src: absoluteArt, sizes: '512x512', type: 'image/jpeg'},
        ],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    } catch {
      // Some older browsers ignore invalid artwork sizes
    }

    const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Unsupported action on current platform
      }
    };

    safeSet('play', () => togglePlayPause());
    safeSet('pause', () => togglePlayPause());
    safeSet('nexttrack', () => playNext());
    safeSet('previoustrack', () => playPrevious());
    safeSet('seekbackward', (details) => {
      seekTo((currentTrack.source === 'youtube' ? youtubePlayerRef.current?.getCurrentTime() || 0 : audioRef.current?.currentTime || 0) - (details.seekOffset || 10));
    });
    safeSet('seekforward', (details) => {
      seekTo((currentTrack.source === 'youtube' ? youtubePlayerRef.current?.getCurrentTime() || 0 : audioRef.current?.currentTime || 0) + (details.seekOffset || 10));
    });
    safeSet('seekto', (details) => {
      if (typeof details.seekTime === 'number') seekTo(details.seekTime);
    });
  }, [currentTrack, isPlaying, playNext, playPrevious, seekTo, togglePlayPause]);

  useEffect(() => {
    if (!sleepTimerEnd) return;
    const interval = window.setInterval(() => {
      if (Date.now() >= sleepTimerEnd) {
        audioRef.current?.pause();
        try {
          youtubePlayerRef.current?.pauseVideo();
        } catch {
          // Player may already be gone
        }
        setIsPlaying(false);
        setSleepTimerEnd(null);
        setSleepTimerMinutes(0);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [sleepTimerEnd]);

  const setSleepTimer = useCallback((minutes: number) => {
    setSleepTimerMinutes(minutes);
    if (minutes > 0) {
      setSleepTimerEnd(Date.now() + minutes * 60 * 1000);
    } else {
      setSleepTimerEnd(null);
    }
  }, []);

  const addToQueue = useCallback((track: Track) => {
    setQueue((prev) => {
      if (prev.length === 0) {
        setCurrentTrack(track);
        setQueueIndex(0);
        return [track];
      }
      return [...prev, track];
    });
  }, []);

  const removeFromQueue = useCallback((index: number) => {
    setQueue((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (index < queueIndexRef.current) setQueueIndex((i) => Math.max(0, i - 1));
      return next;
    });
  }, []);

  const clearQueue = useCallback(() => {
    audioRef.current?.pause();
    try {
      youtubePlayerRef.current?.stopVideo();
    } catch {
      // Ignore
    }
    setQueue([]);
    setQueueIndex(-1);
    setCurrentTrack(null);
    setIsPlaying(false);
    setStreamError(null);
    setNowPlayingOpen(false);
  }, []);

  const retryStream = useCallback(() => {
    const track = currentTrackRef.current;
    if (!track) return;
    if (track.source === 'youtube') {
      loadYouTubeVideo(track.id);
      return;
    }
    if (track.source === 'local') return;
    void loadAndPlayAudio(track, true);
  }, [loadAndPlayAudio, loadYouTubeVideo]);

  const setVolume = useCallback((value: number) => {
    const clamped = Math.max(0, Math.min(1, value));
    setVolumeState(clamped);
    if (clamped > 0) setIsMuted(false);
  }, []);

  const toggleMute = useCallback(() => setIsMuted((m) => !m), []);
  const toggleShuffle = useCallback(() => setShuffle((s) => !s), []);
  const cycleRepeat = useCallback(() => {
    setRepeatMode((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'));
  }, []);

  const setPlaybackRate = useCallback(
    (rate: number) => updatePrefs({playbackRate: rate}),
    [updatePrefs]
  );

  const setEqBand = useCallback(
    (index: number, gainDb: number) => {
      const next = [...prefs.eqBands] as [number, number, number, number, number];
      next[index] = Math.max(-12, Math.min(12, gainDb));
      updatePrefs({eqBands: next, eqPreset: 'custom'});
    },
    [prefs.eqBands, updatePrefs]
  );

  const applyEqPreset = useCallback(
    (presetId: Exclude<EqPresetId, 'custom'>) => {
      const found = EQ_PRESETS.find((p) => p.id === presetId);
      if (!found) return;
      updatePrefs({eqPreset: presetId, eqBands: [...found.gains] as [number, number, number, number, number]});
    },
    [updatePrefs]
  );

  const setAudioOnly = useCallback(
    (enabled: boolean) => {
      updatePrefs({audioOnlyMode: enabled});
    },
    [updatePrefs]
  );

  const setOledMode = useCallback(
    (enabled: boolean) => {
      if (enabled && currentTrackRef.current?.source === 'youtube') return;
      updatePrefs({oledSaverMode: enabled});
    },
    [updatePrefs]
  );

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        queue,
        queueIndex,
        isPlaying,
        isBuffering,
        currentTime,
        duration,
        volume,
        isMuted,
        shuffle,
        repeatMode,
        playbackRate: prefs.playbackRate,
        eqBands: prefs.eqBands,
        eqPreset: prefs.eqPreset,
        audioOnly: prefs.audioOnlyMode,
        oledMode: prefs.oledSaverMode,
        sleepTimerMinutes,
        sleepTimerEnd,
        streamError,
        nowPlayingOpen,
        playerTab,
        eqAvailable: currentTrack?.source === 'youtube' ? false : eqAvailable,
        playTrack,
        addToQueue,
        removeFromQueue,
        clearQueue,
        togglePlayPause,
        playNext,
        playPrevious,
        seekTo,
        setVolume,
        toggleMute,
        toggleShuffle,
        cycleRepeat,
        setPlaybackRate,
        setEqBand,
        applyEqPreset,
        setAudioOnly,
        setOledMode,
        setSleepTimer,
        retryStream,
        setNowPlayingOpen,
        setPlayerTab,
        bindYouTubePlayer,
        notifyYouTubeReady,
        notifyYouTubeState,
        notifyYouTubeError,
        notifyYouTubeTime,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
};

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider');
  return ctx;
}
