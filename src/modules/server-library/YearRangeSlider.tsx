import { useMemo, useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';
import { useT } from '@/core/i18n';
import { useTheme } from '@/theme/useTheme';
import { Text } from '@/ui/Text';

export const YEAR_MIN = 1900;
export const YEAR_MAX = Math.max(2025, new Date().getFullYear());

interface Props {
  fromYear?: number;
  toYear?: number;
  onChange: (from: number | undefined, to: number | undefined) => void;
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** Controle deslizante duplo de intervalo de anos (1900–ano atual) para a folha de Filtros. */
export function YearRangeSlider({ fromYear, toYear, onChange }: Props) {
  const t = useT();
  const { c, accent } = useTheme();
  const [trackW, setTrackW] = useState(0);

  const from = clamp(fromYear ?? YEAR_MIN, YEAR_MIN, YEAR_MAX);
  const to = clamp(toYear ?? YEAR_MAX, from, YEAR_MAX);

  const stateRef = useRef({ from, to, trackW, onChange });
  stateRef.current = { from, to, trackW, onChange };

  const activeThumb = useRef<'from' | 'to'>('from');
  const startX = useRef(0);
  const startVal = useRef(YEAR_MIN);

  const emit = (nextFrom: number, nextTo: number) => {
    stateRef.current.onChange(
      nextFrom <= YEAR_MIN ? undefined : nextFrom,
      nextTo >= YEAR_MAX ? undefined : nextTo,
    );
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (ev) => {
          const { from: f, to: u, trackW: w } = stateRef.current;
          if (w <= 0) return;
          const x = clamp(ev.nativeEvent.locationX, 0, w);
          const span = YEAR_MAX - YEAR_MIN;
          const fromPx = ((f - YEAR_MIN) / span) * w;
          const toPx = ((u - YEAR_MIN) / span) * w;
          const pickFrom = Math.abs(x - fromPx) <= Math.abs(x - toPx);
          activeThumb.current = pickFrom ? 'from' : 'to';
          const touchedYear = Math.round(YEAR_MIN + (x / w) * span);
          startX.current = x;
          if (pickFrom) {
            const nextFrom = clamp(touchedYear, YEAR_MIN, u);
            startVal.current = nextFrom;
            emit(nextFrom, u);
          } else {
            const nextTo = clamp(touchedYear, f, YEAR_MAX);
            startVal.current = nextTo;
            emit(f, nextTo);
          }
        },
        onPanResponderMove: (_ev, gesture) => {
          const { from: f, to: u, trackW: w } = stateRef.current;
          if (w <= 0) return;
          const span = YEAR_MAX - YEAR_MIN;
          const deltaYears = Math.round((gesture.dx / w) * span);
          if (activeThumb.current === 'from') {
            emit(clamp(startVal.current + deltaYears, YEAR_MIN, u), u);
          } else {
            emit(f, clamp(startVal.current + deltaYears, f, YEAR_MAX));
          }
        },
      }),
    [],
  );

  const span = YEAR_MAX - YEAR_MIN;
  const fromRatio = (from - YEAR_MIN) / span;
  const toRatio = (to - YEAR_MIN) / span;
  const thumbSize = 22;
  const fromLeft = trackW > 0 ? Math.max(0, Math.min(trackW - thumbSize, fromRatio * (trackW - thumbSize))) : 0;
  const toLeft = trackW > 0 ? Math.max(0, Math.min(trackW - thumbSize, toRatio * (trackW - thumbSize))) : 0;

  return (
    <View style={{ gap: 10 }}>
      <Text variant="small" color="dim" weight={600}>
        {t('serverLibrary.filters.yearRange', { from, to })}
      </Text>

      <View
        {...pan.panHandlers}
        onLayout={(e) => setTrackW(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('serverLibrary.filters.yearRange', { from, to })}
        style={{ height: 44, justifyContent: 'center' }}
      >
        <View style={{ height: 4, borderRadius: 2, backgroundColor: c.surface3, width: '100%' }} />
        {trackW > 0 ? (
          <>
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: fromLeft + thumbSize / 2,
                width: Math.max(4, toLeft - fromLeft),
                height: 4,
                borderRadius: 2,
                backgroundColor: accent,
              }}
            />
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: fromLeft,
                width: thumbSize,
                height: thumbSize,
                borderRadius: thumbSize / 2,
                backgroundColor: c.text,
                borderWidth: 2,
                borderColor: c.surface,
              }}
            />
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: toLeft,
                width: thumbSize,
                height: thumbSize,
                borderRadius: thumbSize / 2,
                backgroundColor: c.text,
                borderWidth: 2,
                borderColor: c.surface,
              }}
            />
          </>
        ) : null}
      </View>
    </View>
  );
}
