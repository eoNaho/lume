import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

export function FootnoteSheet({ label, text, onClose }: { label?: string; text: string; onClose: () => void }) {
  return (
    <Sheet open onClose={onClose} title={label?.trim() || 'Nota'}>
      <Text variant="small">{text}</Text>
    </Sheet>
  );
}
