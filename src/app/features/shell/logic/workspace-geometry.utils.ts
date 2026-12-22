import type {
  DragInitiatorKind,
  NormalizedBounds,
  SnapRegion,
  SplitDirection,
  ViewportSize,
  WindowBounds
} from './workspace-interaction.types';

const MIN_REACHABLE_STRIP_PX = 64;
const DEFAULT_MIN_PANE_PX = 360;

export function isDragHandleAllowed(initiator: DragInitiatorKind): boolean {
  return initiator === 'window-titlebar' || initiator === 'window-drag-handle';
}

export function normalizeBounds(bounds: WindowBounds, viewport: ViewportSize): NormalizedBounds {
  const safeW = Math.max(1, viewport.width);
  const safeH = Math.max(1, viewport.height);
  return {
    ...bounds,
    normX: Number((bounds.x / safeW).toFixed(4)),
    normY: Number((bounds.y / safeH).toFixed(4)),
    normWidth: Number((bounds.width / safeW).toFixed(4)),
    normHeight: Number((bounds.height / safeH).toFixed(4))
  };
}

export function clampWindowBounds(
  bounds: WindowBounds,
  minWidth: number,
  minHeight: number,
  viewport: ViewportSize
): NormalizedBounds {
  const vpW = Math.max(240, viewport.width);
  const vpH = Math.max(240, viewport.height);
  const width = Math.min(vpW, Math.max(Math.min(minWidth, vpW), Math.round(bounds.width)));
  const height = Math.min(vpH, Math.max(Math.min(minHeight, vpH), Math.round(bounds.height)));
  const maxX = Math.max(0, vpW - Math.min(width, MIN_REACHABLE_STRIP_PX));
  const maxY = Math.max(0, vpH - Math.min(height, MIN_REACHABLE_STRIP_PX));
  const x = Math.min(maxX, Math.max(0, Math.round(bounds.x)));
  const y = Math.min(maxY, Math.max(0, Math.round(bounds.y)));
  return normalizeBounds({ x, y, width, height }, { width: vpW, height: vpH });
}

export function computeSnapBounds(region: SnapRegion, viewport: ViewportSize): NormalizedBounds {
  const halfW = Math.floor(viewport.width / 2);
  const halfH = Math.floor(viewport.height / 2);
  const map: Record<SnapRegion, WindowBounds> = {
    left: { x: 0, y: 0, width: halfW, height: viewport.height },
    right: { x: halfW, y: 0, width: viewport.width - halfW, height: viewport.height },
    'top-left': { x: 0, y: 0, width: halfW, height: halfH },
    'top-right': { x: halfW, y: 0, width: viewport.width - halfW, height: halfH },
    'bottom-left': { x: 0, y: halfH, width: halfW, height: viewport.height - halfH },
    'bottom-right': { x: halfW, y: halfH, width: viewport.width - halfW, height: viewport.height - halfH },
    maximize: { x: 0, y: 0, width: viewport.width, height: viewport.height }
  };
  return normalizeBounds(map[region], viewport);
}

export interface SplitPaneComputation {
  readonly primary: NormalizedBounds;
  readonly secondary: NormalizedBounds;
  readonly ratio: number;
  readonly collapsedReason?: string;
}

export function computeSplitPaneBounds(
  direction: SplitDirection,
  requestedRatio: number,
  viewport: ViewportSize,
  minPanePx = DEFAULT_MIN_PANE_PX
): SplitPaneComputation {
  const ratio = Math.min(0.75, Math.max(0.25, requestedRatio));
  const axisSize = direction === 'vertical' ? viewport.width : viewport.height;
  if (axisSize < minPanePx * 2) {
    const full = normalizeBounds({ x: 0, y: 0, width: viewport.width, height: viewport.height }, viewport);
    return {
      primary: full,
      secondary: full,
      ratio: 1,
      collapsedReason: `Viewport (${viewport.width}x${viewport.height}) cannot fit two ${minPanePx}px panes; collapsed to single-pane mode.`
    };
  }
  if (direction === 'vertical') {
    const primaryW = Math.max(minPanePx, Math.min(viewport.width - minPanePx, Math.round(viewport.width * ratio)));
    return {
      primary: normalizeBounds({ x: 0, y: 0, width: primaryW, height: viewport.height }, viewport),
      secondary: normalizeBounds({ x: primaryW, y: 0, width: viewport.width - primaryW, height: viewport.height }, viewport),
      ratio: Number((primaryW / viewport.width).toFixed(3))
    };
  }
  const primaryH = Math.max(minPanePx, Math.min(viewport.height - minPanePx, Math.round(viewport.height * ratio)));
  return {
    primary: normalizeBounds({ x: 0, y: 0, width: viewport.width, height: primaryH }, viewport),
    secondary: normalizeBounds({ x: 0, y: primaryH, width: viewport.width, height: viewport.height - primaryH }, viewport),
    ratio: Number((primaryH / viewport.height).toFixed(3))
  };
}
