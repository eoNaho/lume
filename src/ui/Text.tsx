import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/useTheme';

export type TextVariant = 'display' | 'headline' | 'title' | 'body' | 'small' | 'caption' | 'label';
export type TextColor = 'text' | 'dim' | 'faint' | 'accent' | 'onAccent' | (string & {});
type Weight = 400 | 500 | 600 | 700 | 800;

/**
 * Só a fonte padrão do sistema (Roboto no Android, San Francisco no iOS), sem serifa: o peso vem de
 * `fontWeight`, não de arquivos de fonte. A escolha de fonte é do leitor (EPUB), não do app.
 */
const VARIANTS: Record<TextVariant, TextStyle> = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.4 },
  headline: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.2 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '500' },
  small: { fontSize: 13, lineHeight: 19, fontWeight: '500' },
  caption: { fontSize: 12, lineHeight: 17, fontWeight: '600' },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
};

/** Os tamanhos pedidos para título e destaque foram pensados para uma fonte condensada; em sans padrão pedem menos. */
const BIG_SCALE = 0.8;

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  color?: TextColor;
  weight?: Weight;
  size?: number;
  align?: TextStyle['textAlign'];
}

export function Text({ variant = 'body', color = 'text', weight, size, align, style, ...rest }: TextProps) {
  const { c, accent } = useTheme();
  const resolved =
    color === 'text' ? c.text
    : color === 'dim' ? c.dim
    : color === 'faint' ? c.faint
    : color === 'accent' ? accent
    : color === 'onAccent' ? c.onAccent
    : color;
  const base = VARIANTS[variant];
  const px = size && (variant === 'display' || variant === 'headline') ? Math.round(size * BIG_SCALE) : size;
  return (
    <RNText
      // respeita o tamanho de fonte do sistema, mas com teto: acima disso os cartões de altura fixa quebram
      maxFontSizeMultiplier={1.4}
      {...rest}
      style={[
        base,
        weight ? { fontWeight: String(weight) as TextStyle['fontWeight'] } : null,
        px ? { fontSize: px, lineHeight: Math.round(px * 1.22) } : null,
        { color: resolved, textAlign: align },
        style,
      ]}
    />
  );
}
