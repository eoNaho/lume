import { Image, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEffect } from 'react';
import { useT } from '@/core/i18n';
import { MINI_PLAYER_SPACE, useTabChrome } from '@/core/tabChrome';
import { useNav } from '@/core/routes';
import { useTheme } from '@/theme/useTheme';
import { IconButton } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { edgePad, FLOAT_MARGIN } from '@/ui/layout';
import { Text } from '@/ui/Text';
import { closePlayer, togglePlay, usePlayer } from './player';

/** Encaixado em `tabs.above`: o audiolivro tocando, logo acima da barra de abas. Toque abre o player. */
export function MiniPlayer({ bottom }: { bottom: number }) {
  const t = useT();
  const nav = useNav();
  const { c, accent } = useTheme();
  const insets = useSafeAreaInsets();
  const s = usePlayer();
  const setExtra = useTabChrome((state) => state.setExtra);
  useEffect(() => {
    if (!s.bookId) {
      setExtra(0);
      return;
    }
    setExtra(MINI_PLAYER_SPACE);
    return () => setExtra(0);
  }, [s.bookId, setExtra]);
  if (!s.bookId) return null;
  const total = s.total ?? s.duration;
  const ratio = total > 0 ? Math.min(1, (s.total !== undefined ? s.global : s.position) / total) : 0;

  return (
    <View
      style={{
        position: 'absolute',
        left: edgePad(insets.left, FLOAT_MARGIN),
        right: edgePad(insets.right, FLOAT_MARGIN),
        bottom,
        borderRadius: 24,
        backgroundColor: c.surface2,
        borderWidth: 1,
        borderColor: c.border,
        overflow: 'hidden',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 8, paddingRight: 4, minHeight: 56 }}>
        <PressableScale
          accessibilityLabel={t('audiobook.mini', { title: s.title })}
          onPress={() => nav.navigate('AudioPlayer', { bookId: s.bookId! })}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}
        >
          {s.thumb ? (
            <Image source={{ uri: s.thumb }} style={{ width: 36, height: 36, borderRadius: 8 }} accessibilityIgnoresInvertColors />
          ) : (
            <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: c.surface3 }} />
          )}
          <View style={{ flex: 1 }}>
            <Text variant="small" weight={700} numberOfLines={1}>{s.title}</Text>
            {s.chapters[s.chapter] ? <Text variant="caption" color="dim" numberOfLines={1}>{s.chapters[s.chapter].title}</Text> : s.author ? <Text variant="caption" color="dim" numberOfLines={1}>{s.author}</Text> : null}
          </View>
        </PressableScale>
        <IconButton icon={s.playing ? 'pause' : 'play'} label={t(s.playing ? 'audiobook.pause' : 'audiobook.play')} tone="ghost" onPress={togglePlay} />
        {!s.playing ? <IconButton icon="close" label={t('audiobook.close')} tone="ghost" onPress={() => void closePlayer()} /> : null}
      </View>
      <View style={{ height: 2, backgroundColor: c.surface3 }}>
        <View style={{ height: 2, width: `${ratio * 100}%`, backgroundColor: accent }} />
      </View>
    </View>
  );
}
