export type ViewportClass = 'compact' | 'medium' | 'expanded' | 'wide';
export type WindowContainerClass = 'narrow-window' | 'standard-window' | 'wide-window';
export type InputCapabilityClass = 'fine' | 'coarse' | 'mixed';
export type PresentationBehavior = 'single-app-sheet' | 'focused-pane-limited-split' | 'desktop-multi-window';

export interface CanonicalViewportSpec {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly expectedClass: ViewportClass;
  readonly expectedBehavior: PresentationBehavior;
}

export const CANONICAL_VIEWPORT_MATRIX: readonly CanonicalViewportSpec[] = [
  { id: 'mini-phone', width: 320, height: 640, expectedClass: 'compact', expectedBehavior: 'single-app-sheet' },
  { id: 'phone', width: 390, height: 844, expectedClass: 'compact', expectedBehavior: 'single-app-sheet' },
  { id: 'tablet-portrait', width: 768, height: 1024, expectedClass: 'medium', expectedBehavior: 'focused-pane-limited-split' },
  { id: 'tablet-landscape', width: 1024, height: 768, expectedClass: 'expanded', expectedBehavior: 'desktop-multi-window' },
  { id: 'laptop', width: 1280, height: 720, expectedClass: 'expanded', expectedBehavior: 'desktop-multi-window' },
  { id: 'desktop', width: 1440, height: 900, expectedClass: 'wide', expectedBehavior: 'desktop-multi-window' },
  { id: 'desktop-fhd', width: 1920, height: 1080, expectedClass: 'wide', expectedBehavior: 'desktop-multi-window' }
];

export function classifyViewportWidth(widthPx: number): ViewportClass {
  if (widthPx < 768) return 'compact';
  if (widthPx < 1024) return 'medium';
  if (widthPx < 1440) return 'expanded';
  return 'wide';
}

export function classifyWindowContainerWidth(widthPx: number): WindowContainerClass {
  if (widthPx < 540) return 'narrow-window';
  if (widthPx < 960) return 'standard-window';
  return 'wide-window';
}

export function resolveInputCapability(hasFinePointer: boolean, hasCoarsePointer: boolean): InputCapabilityClass {
  if (hasFinePointer && hasCoarsePointer) return 'mixed';
  if (hasCoarsePointer) return 'coarse';
  return 'fine';
}

export function resolvePresentationBehavior(
  viewportWidth: number,
  viewportHeight: number,
  windowMinSize?: { width: number; height: number }
): {
  viewportClass: ViewportClass;
  behavior: PresentationBehavior;
  maxSimultaneousWindows: number;
  convertedForFit: boolean;
} {
  const viewportClass = classifyViewportWidth(viewportWidth);
  const cannotFitMinSize = Boolean(
    windowMinSize && (windowMinSize.width > viewportWidth - 24 || windowMinSize.height > viewportHeight - 140)
  );

  if (viewportClass === 'compact' || cannotFitMinSize) {
    return {
      viewportClass,
      behavior: 'single-app-sheet',
      maxSimultaneousWindows: 1,
      convertedForFit: viewportClass !== 'compact' && cannotFitMinSize
    };
  }
  if (viewportClass === 'medium') {
    return {
      viewportClass,
      behavior: 'focused-pane-limited-split',
      maxSimultaneousWindows: 2,
      convertedForFit: false
    };
  }
  return {
    viewportClass,
    behavior: 'desktop-multi-window',
    maxSimultaneousWindows: viewportClass === 'wide' ? 12 : 6,
    convertedForFit: false
  };
}
