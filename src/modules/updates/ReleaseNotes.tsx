import { View } from 'react-native';
import { Text } from '@/ui/Text';

function inlineMarkdown(line: string) {
  return line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <Text key={index} variant="small" color="dim" weight={700}>{part.slice(2, -2)}</Text>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <Text key={index} variant="small" color="dim" weight={600}>{part.slice(1, -1)}</Text>;
    }
    return part;
  });
}

/** Renderiza o subconjunto Markdown usado nas notas de release: títulos, listas e ênfase. */
export function ReleaseNotes({ markdown }: { markdown: string }) {
  const lines = markdown.replace(/\r/g, '').split('\n');
  return (
    <View style={{ gap: 7 }}>
      {lines.map((line, index) => {
        const value = line.trim();
        if (!value || value === '---') return null;
        const heading = /^(#{1,6})\s+(.+)$/.exec(value);
        if (heading) {
          if (heading[1].length === 2 && heading[2].startsWith('Lume ')) return null;
          return (
            <Text key={index} variant="small" weight={700} style={{ marginTop: 5 }}>
              {heading[2]}
            </Text>
          );
        }
        const bullet = /^[-*]\s+(.+)$/.exec(value);
        if (bullet) {
          return (
            <View key={index} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
              <Text variant="small" color="faint">•</Text>
              <Text variant="small" color="dim" style={{ flex: 1 }}>{inlineMarkdown(bullet[1])}</Text>
            </View>
          );
        }
        return <Text key={index} variant="small" color="dim">{inlineMarkdown(value)}</Text>;
      })}
    </View>
  );
}
