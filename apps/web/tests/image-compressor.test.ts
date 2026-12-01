import { describe, expect, it } from 'vitest';
import {
  computeSavedPercent,
  computeTargetDimensions,
  formatBytes,
  outputFilename,
} from '@/lib/imageCompressor';

describe('imageCompressor helpers', () => {
  it('computes target dimensions across original, percentage, and max-dimension modes', () => {
    expect(
      computeTargetDimensions(1920, 1080, {
        resizeMode: 'original',
        maxWidth: 800,
        maxHeight: 600,
        scalePercent: 50,
      })
    ).toEqual({ width: 1920, height: 1080 });

    expect(
      computeTargetDimensions(1000, 500, {
        resizeMode: 'percentage',
        maxWidth: 800,
        maxHeight: 600,
        scalePercent: 50,
      })
    ).toEqual({ width: 500, height: 250 });

    // Scales down proportionally without upscaling smaller images
    expect(
      computeTargetDimensions(1920, 1080, {
        resizeMode: 'max-dimension',
        maxWidth: 960,
        maxHeight: 960,
        scalePercent: 100,
      })
    ).toEqual({ width: 960, height: 540 });

    expect(
      computeTargetDimensions(400, 300, {
        resizeMode: 'max-dimension',
        maxWidth: 1920,
        maxHeight: 1080,
        scalePercent: 100,
      })
    ).toEqual({ width: 400, height: 300 });
  });

  it('builds output filenames with target extension', () => {
    expect(outputFilename('hero.banner.png', 'webp')).toBe('hero.banner.webp');
    expect(outputFilename('photo.png', 'jpeg')).toBe('photo.jpg');
    expect(outputFilename('noext', 'png')).toBe('noext.png');
  });

  it('formats byte sizes and savings percentages accurately', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(1024 * 1024 * 2.5)).toBe('2.50 MB');
    expect(computeSavedPercent(1000, 250)).toBe(75);
    expect(computeSavedPercent(100, 125)).toBe(-25);
    expect(computeSavedPercent(0, 0)).toBe(0);
  });
});
