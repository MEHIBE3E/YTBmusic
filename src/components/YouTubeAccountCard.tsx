import {ExternalLink} from 'lucide-react';
import React from 'react';
import {YOUTUBE_PREMIUM_URL, YOUTUBE_SIGN_IN_URL} from '../lib/musicApi';

export const YouTubeAccountCard: React.FC<{compact?: boolean}> = ({compact = false}) => {
  return (
    <section className={`border border-white/10 bg-[#0C0C0C] ${compact ? 'p-4' : 'p-5'}`}>
      <h2 className="font-display text-base font-semibold text-white">YouTube sign-in and Premium</h2>
      <p className="mt-1.5 text-xs leading-relaxed text-[#AAAAAA]">
        Playback uses the official YouTube player. Ads, region availability, account login, and YouTube Premium are
        handled by YouTube. PulseLite does not skip ads or change those requirements.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a
          href={YOUTUBE_SIGN_IN_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-white px-4 text-xs font-medium text-black transition hover:bg-white/90"
        >
          <span>Sign in on YouTube</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
        <a
          href={YOUTUBE_PREMIUM_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-white/15 px-4 text-xs font-medium text-white transition hover:bg-white/10"
        >
          <span>YouTube Premium</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-[#777777]">
        After signing in on YouTube, return here. If the browser still shows ads in the embed, YouTube is applying its
        own cookie and account rules.
      </p>
    </section>
  );
};
