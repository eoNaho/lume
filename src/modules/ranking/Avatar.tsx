import { View } from 'react-native';
import { Text } from '@/ui/Text';

export function Avatar({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <Text variant="body" weight={800} color="onAccent" size={size * 0.42}>
        {(name.trim()[0] ?? '?').toUpperCase()}
      </Text>
    </View>
  );
}
