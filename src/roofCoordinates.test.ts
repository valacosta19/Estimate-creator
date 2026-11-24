import { describe, expect, it } from 'vitest';
import { clientPointToSvg } from './roofCoordinates';

describe('roof canvas pointer mapping', () => {
  it('uses the inverse SVG screen transform so letterboxing does not move the selected point', () => {
    const svg = {
      getScreenCTM: () => ({ inverse: () => ({ scaleX: .1, scaleY: .1, offsetX: -5, offsetY: -2 }) }),
      createSVGPoint: () => ({
        x: 0,
        y: 0,
        matrixTransform(matrix: unknown) {
          const value = matrix as { scaleX: number; scaleY: number; offsetX: number; offsetY: number };
          return { x: this.x * value.scaleX + value.offsetX, y: this.y * value.scaleY + value.offsetY };
        }
      })
    };
    expect(clientPointToSvg(svg, 120, 70)).toEqual({ x: 7, y: 5 });
  });

  it('does not place a point when the SVG is not rendered', () => {
    const svg = { getScreenCTM: () => null, createSVGPoint: () => ({ x: 0, y: 0, matrixTransform: () => ({ x: 0, y: 0 }) }) };
    expect(clientPointToSvg(svg, 10, 10)).toBeNull();
  });
});
