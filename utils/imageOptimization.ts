import * as ImageManipulator from 'expo-image-manipulator';
import { logger } from '@/utils/logger';
import type { PickedImage } from '@/types/event.types';

const MAX_DIMENSION = 1920;
const COMPRESSION_QUALITY = 0.85;
const TARGET_MAX_BYTES = 12 * 1024 * 1024;

export interface OptimizableImage extends PickedImage {
  width?: number;
  height?: number;
  fileSize?: number;
}

export class ImageProcessingError extends Error {
  constructor(message = 'The image could not be re-encoded') {
    super(message);
    this.name = 'ImageProcessingError';
    Object.setPrototypeOf(this, ImageProcessingError.prototype);
  }
}

export async function optimizeImageForUpload(image: OptimizableImage): Promise<PickedImage> {
  const longEdge = Math.max(image.width ?? 0, image.height ?? 0);
  const alreadySmall =
    image.fileSize !== undefined &&
    image.fileSize < TARGET_MAX_BYTES &&
    longEdge > 0 &&
    longEdge <= MAX_DIMENSION;

  const actions: ImageManipulator.Action[] = [];
  if (!alreadySmall) {
    const resizeBy: ImageManipulator.ActionResize['resize'] =
      (image.height ?? 0) > (image.width ?? 0)
        ? { height: MAX_DIMENSION }
        : { width: MAX_DIMENSION };
    actions.push({ resize: resizeBy });
  }

  const reencode = (steps: ImageManipulator.Action[]) =>
    ImageManipulator.manipulateAsync(image.uri, steps, {
      compress: COMPRESSION_QUALITY,
      format: ImageManipulator.SaveFormat.JPEG,
    });

  let result: ImageManipulator.ImageResult;
  try {
    result = await reencode(actions);
  } catch (error) {
    logger.warn('[ImageOptimization] Re-encoding failed, retrying without a resize', {
      error: error instanceof Error ? error.message : String(error),
    });
    try {
      result = await reencode([]);
    } catch (retryError) {
      logger.warn('[ImageOptimization] Re-encoding failed twice, dropping the image', {
        error: retryError instanceof Error ? retryError.message : String(retryError),
      });
      throw new ImageProcessingError();
    }
  }

  const baseName = image.fileName?.replace(/\.[^.]+$/, '') ?? `event_${Date.now()}`;

  return {
    uri: result.uri,
    mimeType: 'image/jpeg',
    fileName: `${baseName}.jpg`,
  };
}
