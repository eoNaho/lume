import { View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useServerQuery } from '@/data/server/useQuery';
import { useServer } from '@/data/server/session';
import { useTheme } from '@/theme/useTheme';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { Avatar } from './Avatar';
import { fetchLeaderboard, formatMinutes } from './api';

/** Encaixado em `home.body`: top da semana. Só aparece com login e pelo menos dois perfis. */
export function HomeRanking() {
  const t = useT();
  const { c } = useTheme();
  const nav = useNav();
  const token = useServer((s) => s.token);
  const q = useServerQuery(() => fetchLeaderboard('week'), []);
  const entries = q.data?.entries ?? [];
  const me = entries.find((e) => e.me);

  return (
    <Reveal i={4}>
      <PressableScale
        accessibilityLabel={t('ranking.openA11y')}
        onPress={() => nav.navigate('Leaderboard', {})}
        style={{ backgroundColor: c.surface2, borderRadius: 24, padding: 16, gap: 12 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="trophy" size={18} color={c.dim} />
            <Text variant="title" size={17}>{t('ranking.feedTitle')}</Text>
          </View>
          {me ? <Text variant="small" color="dim">{t('ranking.youRank', { rank: me.rank })}</Text> : null}
        </View>
        {!token || entries.length === 0 ? <Text variant="small" color="dim">{t('ranking.feedHint')}</Text> : null}
        {entries.slice(0, 3).map((e) => (
          <View key={e.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text variant="small" color="dim" style={{ width: 16 }}>{e.rank}</Text>
            <Avatar name={e.displayName} color={e.avatarColor} size={28} />
            <Text variant="small" weight={e.me ? 800 : 600} style={{ flex: 1 }}>{e.displayName}</Text>
            <Text variant="small" color="dim">{formatMinutes(e.minutes)}</Text>
          </View>
        ))}
      </PressableScale>
    </Reveal>
  );
}
