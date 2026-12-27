/**
 * Vision — Realtime & Visibility Sync Service
 * Author: saulgabriel
 *
 * Subscribes to Supabase Realtime (`postgres_changes`) on `vision_goals` and
 * `financial_transactions`, plus refetches automatically when the tab/app
 * returns to the foreground (`visibilitychange`).
 */

import { requireSupabase } from '../lib/supabase';

export type SyncStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline';

export interface RealtimeSyncOptions {
  userId: string;
  onChange: () => void;
  onStatusChange?: (status: SyncStatus) => void;
}

export function subscribeToUserDataSync({
  userId,
  onChange,
  onStatusChange,
}: RealtimeSyncOptions): () => void {
  const client = requireSupabase();
  onStatusChange?.('connecting');

  // Debounce burst changes (e.g. surplus distribution inserting multiple rows)
  let timer: number | null = null;
  const scheduleChange = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
    timer = window.setTimeout(() => {
      timer = null;
      onChange();
    }, 180);
  };

  const channel = client
    .channel(`vision-sync-${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'vision_goals',
        filter: `user_id=eq.${userId}`,
      },
      scheduleChange,
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'financial_transactions',
        filter: `user_id=eq.${userId}`,
      },
      scheduleChange,
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        onStatusChange?.('connected');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        onStatusChange?.('reconnecting');
      } else if (status === 'CLOSED') {
        onStatusChange?.('offline');
      }
    });

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      scheduleChange();
    }
  };

  const handleOnline = () => {
    scheduleChange();
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('online', handleOnline);

  return () => {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('online', handleOnline);
    void client.removeChannel(channel);
  };
}
