import type { RoomColor } from '@app/shared';

/** Tailwind classes for one room status colour (tokens `--status-<colour>` in `styles/index.css`). */
export interface RoomColorClasses {
  /** A solid swatch or dot */
  dot: string;
  /** Coloured text */
  text: string;
  /** A light chip background (pair with `text`) */
  soft: string;
  border: string;
  /** A coloured left stripe (pair with `border-l-4`) */
  stripe: string;
  /** Aurora: a thin same-hue border all round, in place of the stripe (pair with `soft`) */
  tint: string;
  /** Aurora: coloured text on the soft fill */
  auroraText: string;
  /** Aurora: the soft fill on a surface that is white in the other themes */
  auroraSoft: string;
}

/**
 * Room status colour id → classes. Written out in full so Tailwind finds every class; the colours
 * follow light/dark mode through their tokens.
 */
export const ROOM_COLOR_CLASSES: Record<RoomColor, RoomColorClasses> = {
  green: {
    dot: 'bg-status-green',
    text: 'text-status-green',
    soft: 'bg-status-green-soft',
    border: 'border-status-green',
    stripe: 'border-l-status-green',
    tint: 'aurora:border aurora:border-status-green/45',
    auroraText: 'aurora:text-status-green',
    auroraSoft: 'aurora:bg-status-green-soft',
  },
  yellow: {
    dot: 'bg-status-yellow',
    text: 'text-status-yellow',
    soft: 'bg-status-yellow-soft',
    border: 'border-status-yellow',
    stripe: 'border-l-status-yellow',
    tint: 'aurora:border aurora:border-status-yellow/45',
    auroraText: 'aurora:text-status-yellow',
    auroraSoft: 'aurora:bg-status-yellow-soft',
  },
  red: {
    dot: 'bg-status-red',
    text: 'text-status-red',
    soft: 'bg-status-red-soft',
    border: 'border-status-red',
    stripe: 'border-l-status-red',
    tint: 'aurora:border aurora:border-status-red/45',
    auroraText: 'aurora:text-status-red',
    auroraSoft: 'aurora:bg-status-red-soft',
  },
  blue: {
    dot: 'bg-status-blue',
    text: 'text-status-blue',
    soft: 'bg-status-blue-soft',
    border: 'border-status-blue',
    stripe: 'border-l-status-blue',
    tint: 'aurora:border aurora:border-status-blue/45',
    auroraText: 'aurora:text-status-blue',
    auroraSoft: 'aurora:bg-status-blue-soft',
  },
  purple: {
    dot: 'bg-status-purple',
    text: 'text-status-purple',
    soft: 'bg-status-purple-soft',
    border: 'border-status-purple',
    stripe: 'border-l-status-purple',
    tint: 'aurora:border aurora:border-status-purple/45',
    auroraText: 'aurora:text-status-purple',
    auroraSoft: 'aurora:bg-status-purple-soft',
  },
  orange: {
    dot: 'bg-status-orange',
    text: 'text-status-orange',
    soft: 'bg-status-orange-soft',
    border: 'border-status-orange',
    stripe: 'border-l-status-orange',
    tint: 'aurora:border aurora:border-status-orange/45',
    auroraText: 'aurora:text-status-orange',
    auroraSoft: 'aurora:bg-status-orange-soft',
  },
  teal: {
    dot: 'bg-status-teal',
    text: 'text-status-teal',
    soft: 'bg-status-teal-soft',
    border: 'border-status-teal',
    stripe: 'border-l-status-teal',
    tint: 'aurora:border aurora:border-status-teal/45',
    auroraText: 'aurora:text-status-teal',
    auroraSoft: 'aurora:bg-status-teal-soft',
  },
  pink: {
    dot: 'bg-status-pink',
    text: 'text-status-pink',
    soft: 'bg-status-pink-soft',
    border: 'border-status-pink',
    stripe: 'border-l-status-pink',
    tint: 'aurora:border aurora:border-status-pink/45',
    auroraText: 'aurora:text-status-pink',
    auroraSoft: 'aurora:bg-status-pink-soft',
  },
  brown: {
    dot: 'bg-status-brown',
    text: 'text-status-brown',
    soft: 'bg-status-brown-soft',
    border: 'border-status-brown',
    stripe: 'border-l-status-brown',
    tint: 'aurora:border aurora:border-status-brown/45',
    auroraText: 'aurora:text-status-brown',
    auroraSoft: 'aurora:bg-status-brown-soft',
  },
  grey: {
    dot: 'bg-status-grey',
    text: 'text-status-grey',
    soft: 'bg-status-grey-soft',
    border: 'border-status-grey',
    stripe: 'border-l-status-grey',
    tint: 'aurora:border aurora:border-status-grey/45',
    auroraText: 'aurora:text-status-grey',
    auroraSoft: 'aurora:bg-status-grey-soft',
  },
};
