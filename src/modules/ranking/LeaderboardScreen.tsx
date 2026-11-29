import { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { useNav } from '@/core/routes';
import { useServer } from '@/data/server/session';
import { useServerQuery } from '@/data/server/useQuery';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from '@/ui/Button';
import { Reveal, Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/Text';
import { Avatar } from './Avatar';
import { fetchFeed, fetchLeaderboard, formatMinutes, type Period } from './api';

declare module '@/core/routes' {
  interface RouteMap {
    Leaderboard: Record<string, never>;
  }
}

const PERIODS: { id: Period; label: string }[] = [
  { id: 'week', label: '7 dias' },
  { id: 'month', label: 'Mês' },
  { id: 'year', label: 'Ano' },
  { id: 'all', label: 'Tudo' },
];

const ago = (at: number) => {
  const d = Math.floor((Date.now() - at) / 86_400_000);
  return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias`;
};

/** Placar entre os perfis do servidor e atividade recente (livros terminados). */
export function LeaderboardScreen() {
  const nav = useNav();
  const { c, accent } = useTheme();
  const token = useServer((s) => s.token);
  const [pi, setPi] = useState(0);
  const period = PERIODS[pi].id;

  const board = useServerQuery(() => fetchLeaderboard(period), [period]);
  const feed = useServerQuery(fetchFeed, []);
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
        <IconButton icon="arrowLeft" label="Voltar" onPress={() => nav.goBack()} />
        <Text variant="display" size={38}>Placar</Text>
      </Reveal>

      {!token ? (
        <Text variant="body" color="dim">Entre em Ajustes para ver o placar com os outros perfis do seu servidor.</Text>
      ) : (
        <>
          <Reveal i={1}>
            <Segmented options={PERIODS.map((p) => p.label)} index={pi} onChange={setPi} width={320} />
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
                    <Text variant="body" weight={700}>{e.displayName}{e.me ? ' (você)' : ''}</Text>
                    <Text variant="caption" color="dim">
                      {e.activeDays} {e.activeDays === 1 ? 'dia' : 'dias'} lendo · sequência {e.streak}
                    </Text>
                  </View>
                  <Text variant="title" size={16}>{formatMinutes(e.minutes)}</Text>
                </View>
              </Reveal>
            ))}
            {board.data && board.data.entries.length === 0 ? <Text variant="small" color="dim">Ninguém no placar ainda.</Text> : null}
          </View>

          <Text variant="label" color="faint" style={{ marginTop: 12 }}>Atividade recente</Text>
          <View style={{ gap: 8 }}>
            {(feed.data?.items ?? []).map((it) => (
              <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 20, backgroundColor: c.surface2 }}>
                <Avatar name={it.user.displayName} color={it.user.avatarColor} size={34} />
                <View style={{ flex: 1 }}>
                  <Text variant="small">
                    <Text variant="small" weight={700}>{it.user.me ? 'Você' : it.user.displayName}</Text> terminou{' '}
                    <Text variant="small" weight={700}>{it.payload.title ?? 'um livro'}</Text>
                  </Text>
                  <Text variant="caption" color="dim">{ago(it.at)}</Text>
                </View>
              </View>
            ))}
            {feed.data && feed.data.items.length === 0 ? <Text variant="small" color="dim">Quando alguém terminar um livro, aparece aqui.</Text> : null}
          </View>
        </>
      )}
    </Screen>
  );
}
