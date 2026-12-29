import api from './api';
import { PickedImage } from '@/types/event.types';

function isPickedImage(value: PickedImage | string): value is PickedImage {
  return typeof value === 'object' && value !== null && 'uri' in value;
}

export async function uploadImage(image: PickedImage): Promise<string> {
  try {
    const formData = new FormData();
    formData.append('file', {
      uri: image.uri,
      type: image.mimeType || 'image/jpeg',
      name: image.fileName || `upload_${Date.now()}.jpg`,
    } as unknown as Blob);

    const response = await api.post<{
      success: boolean;
      data: { fileUrl: string };
    }>('/storage/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });

    if (!response.data.success || !response.data.data?.fileUrl) {
      throw new Error('Failed to upload image');
    }

    return response.data.data.fileUrl;
  } catch (error: any) {
    if (error?.isRateLimited || error?.code === 'RATE_LIMIT_EXCEEDED') {
      throw error;
    }
    if (error.response?.status === 401) {
      throw new Error('Please log in to upload images');
    }
    if (error.response?.status === 413) {
      throw new Error('Image is too large to upload');
    }

    throw new Error(error.response?.data?.error || error.message || 'Failed to upload image');
  }
}

export async function resolveImageUrls(images: (PickedImage | string)[]): Promise<string[]> {
  const urls: string[] = [];
  for (const entry of images) {
    urls.push(isPickedImage(entry) ? await uploadImage(entry) : entry);
  }
  return urls;
}
