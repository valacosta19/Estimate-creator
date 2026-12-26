import { describe, expect, it } from 'vitest';
import { closeOrthogonalPoints, edgesFromPoints, nearestPointOnEdges, orthogonalPoint, snapPoint, validOutline } from './geometry.js';

describe('orthogonal outline helpers', () => {
  it('snaps clicks to grid bounds', () => expect(snapPoint({ x: 17.8, y: .2 })).toEqual({ x: 17, y: 1 }));
  it('locks a new vertex to the dominant axis', () => {
    expect(orthogonalPoint({ x: 3, y: 3 }, { x: 9.2, y: 5.1 })).toEqual({ x: 9, y: 3 });
    expect(orthogonalPoint({ x: 3, y: 3 }, { x: 4, y: 10 })).toEqual({ x: 3, y: 10 });
  });
  it('adds a dogleg when an outline cannot close in one orthogonal segment', () => {
    expect(closeOrthogonalPoints([{x:2,y:2},{x:8,y:2},{x:8,y:7},{x:5,y:7}])).toEqual([{x:2,y:2},{x:8,y:2},{x:8,y:7},{x:5,y:7},{x:2,y:7}]);
  });
  it('builds closed, axis-aligned domain edges', () => {
    let id=0; const edges=edgesFromPoints([{x:2,y:2},{x:8,y:2},{x:8,y:7},{x:2,y:7}],true,()=>String(++id));
    expect(edges).toHaveLength(4); expect(edges.every(edge=>edge.start.x===edge.end.x||edge.start.y===edge.end.y)).toBe(true);
  });
  it('rejects overlapping and crossing outlines before pricing them', () => {
    const check = (points: number[][]) => validOutline(edgesFromPoints(points.map(([x,y]) => ({ x, y })), true));
    expect(check([[1,1],[5,1],[5,5]])).toBe(true);
    expect(check([[1,1],[1,5],[5,5]])).toBe(true);
    expect(check([[1,1],[5,1],[3,1],[3,4]])).toBe(false);
    expect(check([[1,1],[5,1],[5,6],[3,6],[3,3],[7,3],[7,8],[1,8]])).toBe(false);
  });
  it('projects downspouts onto the nearest segment', () => {
    const edges=edgesFromPoints([{x:2,y:2},{x:8,y:2}],false,()=> 'edge');
    expect(nearestPointOnEdges({x:5.2,y:2.8},edges)).toEqual({x:5.2,y:2});
    expect(nearestPointOnEdges({x:5,y:6},edges)).toBeNull();
  });
});
