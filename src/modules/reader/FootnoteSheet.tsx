import { useT } from '@/core/i18n';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

export function FootnoteSheet({ label, text, onClose }: { label?: string; text: string; onClose: () => void }) {
  const t = useT();
  return (
    <Sheet open onClose={onClose} title={label?.trim() || t('reader.footnote.title')}>
      <Text variant="small">{text}</Text>
    </Sheet>
  );
}
