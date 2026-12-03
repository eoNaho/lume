import { dayKey } from '@/core/date';
import { api } from '@/data/server/api';

export type Period = 'week' | 'month' | 'year' | 'all';

export interface Entry {
  rank: number;
  userId: string;
  displayName: string;
  username: string;
  avatarColor: string;
  minutes: number;
  pages: number;
  activeDays: number;
  streak: number;
  me: boolean;
}

export interface FeedItem {
  id: number;
  type: string;
  at: number;
  payload: { title?: string; author?: string; text?: string };
  user: { id: string; displayName: string; avatarColor: string; me: boolean };
}

/** O servidor não adivinha fuso: o app manda o dia local dele. */
export const fetchLeaderboard = (period: Period) =>
  api<{ entries: Entry[] }>('/v1/leaderboard', { query: { period, today: dayKey() } });

export const fetchFeed = () => api<{ items: FeedItem[] }>('/v1/feed', { query: { limit: 100, types: 'all' } });

export type FeedPreferences = { books: boolean; reviews: boolean; goals: boolean };
export const fetchFeedPreferences = () => api<{ preferences: FeedPreferences }>('/v1/feed/preferences');
export const saveFeedPreferences = (preferences: FeedPreferences) => api<{ preferences: FeedPreferences }>('/v1/feed/preferences', { method: 'PATCH', body: preferences });
export const publishFeedPost = (body: { type: 'book_added' | 'review' | 'goal'; title?: string; author?: string; text?: string }) => api('/v1/feed/posts', { body });
export const deleteFeedPost = (id: number) => api(`/v1/feed/posts/${id}`, { method: 'DELETE' });

export function formatMinutes(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
