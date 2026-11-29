import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { fonts } from '@/theme/tokens';

export type TextVariant = 'display' | 'headline' | 'title' | 'body' | 'small' | 'caption' | 'label';
export type TextColor = 'text' | 'dim' | 'faint' | 'accent' | 'onAccent' | (string & {});
type Weight = 400 | 500 | 600 | 700 | 800;

const WEIGHT_FAMILY: Record<Weight, string> = {
  400: fonts.sans400,
  500: fonts.sans500,
  600: fonts.sans600,
  700: fonts.sans700,
  800: fonts.sans800,
};

const VARIANTS: Record<TextVariant, TextStyle> = {
  display: { fontFamily: fonts.display, fontSize: 44, lineHeight: 46 },
  headline: { fontFamily: fonts.display, fontSize: 30, lineHeight: 33 },
  title: { fontFamily: fonts.sans700, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.sans500, fontSize: 14, lineHeight: 21 },
  small: { fontFamily: fonts.sans500, fontSize: 12, lineHeight: 17 },
  caption: { fontFamily: fonts.sans600, fontSize: 11, lineHeight: 15 },
  label: { fontFamily: fonts.sans800, fontSize: 11, lineHeight: 14, letterSpacing: 1.1, textTransform: 'uppercase' },
};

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
  return (
    <RNText
      // respeita o tamanho de fonte do sistema, mas com teto: acima disso os cartões de altura fixa quebram
      maxFontSizeMultiplier={1.4}
      {...rest}
      style={[
        base,
        weight ? { fontFamily: WEIGHT_FAMILY[weight] } : null,
        size ? { fontSize: size, lineHeight: Math.round(size * 1.25) } : null,
        { color: resolved, textAlign: align },
        style,
      ]}
    />
  );
}
