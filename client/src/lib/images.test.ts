import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guideImageUrl, prepareImage } from './images';

const drawImage = vi.fn();
const toBlob = vi.fn();
const canvases: { w: number; h: number; type?: string; quality?: number }[] = [];

describe('prepareImage', () => {
  beforeEach(() => {
    drawImage.mockReset();
    toBlob.mockReset();
    canvases.length = 0;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () =>
        ({
          drawImage,
          imageSmoothingEnabled: false,
          imageSmoothingQuality: 'low',
        }) as unknown as CanvasRenderingContext2D,
    );
    toBlob.mockImplementation(function (
      this: HTMLCanvasElement,
      cb: BlobCallback,
      type?: string,
      quality?: number,
    ) {
      canvases.push({ w: this.width, h: this.height, type, quality });
      cb(new Blob([`${this.width}x${this.height}`], { type: type ?? 'image/jpeg' }));
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
      configurable: true,
      writable: true,
      value: toBlob,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const bitmap = (width: number, height: number) => {
    const close = vi.fn();
    const create = vi.fn(async () => ({ width, height, close }));
    vi.stubGlobal('createImageBitmap', create);
    return { create, close };
  };

  it('resizes a landscape photo to 2560 and makes a 480 px JPEG thumb', async () => {
    const { create, close } = bitmap(4000, 3000);
    const file = new Blob(['original'], { type: 'image/png' });
    const out = await prepareImage(file);

    expect(create).toHaveBeenCalledWith(file, { imageOrientation: 'from-image' });
    expect(out.w).toBe(2560);
    expect(out.h).toBe(1920);
    expect(canvases).toEqual([
      { w: 2560, h: 1920, type: 'image/jpeg', quality: 0.85 },
      { w: 480, h: 360, type: 'image/jpeg', quality: 0.8 },
    ]);
    expect(drawImage).toHaveBeenCalledTimes(2);
    expect(drawImage.mock.calls[0]!.slice(1)).toEqual([0, 0, 2560, 1920]);
    expect(drawImage.mock.calls[1]!.slice(1)).toEqual([0, 0, 480, 360]);
    expect(out.full.type).toBe('image/jpeg');
    expect(out.thumb.type).toBe('image/jpeg');
    expect(await out.full.text()).toBe('2560x1920');
    expect(await out.thumb.text()).toBe('480x360');
    expect(close).toHaveBeenCalled();
  });

  it('fits a portrait photo by its long side', async () => {
    bitmap(2000, 5000);
    const out = await prepareImage(new Blob(['x'], { type: 'image/jpeg' }));
    expect(out.w).toBe(1024);
    expect(out.h).toBe(2560);
    expect(canvases).toEqual([
      { w: 1024, h: 2560, type: 'image/jpeg', quality: 0.85 },
      { w: 192, h: 480, type: 'image/jpeg', quality: 0.8 },
    ]);
  });

  it('does not upscale a small photo', async () => {
    bitmap(300, 200);
    const out = await prepareImage(new Blob(['x'], { type: 'image/jpeg' }));
    expect(out.w).toBe(300);
    expect(out.h).toBe(200);
    expect(canvases).toEqual([
      { w: 300, h: 200, type: 'image/jpeg', quality: 0.85 },
      { w: 300, h: 200, type: 'image/jpeg', quality: 0.8 },
    ]);
  });
});

describe('guideImageUrl', () => {
  it('builds the full and thumb URLs', () => {
    expect(guideImageUrl('abc')).toBe('/api/guide-images/abc');
    expect(guideImageUrl('abc', 'full')).toBe('/api/guide-images/abc');
    expect(guideImageUrl('abc', 'thumb')).toBe('/api/guide-images/abc?size=thumb');
    expect(guideImageUrl('a b/c', 'thumb')).toBe('/api/guide-images/a%20b%2Fc?size=thumb');
  });
});
