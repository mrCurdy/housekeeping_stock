import type { RoomColor } from '@app/shared';

/** Tailwind classes for one room status colour (tokens `--status-<colour>` in `styles/index.css`). */
export interface RoomColorClasses {
  /** A solid swatch or dot */
  dot: string;
  /** Coloured text */
  text: string;
  /** A light chip background (pair with `text`) */
  soft: string;
  /** Keeps the soft fill on hover, over a button's own hover colour */
  hoverSoft: string;
  /** A coloured left stripe (pair with `border-l-4`) */
  stripe: string;
  /** A thin same-hue border all round (pair with `soft`) */
  tint: string;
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
    hoverSoft: 'hover:bg-status-green-soft',
    stripe: 'border-l-status-green',
    tint: 'border border-status-green/45',
  },
  yellow: {
    dot: 'bg-status-yellow',
    text: 'text-status-yellow',
    soft: 'bg-status-yellow-soft',
    hoverSoft: 'hover:bg-status-yellow-soft',
    stripe: 'border-l-status-yellow',
    tint: 'border border-status-yellow/45',
  },
  red: {
    dot: 'bg-status-red',
    text: 'text-status-red',
    soft: 'bg-status-red-soft',
    hoverSoft: 'hover:bg-status-red-soft',
    stripe: 'border-l-status-red',
    tint: 'border border-status-red/45',
  },
  blue: {
    dot: 'bg-status-blue',
    text: 'text-status-blue',
    soft: 'bg-status-blue-soft',
    hoverSoft: 'hover:bg-status-blue-soft',
    stripe: 'border-l-status-blue',
    tint: 'border border-status-blue/45',
  },
  purple: {
    dot: 'bg-status-purple',
    text: 'text-status-purple',
    soft: 'bg-status-purple-soft',
    hoverSoft: 'hover:bg-status-purple-soft',
    stripe: 'border-l-status-purple',
    tint: 'border border-status-purple/45',
  },
  orange: {
    dot: 'bg-status-orange',
    text: 'text-status-orange',
    soft: 'bg-status-orange-soft',
    hoverSoft: 'hover:bg-status-orange-soft',
    stripe: 'border-l-status-orange',
    tint: 'border border-status-orange/45',
  },
  teal: {
    dot: 'bg-status-teal',
    text: 'text-status-teal',
    soft: 'bg-status-teal-soft',
    hoverSoft: 'hover:bg-status-teal-soft',
    stripe: 'border-l-status-teal',
    tint: 'border border-status-teal/45',
  },
  pink: {
    dot: 'bg-status-pink',
    text: 'text-status-pink',
    soft: 'bg-status-pink-soft',
    hoverSoft: 'hover:bg-status-pink-soft',
    stripe: 'border-l-status-pink',
    tint: 'border border-status-pink/45',
  },
  brown: {
    dot: 'bg-status-brown',
    text: 'text-status-brown',
    soft: 'bg-status-brown-soft',
    hoverSoft: 'hover:bg-status-brown-soft',
    stripe: 'border-l-status-brown',
    tint: 'border border-status-brown/45',
  },
  grey: {
    dot: 'bg-status-grey',
    text: 'text-status-grey',
    soft: 'bg-status-grey-soft',
    hoverSoft: 'hover:bg-status-grey-soft',
    stripe: 'border-l-status-grey',
    tint: 'border border-status-grey/45',
  },
};
