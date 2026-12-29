import { Spacing } from '@/constants/DesignTokens';

export const DROPDOWN_HEADROOM = 240;

export const DROPDOWN_LABEL_ROOM = Spacing['3xl'];

export function getFooterLift(keyboardHeight: number, gapBelow: number): number {
  'worklet';
  return Math.min(0, keyboardHeight + gapBelow);
}

export function getRevealScrollOffset(
  scrollY: number,
  viewportHeight: number,
  bandTop: number,
  bandBottom: number
): number {
  return Math.max(0, Math.min(Math.max(scrollY, bandBottom - viewportHeight), bandTop));
}

export interface DropdownHeadroomMetrics {
  keyboardTop: number;
  viewportTop: number;
  bottomInset: number;
  inputHeight: number;
}

export function getDropdownHeadroom({
  keyboardTop,
  viewportTop,
  bottomInset,
  inputHeight,
}: DropdownHeadroomMetrics): number {
  const room = keyboardTop - bottomInset - inputHeight - viewportTop - DROPDOWN_LABEL_ROOM;
  return Math.max(0, Math.min(DROPDOWN_HEADROOM, room));
}
