import type { Point } from '../shared/domain';

type SvgPointLike = { x: number; y: number; matrixTransform(matrix: unknown): Point };
type SvgLike = {
  createSVGPoint(): SvgPointLike;
  getScreenCTM(): { inverse(): unknown } | null;
};

export function clientPointToSvg(svg: SvgLike, clientX: number, clientY: number): Point | null {
  const matrix = svg.getScreenCTM();
  if (!matrix) return null;
  const point = svg.createSVGPoint();
  point.x = clientX;
  point.y = clientY;
  return point.matrixTransform(matrix.inverse());
}
