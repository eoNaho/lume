import { ScrollView, View } from 'react-native';
import { useT } from '@/core/i18n';
import { restoreDismissedRecommendation, type DismissedRecommendation } from '@/domain/actions';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

export function DismissedSheet({ open, items, onClose, onRestored }: {
  open: boolean;
  items: readonly DismissedRecommendation[];
  onClose: () => void;
  onRestored: () => void;
}) {
  const t = useT();
  const { c } = useTheme();
  return (
    <Sheet open={open} title={t('explore.discover.dismissedSheetTitle')} onClose={onClose}>
      <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
        {items.length === 0 ? <Text variant="small" color="dim">{t('explore.discover.dismissedEmpty')}</Text> : items.map((item) => (
          <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border }}>
            <View style={{ flex: 1 }}>
              <Text variant="body" weight={700} size={14} numberOfLines={1}>{item.title}</Text>
              <Text variant="caption" color="dim" numberOfLines={1}>{item.author}</Text>
            </View>
            <Button label={t('explore.discover.restoreButton')} size="sm" variant="light" onPress={() => {
              void restoreDismissedRecommendation(item.id).then(() => {
                toast.show(t('explore.discover.restoredToast', { title: item.title }));
                onRestored();
              });
            }} />
          </View>
        ))}
      </ScrollView>
    </Sheet>
  );
}
