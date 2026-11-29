import { memo } from 'react';
import { Image, View } from 'react-native';
import type { CoverSpec } from '@/domain/types';
import { usePrefs } from '@/core/prefs';
import { fonts } from '@/theme/tokens';
import type { CoverEffect } from '@/theme/fx';
import { CoverFx } from './CoverFx';
import { Text } from './Text';

interface CoverProps {
  cover: CoverSpec;
  title: string;
  author: string;
  width: number;
  /** Capa de verdade (data URI pequena), quando o livro tem. */
  thumb?: string;
  /** Força um efeito (ex.: pré-visualização em Ajustes). Padrão: o escolhido pelo usuário. */
  effect?: CoverEffect;
}

/**
 * Capa gerada por código: cor de fundo, uma forma e a tipografia. Serve de capa provisória
 * até o livro ter imagem própria (EPUB traz a capa dentro do arquivo).
 */
export const Cover = memo(function Cover({ cover, title, author, width, thumb, effect }: CoverProps) {
  const userEffect = usePrefs((s) => s.prefs.coverEffect);
  const fx = effect ?? userEffect;
  const height = Math.round(width * 1.5);
  const radius = Math.max(6, Math.round(width * 0.07));
  if (thumb) {
    return (
      <View style={{ width, height }}>
        <Image
          accessible
          accessibilityLabel={`Capa de ${title}, de ${author}`}
          source={{ uri: thumb }}
          resizeMode="cover"
          style={{ width, height, borderRadius: radius, backgroundColor: cover.bg, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)' }}
        />
        <CoverFx effect={fx} seed={`${title}|${author}`} width={width} height={height} radius={radius} />
      </View>
    );
  }
  const pad = Math.round(width * 0.11);
  const shape =
    cover.shape === 'arch'
      ? { height: Math.round(height * 0.3), marginHorizontal: Math.round(width * 0.08), borderTopLeftRadius: 999, borderTopRightRadius: 999 }
      : cover.shape === 'dot'
        ? { width: Math.round(width * 0.45), height: Math.round(width * 0.45), borderRadius: 999, alignSelf: 'flex-end' as const }
        : { height: Math.round(height * 0.26), marginHorizontal: -Math.round(width * 0.12), opacity: 0.92 };

  return (
    <View
      accessible
      accessibilityLabel={`Capa de ${title}, de ${author}`}
      style={{
        width,
        height,
        padding: pad,
        borderRadius: Math.max(6, Math.round(width * 0.07)),
        backgroundColor: cover.bg,
        justifyContent: 'space-between',
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.07)',
        shadowColor: '#000',
        shadowOpacity: 0.45,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 8 },
        elevation: 6,
      }}
    >
      <Text
        numberOfLines={1}
        style={{ color: cover.fg, fontFamily: fonts.sans800, fontSize: Math.max(6, Math.round(width * 0.075)), letterSpacing: 1, textTransform: 'uppercase', lineHeight: Math.max(8, Math.round(width * 0.1)) }}
      >
        {author}
      </Text>
      <View style={[{ backgroundColor: cover.fg }, shape]} />
      <Text
        numberOfLines={3}
        style={{ color: cover.fg, fontFamily: fonts.display, fontSize: Math.round(width * 0.22), lineHeight: Math.round(width * 0.21) }}
      >
        {title}
      </Text>
      <CoverFx effect={fx} seed={`${title}|${author}`} width={width} height={height} radius={radius} />
    </View>
  );
});
