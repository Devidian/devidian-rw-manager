import { type Map as LeafletMap } from 'leaflet';
import { playerToMapPosition } from '@/lib/mapCoordinates';

export function groupMapMarkers<T>(items: T[], coordinates: (item: T) => { x: number; z: number },
  map: Pick<LeafletMap, 'project'>, zoom: number | undefined, nativeTileSizeBlocks: number, threshold = 18) {
  type Group = {
    position: ReturnType<typeof playerToMapPosition>;
    x: number;
    y: number;
    members: T[];
    order: number;
  };
  const groups: Group[] = [];
  const buckets = new Map<string, Group[]>();
  for (const item of items) {
    const position = playerToMapPosition(coordinates(item), nativeTileSizeBlocks);
    const { x, y } = map.project(position, zoom);
    const column = Math.floor(x / threshold);
    const row = Math.floor(y / threshold);
    let match: Group | undefined;
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (const candidate of buckets.get(`${column + dx},${row + dy}`) ?? []) {
          if (Math.abs(candidate.x - x) < threshold && Math.abs(candidate.y - y) < threshold
            && (!match || candidate.order < match.order)) match = candidate;
        }
      }
    }
    if (match) {
      match.members.push(item);
    } else {
      const group = { position, x, y, members: [item], order: groups.length };
      const key = `${column},${row}`;
      const bucket = buckets.get(key) ?? [];
      bucket.push(group);
      buckets.set(key, bucket);
      groups.push(group);
    }
  }
  return groups;
}
