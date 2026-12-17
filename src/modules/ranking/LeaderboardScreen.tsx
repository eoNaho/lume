import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Switch, TextInput, View } from 'react-native';
import { useNav } from '@/core/routes';
import { useT } from '@/core/i18n';
import { useServer } from '@/data/server/session';
import { useServerQuery } from '@/data/server/useQuery';
import { docStore } from '@/data/docStore';
import { createOfflineFeedCache } from '@/data/discover/offlineCache';
import type { RecommendedBook } from '@/data/discover/types';
import { useBooks } from '@/domain/books';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Reveal, Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { Avatar } from './Avatar';
import { deleteFeedPost, fetchFeed, fetchFeedPreferences, fetchLeaderboard, formatMinutes, publishFeedPost, saveFeedPreferences, type FeedPreferences, type Period } from './api';

declare module '@/core/routes' {
  interface RouteMap {
    Leaderboard: Record<string, never>;
  }
}

const PERIODS: Period[] = ['week', 'month', 'year', 'all'];

/** Placar entre os perfis do servidor e atividade recente (livros terminados). */
export function LeaderboardScreen() {
  const nav = useNav();
  const t = useT();
  const { c, accent } = useTheme();
  const token = useServer((s) => s.token);
  const books = useBooks();
  const [recommendations, setRecommendations] = useState<RecommendedBook[]>([]);
  useEffect(() => {
    let active = true;
    void createOfflineFeedCache(docStore, 0).readLatest().then((items) => { if (active) setRecommendations(items.slice(0, 3)); });
    return () => { active = false; };
  }, []);
  const recentBooks = [...books].filter((book) => book.lastReadAt).sort((a, b) => (b.lastReadAt ?? 0) - (a.lastReadAt ?? 0)).slice(0, 3);
  const [pi, setPi] = useState(0);
  const [filter, setFilter] = useState('all');
  const [postType, setPostType] = useState<'book_added' | 'review' | 'goal'>('book_added');
  const [selectedBook, setSelectedBook] = useState<string | null>(null);
  const [goalText, setGoalText] = useState('');
  const [busy, setBusy] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const period = PERIODS[pi];
  const ago = (at: number) => {
    const days = Math.floor((Date.now() - at) / 86_400_000);
    return days <= 0 ? t('ranking.ago.today') : days === 1 ? t('ranking.ago.yesterday') : t('ranking.ago.days', { n: days });
  };

  const board = useServerQuery(() => fetchLeaderboard(period), [period]);
  const feed = useServerQuery(fetchFeed, []);
  const actionKey = (type: string) => type === 'book_finished' ? 'ranking.action.book_finished' : type === 'book_added' ? 'ranking.action.book_added' : type === 'review' ? 'ranking.action.review' : type === 'goal' ? 'ranking.action.goal' : 'ranking.action.other';
  const privacy = useServerQuery(fetchFeedPreferences, []);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true); setPostError(null);
    try { await action(); await Promise.all([feed.reload(), privacy.reload()]); }
    catch (error) { setPostError(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  };
  const refresh = () => {
    void board.reload();
    void feed.reload();
  };

  return (
    <Screen
      glow="right"
      contentStyle={{ gap: 12 }}
      refreshControl={<RefreshControl refreshing={board.loading} onRefresh={refresh} tintColor={accent} />}
    >
      <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="arrowLeft" label={t('common.back')} onPress={() => nav.goBack()} />
        <Text variant="display" size={38}>{t('ranking.feedTitle')}</Text>
      </Reveal>

      <Text variant="label" color="faint">{t('ranking.personal')}</Text>
      {recentBooks.length ? recentBooks.map((book) => (
        <PressableScale key={book.id} accessibilityLabel={book.title} onPress={() => nav.navigate('BookDetail', { bookId: book.id })} style={{ padding: 14, borderRadius: 16, backgroundColor: c.surface2 }}>
          <Text variant="body" weight={700} numberOfLines={2}>{book.title}</Text>
          <Text variant="small" color="dim" numberOfLines={1}>{book.author} · {ago(book.lastReadAt!)}</Text>
        </PressableScale>
      )) : <Text variant="small" color="dim">{t('ranking.personalEmpty')}</Text>}
      <Text variant="label" color="faint" style={{ marginTop: 8 }}>{t('ranking.recommendations')}</Text>
      {recommendations.length ? recommendations.map((book) => (
        <View key={book.id} style={{ padding: 14, borderRadius: 16, backgroundColor: c.surface2 }}>
          <Text variant="body" weight={700} numberOfLines={2}>{book.title}</Text>
          <Text variant="small" color="dim" numberOfLines={1}>{book.author}</Text>
        </View>
      )) : <Text variant="small" color="dim">{t('ranking.recommendationsEmpty')}</Text>}
      {!token ? (
        <Text variant="body" color="dim">{t('ranking.loginHint')}</Text>
      ) : (
        <>
          <Reveal i={1}>
            <Text variant="label" color="faint">{t('ranking.title')}</Text>
            <Segmented options={PERIODS.map((p) => t(`ranking.period.${p}`))} index={pi} onChange={setPi} width={320} />
          </Reveal>

          {board.error ? <Text variant="small" color="accent">{board.error}</Text> : null}

          <View style={{ gap: 8 }}>
            {(board.data?.entries ?? []).map((e, i) => (
              <Reveal key={e.userId} i={2 + i}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderRadius: 20,
                    backgroundColor: c.surface2,
                    borderWidth: e.me ? 1.5 : 0,
                    borderColor: accent,
                  }}
                >
                  <Text variant="title" size={22} color={e.rank === 1 ? 'accent' : 'dim'} style={{ width: 28, textAlign: 'center' }}>
                    {e.rank}
                  </Text>
                  <Avatar name={e.displayName} color={e.avatarColor} />
                  <View style={{ flex: 1 }}>
                    <Text variant="body" weight={700}>{e.displayName}{e.me ? t('ranking.youSuffix') : ''}</Text>
                    <Text variant="caption" color="dim">
                      {t('ranking.entryMeta', { days: e.activeDays, streak: e.streak })}
                    </Text>
                  </View>
                  <Text variant="title" size={16}>{formatMinutes(e.minutes)}</Text>
                </View>
              </Reveal>
            ))}
            {board.data && board.data.entries.length === 0 ? <Text variant="small" color="dim">{t('ranking.emptyBoard')}</Text> : null}
          </View>

          <Text variant="label" color="faint" style={{ marginTop: 12 }}>{t('ranking.recent')}</Text>
          <Text variant="small" color="dim">{t('ranking.privacyHint')}</Text>
          {privacy.error ? <Text variant="small" color="accent">{privacy.error}</Text> : null}
          {privacy.data ? (['books', 'reviews', 'goals'] as const).map((key) => (
            <View key={key} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
              <Text variant="small" style={{ flex: 1 }}>{t(`ranking.privacy.${key}`)}</Text>
              <Switch accessibilityLabel={t(`ranking.privacy.${key}`)} disabled={busy} value={privacy.data!.preferences[key]} onValueChange={(value) => void run(() => saveFeedPreferences({ ...privacy.data!.preferences, [key]: value } as FeedPreferences))} />
            </View>
          )) : null}
          <Text variant="small" color="dim">{t('ranking.publishHint')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {(['book_added', 'review', 'goal'] as const).map((type) => <Button key={type} label={t(`ranking.type.${type}`)} selected={postType === type} variant={postType === type ? 'light' : 'surface'} onPress={() => { setPostType(type); setSelectedBook(null); }} />)}
          </ScrollView>
          {postType === 'goal' ? <TextInput value={goalText} onChangeText={setGoalText} maxLength={280} multiline placeholder={t('ranking.goalPlaceholder')} placeholderTextColor={c.faint} accessibilityLabel={t('ranking.goalPlaceholder')} style={{ minHeight: 60, color: c.text, backgroundColor: c.surface2, borderRadius: 12, padding: 12 }} /> : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {books.filter((book) => postType !== 'review' || Boolean(book.review?.trim())).map((book) => <Button key={book.id} label={book.title} selected={selectedBook === book.id} variant={selectedBook === book.id ? 'light' : 'surface'} onPress={() => setSelectedBook(book.id)} />)}
            </ScrollView>
          )}
          <Button label={t('ranking.publish')} variant="accent" onPress={busy || (postType === 'goal' ? !goalText.trim() : !selectedBook) ? undefined : () => void run(async () => {
            const book = books.find((item) => item.id === selectedBook);
            if (postType === 'goal') await publishFeedPost({ type: postType, text: goalText.trim() });
            else if (book) await publishFeedPost({ type: postType, title: book.title.slice(0, 120), author: book.author.slice(0, 80), ...(postType === 'review' ? { text: book.review?.trim() } : {}) });
            setGoalText(''); setSelectedBook(null);
          })} />
          {postError ? <Text variant="small" color="accent">{postError}</Text> : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {(['all', 'book_finished', 'book_added', 'review', 'goal'] as const).map((type) => <Button key={type} label={t(`ranking.type.${type}`)} selected={filter === type} variant={filter === type ? 'light' : 'surface'} onPress={() => setFilter(type)} />)}
          </ScrollView>
          {feed.error ? <Text variant="small" color="accent">{feed.error}</Text> : null}
          <View style={{ gap: 8 }}>
            {(feed.data?.items ?? []).filter((item) => filter === 'all' || item.type === filter).map((it) => (
              <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 20, backgroundColor: c.surface2 }}>
                <Avatar name={it.user.displayName} color={it.user.avatarColor} size={34} />
                <View style={{ flex: 1 }}>
                  <Text variant="small">
                    <Text variant="small" weight={700}>{it.user.me ? t('ranking.you') : it.user.displayName}</Text> {t(actionKey(it.type))}{' '}
                    <Text variant="small" weight={700}>{it.payload.title ?? (it.type === 'book_finished' ? t('ranking.aBook') : '')}</Text>
                  </Text>
                  {it.payload.text ? <Text variant="small">{it.payload.text}</Text> : null}
                  <Text variant="caption" color="dim">{ago(it.at)}</Text>
                  {it.user.me && it.type !== 'book_finished' ? <Button label={t('ranking.removePost')} variant="ghost" size="sm" onPress={busy ? undefined : () => void run(() => deleteFeedPost(it.id))} /> : null}
                </View>
              </View>
            ))}
            {feed.data && !feed.data.items.some((item) => filter === 'all' || item.type === filter) ? <Text variant="small" color="dim">{t('ranking.emptyFeed')}</Text> : null}
          </View>
        </>
      )}
    </Screen>
  );
}
