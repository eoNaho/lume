import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Button } from './Button';
import { Text } from './Text';

interface Props {
  /** Frase principal: o que está vazio e, se couber, o que fazer. */
  body: string;
  title?: string;
  action?: { label: string; onPress: () => void };
  style?: StyleProp<ViewStyle>;
}

/** Estado vazio no mesmo padrão em todas as telas: texto centralizado e, se houver saída, um botão. */
export function EmptyState({ body, title, action, style }: Props) {
  return (
    <View accessibilityRole="summary" style={[{ alignItems: 'center', gap: 8, marginVertical: 48, paddingHorizontal: 12 }, style]}>
      {title ? <Text variant="title" align="center">{title}</Text> : null}
      <Text variant="body" color="dim" align="center">{body}</Text>
      {action ? <Button label={action.label} size="sm" style={{ marginTop: 8 }} onPress={action.onPress} /> : null}
    </View>
  );
}
