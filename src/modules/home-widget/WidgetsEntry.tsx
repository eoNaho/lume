import { Platform, View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useTheme } from '@/theme/useTheme';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Entrada em Ajustes para explorar e fixar os 7 widgets Android na tela inicial. */
export function WidgetsEntry() {
  const nav = useNav();
  const t = useT();
  const { c, accent } = useTheme();

  if (Platform.OS !== 'android') return null;

  return (
    <Reveal i={6} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">{t('widget.section')}</Text>
      <PressableScale
        accessibilityLabel={t('widget.galleryTitle')}
        onPress={() => nav.navigate('Widgets', {})}
        style={{
          minHeight: 68,
          borderRadius: 20,
          padding: 16,
          backgroundColor: c.surface2,
          borderWidth: 1,
          borderColor: c.border,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: c.surface3,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="shelf" size={20} color={accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="body" weight={800}>{t('widget.galleryTitle')}</Text>
          <Text variant="small" color="dim">{t('widget.gallerySubtitle')}</Text>
        </View>
        <View style={{ transform: [{ rotate: '180deg' }] }}>
          <Icon name="back" size={18} color={c.dim} />
        </View>
      </PressableScale>
    </Reveal>
  );
}
