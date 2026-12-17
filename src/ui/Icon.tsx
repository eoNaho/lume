import Svg, { Circle, Path } from 'react-native-svg';

interface Def {
  d: string[];
  circles?: [number, number, number][];
  fill?: boolean;
}

const ICONS = {
  download: { d: ['M12 4v11M7 11l5 5 5-5M5 20h14'] },
  upload: { d: ['M12 16V5M7 9l5-5 5 5M5 20h14'] },
  trophy: { d: ['M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6M10 17h4'] },
  home: { d: ['M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'] },
  shelf: { d: ['M4 4h4v16H4zM10 4h4v16h-4zM16 5l3.5-1 3 15.5-3.5 1z'] },
  search: { d: ['M20 20l-4-4'], circles: [[11, 11, 7]] },
  barcode: { d: ['M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M8 8v8m3-8v8m2-8v8m3-8v8'] },
  chart: { d: ['M12 3a9 9 0 1 0 9 9h-9z', 'M15 3.5A9 9 0 0 1 20.5 9H15z'] },
  note: { d: ['M5 4h10l4 4v12H5z', 'M9 12h6M9 16h4'] },
  back: { d: ['M15 5l-7 7 7 7'] },
  arrowLeft: { d: ['M19 12H5M11 6l-6 6 6 6'] },
  heart: { d: ['M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z'] },
  bell: { d: ['M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10 21h4'] },
  plus: { d: ['M12 5v14M5 12h14'] },
  minus: { d: ['M5 12h14'] },
  check: { d: ['M5 12l5 5 9-10'] },
  bookmark: { d: ['M6 3h12v18l-6-4-6 4z'] },
  play: { d: ['M7 4l13 8-13 8z'], fill: true },
  more: { d: [], circles: [[12, 5, 1.3], [12, 12, 1.3], [12, 19, 1.3]], fill: true },
  cloud: { d: ['M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z'] },
  globe: { d: ['M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'], circles: [[12, 12, 10]] },
  sliders: { d: ['M4 6h16M4 12h16M4 18h16'], circles: [[8, 6, 2], [16, 12, 2], [11, 18, 2]] },
  chevronDown: { d: ['M6 9l6 6 6-6'] },
  chevronUp: { d: ['M6 15l6-6 6 6'] },
  chevronRight: { d: ['M9 6l6 6-6 6'] },
  user: { d: ['M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6'], circles: [[12, 8, 4]] },
  close: { d: ['M6 6l12 12M18 6L6 18'] },
  pause: { d: ['M8 5v14', 'M16 5v14'] },
  skipBack: { d: ['M4 12a8 8 0 1 0 2.3-5.7', 'M4 4v5h5'] },
  skipForward: { d: ['M20 12a8 8 0 1 1-2.3-5.7', 'M20 4v5h-5'] },
  headphones: { d: ['M4 16v-4a8 8 0 0 1 16 0v4', 'M4 15h3v5H5a1 1 0 0 1-1-1zM20 15h-3v5h2a1 1 0 0 0 1-1z'] },
  prevTrack: { d: ['M6 5v14', 'M19 5.5v13L9 12z'] },
  nextTrack: { d: ['M18 5v14', 'M5 5.5v13L15 12z'] },
  moon: { d: ['M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'] },
  list: { d: ['M9 6h11M9 12h11M9 18h11'], circles: [[4.5, 6, 1], [4.5, 12, 1], [4.5, 18, 1]] },
} satisfies Record<string, Def>;

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  size?: number;
  color: string;
  stroke?: number;
  /** Preenche o desenho (coração favoritado, por exemplo). */
  filled?: boolean;
}

export function Icon({ name, size = 22, color, stroke = 1.8, filled }: IconProps) {
  const def: Def = ICONS[name];
  const fill = filled || def.fill ? color : 'none';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {def.d.map((d, i) => (
        <Path key={i} d={d} stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" fill={i === 0 ? fill : 'none'} />
      ))}
      {def.circles?.map(([cx, cy, r], i) => (
        <Circle key={`c${i}`} cx={cx} cy={cy} r={r} stroke={color} strokeWidth={def.fill ? 0 : stroke} fill={def.fill ? color : 'none'} />
      ))}
    </Svg>
  );
}
