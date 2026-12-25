import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {usePlayer} from '../contexts/PlayerContext';
import {loadYouTubeIframeApi, type YouTubePlayerInstance} from '../lib/youtubeIframeApi';

const PLAYER_HOST_ID = 'pulselite-official-youtube-player';

export const YouTubePlayerHost: React.FC = () => {
  const {
    currentTrack,
    nowPlayingOpen,
    bindYouTubePlayer,
    notifyYouTubeReady,
    notifyYouTubeState,
    notifyYouTubeError,
    notifyYouTubeTime,
  } = usePlayer();

  const playerRef = useRef<YouTubePlayerInstance | null>(null);
  const creatingRef = useRef(false);
  const [container] = useState(() => {
    const el = document.createElement('div');
    el.className = 'h-full w-full overflow-hidden bg-black';
    el.setAttribute('aria-label', 'Official YouTube player');
    return el;
  });
  const isYouTube = currentTrack?.source === 'youtube';

  useLayoutEffect(() => {
    if (!isYouTube) {
      container.remove();
      return;
    }
    const slotId = nowPlayingOpen ? 'yt-slot-expanded' : 'yt-slot-mini';
    const slot = document.getElementById(slotId);
    if (slot && container.parentElement !== slot) {
      slot.appendChild(container);
    }
  }, [container, currentTrack?.id, isYouTube, nowPlayingOpen]);

  useEffect(() => {
    void loadYouTubeIframeApi().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!isYouTube) {
      bindYouTubePlayer(null);
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown errors
      }
      playerRef.current = null;
      creatingRef.current = false;
      return;
    }

    let cancelled = false;
    const mountPlayer = async () => {
      if (playerRef.current || creatingRef.current) return;
      const host = container.querySelector(`#${PLAYER_HOST_ID}`);
      if (!host) return;
      creatingRef.current = true;
      try {
        const YT = await loadYouTubeIframeApi();
        if (cancelled || playerRef.current) return;
        const player = new YT.Player(host as HTMLElement, {
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 1,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
            widget_referrer: window.location.origin,
          },
          events: {
            onReady: (event) => {
              playerRef.current = event.target;
              bindYouTubePlayer(event.target);
              notifyYouTubeReady();
              try {
                event.target.playVideo();
              } catch {
                // Browser autoplay rules may require a tap on Play
              }
            },
            onStateChange: (event) => notifyYouTubeState(event.data),
            onError: (event) => notifyYouTubeError(event.data),
          },
        });
        playerRef.current = player;
      } catch {
        notifyYouTubeError(5);
      } finally {
        creatingRef.current = false;
      }
    };

    const timer = window.setTimeout(() => {
      void mountPlayer();
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bindYouTubePlayer, container, isYouTube, notifyYouTubeError, notifyYouTubeReady, notifyYouTubeState]);

  useEffect(() => {
    if (!isYouTube) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      try {
        notifyYouTubeTime(player.getCurrentTime() || 0, player.getDuration() || 0);
      } catch {
        // Ignore polling errors while the official player reloads
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [isYouTube, notifyYouTubeTime]);

  useEffect(() => {
    return () => {
      bindYouTubePlayer(null);
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown errors
      }
      playerRef.current = null;
      container.remove();
    };
  }, [bindYouTubePlayer, container]);

  if (!isYouTube) return null;

  return createPortal(<div id={PLAYER_HOST_ID} className="yt-official-player h-full w-full" />, container);
};
