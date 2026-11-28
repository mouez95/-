import React, { useSyncExternalStore } from 'react';
import { FixtureItem } from '../types/football';
import { formatLiveMinute } from '../utils/footballHelpers';

// Single shared 1-second external clock store so only mounted live timers re-render
let currentNow = Date.now();
const listeners = new Set<() => void>();
let intervalId: number | null = null;

function subscribeClock(listener: () => void) {
  listeners.add(listener);
  if (intervalId === null) {
    currentNow = Date.now();
    intervalId = window.setInterval(() => {
      currentNow = Date.now();
      listeners.forEach((cb) => cb());
    }, 1000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
  };
}

function getClockSnapshot() {
  return currentNow;
}

export function useSharedSecondTick(): number {
  return useSyncExternalStore(subscribeClock, getClockSnapshot, getClockSnapshot);
}

interface LiveMinuteTextProps {
  fixture: FixtureItem;
  anchorMs: number;
  className?: string;
}

export const LiveMinuteText: React.FC<LiveMinuteTextProps> = React.memo(
  ({ fixture, anchorMs, className = '' }) => {
    const now = useSharedSecondTick();
    const extraSeconds =
      fixture.phase === 'live'
        ? Math.max(0, Math.floor((now - anchorMs) / 1000))
        : 0;
    return (
      <span className={className}>{formatLiveMinute(fixture, extraSeconds)}</span>
    );
  }
);

interface CacheCountdownTextProps {
  expiresAt: number;
}

export const CacheCountdownText: React.FC<CacheCountdownTextProps> = React.memo(
  ({ expiresAt }) => {
    const now = useSharedSecondTick();
    const remaining = Math.max(0, Math.ceil((expiresAt - now) / 1000));
    return (
      <span className="font-mono text-slate-300 tabular-nums shrink-0">
        ذاكرة الخادم: {remaining} ث متبقية
      </span>
    );
  }
);
