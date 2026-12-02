import { Image, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useT } from '@/core/i18n';
import type { RecommendedBook } from '@/data/discover/types';
import { useTheme } from '@/theme/useTheme';
import { Cover } from '@/ui/Cover';
import { PressableScale } from '@/ui/Pressable';
import { Text } from '@/ui/Text';
import { rise, stagger } from '@/ui/motion';

export function RecommendationCard({
  item,
  index,
  onPress,
}: {
  item: RecommendedBook;
  index: number;
  onPress: () => void;
}) {
  const t = useT();
  const { c, accent } = useTheme();
  return (
    <Animated.View entering={index < 6 ? rise(60 + stagger(index, 35, 6)) : undefined}>
      <PressableScale
        pressedScale={0.98}
        accessibilityLabel={`${item.title}, ${item.author}. ${item.reason}`}
        onPress={onPress}
        style={{ width: 112 }}
      >
        <View style={{ width: 112, height: 168 }}>
          {item.coverUrl ? (
            <Image
              source={
                item.coverHeaders
                  ? { uri: item.coverUrl, headers: item.coverHeaders }
                  : { uri: item.coverUrl }
              }
              resizeMode="cover"
              style={{
                width: 112,
                height: 168,
                borderRadius: 8,
                backgroundColor: c.surface2,
                borderWidth: 1,
                borderColor: c.border,
              }}
            />
          ) : (
            <Cover
              cover={{ bg: '#172431', fg: '#EAE3D7', shape: 'arch' }}
              title={item.title}
              author={item.author}
              width={112}
            />
          )}
          {item.source === 'server' ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 6,
                left: 6,
                paddingHorizontal: 7,
                paddingVertical: 3,
                borderRadius: 999,
                backgroundColor: accent,
              }}
            >
              <Text variant="caption" weight={700} size={10} color="onAccent">
                {t('explore.rec.onServerBadge')}
              </Text>
            </View>
          ) : null}
        </View>
        <Text variant="body" weight={700} size={13} style={{ marginTop: 8 }} numberOfLines={1}>
          {item.title}
        </Text>
        <Text variant="small" color="dim" numberOfLines={1}>
          {item.author}
        </Text>
        <Text variant="caption" color="faint" numberOfLines={1} style={{ marginTop: 1 }}>
          {item.rating
            ? `★ ${item.rating.toFixed(1)}${item.year ? ` · ${item.year}` : ''}`
            : item.year
              ? `${item.genre} · ${item.year}`
              : item.genre}
        </Text>
      </PressableScale>
    </Animated.View>
  );
}
