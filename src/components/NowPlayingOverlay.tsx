import {
  AlertTriangle,
  ChevronDown,
  ExternalLink,
  Headphones,
  Heart,
  ListPlus,
  Loader2,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Timer,
  Trash2,
} from 'lucide-react';
import React from 'react';
import {useLibrary} from '../contexts/LibraryContext';
import {usePlayer} from '../contexts/PlayerContext';
import {EQ_BANDS, EQ_PRESETS, SLEEP_TIMER_OPTIONS, SPEED_OPTIONS} from '../lib/eqPresets';
import {formatDuration, formatSourceLabel} from '../lib/musicApi';
import {getTrackKey, type Track} from '../types/music';
import {Artwork} from './Artwork';
import {YouTubeAccountCard} from './YouTubeAccountCard';

interface NowPlayingOverlayProps {
  onAddToPlaylist: (track: Track) => void;
  onRequireAuth: () => void;
  onJumpSearchOpenCatalog: (query: string) => void;
}

export const NowPlayingOverlay: React.FC<NowPlayingOverlayProps> = ({
  onAddToPlaylist,
  onRequireAuth,
  onJumpSearchOpenCatalog,
}) => {
  const {
    currentTrack,
    queue,
    queueIndex,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    shuffle,
    repeatMode,
    playbackRate,
    eqBands,
    eqPreset,
    audioOnly,
    sleepTimerMinutes,
    sleepTimerEnd,
    streamError,
    nowPlayingOpen,
    playerTab,
    eqAvailable,
    playTrack,
    removeFromQueue,
    togglePlayPause,
    playNext,
    playPrevious,
    seekTo,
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
  } = usePlayer();
  const {isLiked, toggleLike} = useLibrary();

  if (!nowPlayingOpen || !currentTrack) return null;

  const liked = isLiked(currentTrack);
  const isYouTube = currentTrack.source === 'youtube';
  const remainingSec = sleepTimerEnd ? Math.max(0, Math.round((sleepTimerEnd - Date.now()) / 1000)) : null;

  const handleLike = async () => {
    const ok = await toggleLike(currentTrack);
    if (!ok && !liked) onRequireAuth();
  };

  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#030303] text-white">
      <header className="shrink-0 border-b border-white/[0.08] pt-safe">
        <div className="flex h-14 items-center justify-between gap-4 px-4 md:px-8">
          <button
            type="button"
            onClick={() => setNowPlayingOpen(false)}
            aria-label="Minimize player"
            className="flex h-10 w-10 items-center justify-center rounded-md text-[#AAAAAA] transition hover:bg-white/10 hover:text-white"
          >
            <ChevronDown className="h-6 w-6" />
          </button>

          <span className="text-xs font-medium text-[#AAAAAA]">
            {isYouTube ? 'Official YouTube player' : formatSourceLabel(currentTrack.source)}
          </span>

          <button
            type="button"
            onClick={() => setOledMode(true)}
            disabled={isYouTube}
            className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium text-[#AAAAAA] transition hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <Moon className="h-4 w-4" />
            <span className="hidden sm:inline">{isYouTube ? 'Player must stay visible' : 'Battery Saver'}</span>
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pt-6 pb-[calc(24px+env(safe-area-inset-bottom,0px))] md:px-8 md:py-8">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          <div className="flex flex-col items-center lg:col-span-7">
            {isYouTube ? (
              <div
                id="yt-slot-expanded"
                className="aspect-video w-full max-w-2xl overflow-hidden rounded-md border border-white/10 bg-black [&>*]:h-full [&>*]:w-full"
              />
            ) : audioOnly ? (
              <div className="flex aspect-square w-full max-w-[340px] flex-col items-center justify-center rounded-md border border-white/10 bg-[#0A0A0A] p-8 text-center">
                <Headphones className="h-12 w-12 text-[#FF0033]" />
                <p className="mt-4 font-display text-base font-semibold text-white">Artwork hidden</p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#888888]">
                  Local files and Open Catalog can hide artwork to save battery. YouTube playback always uses the
                  official visible player.
                </p>
                <button
                  type="button"
                  onClick={() => setAudioOnly(false)}
                  className="mt-5 rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-white/10"
                >
                  Show Artwork
                </button>
              </div>
            ) : (
              <div className="aspect-square w-full max-w-[360px] overflow-hidden rounded-md bg-[#121212] shadow-2xl shadow-black">
                <Artwork
                  src={currentTrack.artworkUrl}
                  alt={currentTrack.title}
                  seed={currentTrack.id}
                  size="lg"
                  className="h-full w-full"
                />
              </div>
            )}

            {streamError && (
              <div className="mt-5 w-full max-w-xl border border-amber-400/25 bg-[#191408] p-4 text-left">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-amber-100">{streamError.message}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {streamError.canRetry && (
                        <button
                          type="button"
                          onClick={retryStream}
                          className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Retry</span>
                        </button>
                      )}
                      {streamError.canOpenYouTube && currentTrack.externalUrl && (
                        <a
                          href={`https://www.youtube.com/watch?v=${encodeURIComponent(currentTrack.id)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#FF0033] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#FF2E57]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Open on YouTube</span>
                        </a>
                      )}
                      {!isYouTube && (
                        <button
                          type="button"
                          onClick={() => {
                            setNowPlayingOpen(false);
                            onJumpSearchOpenCatalog(currentTrack.title);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-1.5 text-xs font-medium text-[#CCCCCC] transition hover:bg-white/10 hover:text-white"
                        >
                          <span>Find in Open Catalog</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-6 flex w-full max-w-xl items-start justify-between gap-4">
              <div className="min-w-0">
                <h1 className="truncate font-display text-xl font-bold tracking-tight text-white md:text-2xl">
                  {currentTrack.title}
                </h1>
                <p className="mt-1 truncate text-sm text-[#AAAAAA]">
                  {currentTrack.artist} · {formatSourceLabel(currentTrack.source)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleLike()}
                  aria-label={liked ? 'Remove from Liked Songs' : 'Like song'}
                  className={`flex h-11 w-11 items-center justify-center rounded-md transition ${
                    liked ? 'text-[#FF0033]' : 'text-[#AAAAAA] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Heart className={`h-5 w-5 ${liked ? 'fill-[#FF0033]' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => onAddToPlaylist(currentTrack)}
                  aria-label="Add to playlist"
                  className="flex h-11 w-11 items-center justify-center rounded-md text-[#AAAAAA] transition hover:bg-white/10 hover:text-white"
                >
                  <ListPlus className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="mt-5 w-full max-w-xl">
              <input
                type="range"
                min={0}
                max={Math.max(duration, 1)}
                step={0.5}
                value={Math.min(currentTime, Math.max(duration, 1))}
                onChange={(e) => seekTo(Number(e.target.value))}
                aria-label="Seek track"
                className="music-slider w-full accent-[#FF0033]"
                style={{
                  background: `linear-gradient(to right, #FF0033 ${
                    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0
                  }%, rgba(255,255,255,0.2) 0%)`,
                  height: '4px',
                  borderRadius: '9999px',
                }}
              />
              <div className="mt-2 flex justify-between font-mono text-xs tabular-nums text-[#888888]">
                <span>{formatDuration(currentTime)}</span>
                <span>{formatDuration(duration)}</span>
              </div>

              <div className="mt-5 flex items-center justify-between">
                <button
                  type="button"
                  onClick={toggleShuffle}
                  aria-label="Shuffle queue"
                  className={`flex h-11 w-11 items-center justify-center rounded-md transition ${
                    shuffle ? 'text-[#FF0033]' : 'text-[#AAAAAA] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Shuffle className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={playPrevious}
                  aria-label="Previous track"
                  className="flex h-12 w-12 items-center justify-center rounded-full text-white transition hover:bg-white/10"
                >
                  <SkipBack className="h-6 w-6 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black transition hover:scale-105"
                >
                  {isBuffering ? (
                    <Loader2 className="h-7 w-7 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="h-7 w-7 fill-current" />
                  ) : (
                    <Play className="h-7 w-7 fill-current translate-x-[2px]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={playNext}
                  aria-label="Next track"
                  className="flex h-12 w-12 items-center justify-center rounded-full text-white transition hover:bg-white/10"
                >
                  <SkipForward className="h-6 w-6 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={cycleRepeat}
                  aria-label="Cycle repeat mode"
                  className={`flex h-11 w-11 items-center justify-center rounded-md transition ${
                    repeatMode !== 'off' ? 'text-[#FF0033]' : 'text-[#AAAAAA] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {repeatMode === 'one' ? <Repeat1 className="h-5 w-5" /> : <Repeat className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {isYouTube && (
              <div className="mt-6 w-full max-w-xl">
                <YouTubeAccountCard compact />
              </div>
            )}
          </div>

          <div className="border-t border-white/10 pt-6 lg:col-span-5 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0">
            <div className="flex items-center gap-6 border-b border-white/10">
              {(
                [
                  {id: 'upNext', label: 'Queue'},
                  {id: 'equalizer', label: isYouTube ? 'Speed' : 'Equalizer & Speed'},
                  {id: 'details', label: 'Playback'},
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPlayerTab(tab.id)}
                  className={`relative whitespace-nowrap pb-3 text-sm font-medium transition ${
                    playerTab === tab.id ? 'text-white' : 'text-[#888888] hover:text-white'
                  }`}
                >
                  {tab.label}
                  {playerTab === tab.id && (
                    <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#FF0033]" />
                  )}
                </button>
              ))}
            </div>

            {playerTab === 'upNext' && (
              <div className="mt-4 max-h-[55vh] space-y-0.5 overflow-y-auto">
                {queue.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#888888]">Your queue is empty.</p>
                ) : (
                  queue.map((item, idx) => {
                    const active = idx === queueIndex;
                    return (
                      <div
                        key={`${getTrackKey(item)}_${idx}`}
                        onClick={() => playTrack(item, queue)}
                        className={`flex min-h-[56px] cursor-pointer items-center gap-3 border-b border-white/[0.06] px-2 py-2 transition ${
                          active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                        }`}
                      >
                        <Artwork
                          src={item.artworkUrl}
                          alt={item.title}
                          seed={item.id}
                          size="sm"
                          className="h-10 w-10 shrink-0 rounded-sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className={`truncate text-sm font-medium ${active ? 'text-[#FF2E57]' : 'text-white'}`}>
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-[#888888]">
                            {item.artist} · {formatDuration(item.duration)}
                          </p>
                        </div>
                        {!active && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeFromQueue(idx);
                            }}
                            aria-label="Remove from queue"
                            className="flex h-9 w-9 items-center justify-center rounded-md text-[#666666] hover:bg-white/10 hover:text-white"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {playerTab === 'equalizer' && (
              <div className="mt-5 space-y-6">
                {isYouTube ? (
                  <p className="text-xs text-[#AAAAAA]">
                    The official YouTube player does not expose audio to PulseLite’s equalizer. Speed and sleep timer
                    still apply. Equalizer remains available for local MP3s and Open Catalog.
                  </p>
                ) : (
                  <>
                    {!eqAvailable && (
                      <p className="text-xs text-amber-200/80">
                        Equalizer hardware filters are unavailable in this browser session. Speed control still applies.
                      </p>
                    )}
                    <div>
                      <p className="text-xs font-medium text-[#AAAAAA]">EQ Preset</p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {EQ_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => applyEqPreset(preset.id)}
                            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition ${
                              eqPreset === preset.id
                                ? 'bg-[#FF0033] text-white'
                                : 'bg-white/[0.06] text-[#CCCCCC] hover:bg-white/15 hover:text-white'
                            }`}
                          >
                            {preset.name}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-4 border-t border-white/10 pt-5">
                      {EQ_BANDS.map((band, idx) => (
                        <div key={band.freq} className="flex items-center gap-4">
                          <span className="w-14 shrink-0 font-mono text-xs tabular-nums text-[#AAAAAA]">
                            {band.label}
                          </span>
                          <input
                            type="range"
                            min={-12}
                            max={12}
                            step={0.5}
                            value={eqBands[idx]}
                            onChange={(e) => setEqBand(idx, Number(e.target.value))}
                            aria-label={`${band.label} gain`}
                            className="music-slider flex-1"
                            style={{
                              background: 'rgba(255,255,255,0.18)',
                              height: '4px',
                              borderRadius: '9999px',
                            }}
                          />
                          <span className="w-12 shrink-0 text-right font-mono text-xs tabular-nums text-white">
                            {eqBands[idx] > 0 ? `+${eqBands[idx]}` : eqBands[idx]} dB
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                <div className="border-t border-white/10 pt-5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-[#AAAAAA]">Playback Speed</p>
                    <span className="font-mono text-xs tabular-nums text-white">{playbackRate}x</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {SPEED_OPTIONS.map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setPlaybackRate(rate)}
                        className={`min-w-[48px] rounded-md px-2.5 py-1.5 font-mono text-xs tabular-nums transition ${
                          playbackRate === rate
                            ? 'bg-white text-black font-semibold'
                            : 'bg-white/[0.06] text-[#CCCCCC] hover:bg-white/15'
                        }`}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-white/10 pt-5">
                  <div className="flex items-center justify-between">
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#AAAAAA]">
                      <Timer className="h-3.5 w-3.5" />
                      <span>Sleep Timer</span>
                    </p>
                    {remainingSec !== null && (
                      <span className="font-mono text-xs tabular-nums text-[#FF2E57]">
                        {formatDuration(remainingSec)} left
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {SLEEP_TIMER_OPTIONS.map((opt) => (
                      <button
                        key={opt.minutes}
                        type="button"
                        onClick={() => setSleepTimer(opt.minutes)}
                        className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition ${
                          sleepTimerMinutes === opt.minutes
                            ? 'bg-white text-black'
                            : 'bg-white/[0.06] text-[#CCCCCC] hover:bg-white/15'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {playerTab === 'details' && (
              <div className="mt-5 space-y-5">
                {!isYouTube && (
                  <label className="flex cursor-pointer items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
                    <div>
                      <p className="text-sm font-medium text-white">Hide artwork</p>
                      <p className="mt-0.5 text-xs text-[#888888]">
                        Saves battery for local files and Open Catalog. YouTube always shows the official player.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={audioOnly}
                      onChange={(e) => setAudioOnly(e.target.checked)}
                      className="h-5 w-5 accent-[#FF0033]"
                    />
                  </label>
                )}

                <div className="space-y-2 border-b border-white/[0.08] pb-4 text-xs text-[#AAAAAA]">
                  <p>
                    Source: <span className="text-white">{formatSourceLabel(currentTrack.source)}</span>
                  </p>
                  <p>
                    Active Mode:{' '}
                    <span className="text-white">
                      {isYouTube ? 'Official YouTube IFrame Player' : 'Direct audio stream'}
                    </span>
                  </p>
                  <p>
                    Lock Screen Controls:{' '}
                    <span className="text-white">
                      {isYouTube
                        ? 'Best-effort only. YouTube embeds often cannot keep lock-screen, Siri, or AirPods controls.'
                        : 'Media Session enabled for local files and Open Catalog'}
                    </span>
                  </p>
                </div>

                {isYouTube && (
                  <p className="text-xs leading-relaxed text-[#888888]">
                    Keep this player visible while a YouTube track is playing. Background or lock-screen playback is
                    controlled by YouTube and the browser, not by extracting an audio stream.
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {currentTrack.externalUrl && (
                    <a
                      href={
                        isYouTube
                          ? `https://www.youtube.com/watch?v=${encodeURIComponent(currentTrack.id)}`
                          : currentTrack.externalUrl
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[#CCCCCC] transition hover:bg-white/10 hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open Original Page</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
