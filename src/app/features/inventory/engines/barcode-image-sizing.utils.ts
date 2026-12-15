export interface CanvasTargetSize {
  width: number;
  height: number;
  scale: number;
}

/**
 * Computes target canvas dimensions using one uniform scale factor so aspect ratio
 * is preserved while upscaling small crops and staying within maxWidth/maxHeight.
 */
export function computeUniformCanvasSize(
  srcWidth: number,
  srcHeight: number,
  maxWidth = 1600,
  maxHeight = 1200,
  minUpscaleWidth = 600
): CanvasTargetSize {
  const sw = Math.max(1, Math.floor(srcWidth));
  const sh = Math.max(1, Math.floor(srcHeight));
  const desiredScale = sw < minUpscaleWidth ? 2 : 1;
  const maxScale = Math.min(maxWidth / sw, maxHeight / sh);
  const scale = Math.min(desiredScale, maxScale);
  return {
    width: Math.max(1, Math.round(sw * scale)),
    height: Math.max(1, Math.round(sh * scale)),
    scale
  };
}
