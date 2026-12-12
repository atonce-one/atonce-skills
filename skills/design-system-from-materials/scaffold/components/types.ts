import type { ReactElement } from 'react';

export type Text = string;
export type Multiline = string;
export type Color = string;
export type DateString = string;
export type ImagePath = string;

export type ComponentVariants = Array<{
  name: string;
  element: ReactElement;
}>;

export type Range<
  Min extends number,
  Max extends number,
  Step extends number = 1,
> = [Min, Max, Step] extends [number, number, number] ? number : never;

export type PropMeta<P> = Partial<
  Record<keyof P, { label?: string; hidden?: boolean; hideable?: boolean }>
>;
