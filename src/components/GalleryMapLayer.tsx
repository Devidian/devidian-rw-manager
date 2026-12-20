import { useEffect, useMemo, useState } from 'react';
import { Camera } from 'lucide-react';
import { useMap, useMapEvents } from 'react-leaflet';
import { useTranslation } from 'react-i18next';
import { MapMarkerButton } from '@/components/MapMarkerButton';
import type { GalleryImage } from '@/lib/gallery';
import { playerToMapPosition } from '@/lib/mapCoordinates';
import { groupMapMarkers } from '@/lib/mapMarkerGroups';

export function GalleryMapFocus({ image, nativeTileSizeBlocks }: {
  image: GalleryImage;
  nativeTileSizeBlocks: number;
}) {
  const map = useMap();
  useEffect(() => {
    map.setView(playerToMapPosition(image, nativeTileSizeBlocks), map.getMaxZoom());
  }, [map, image, nativeTileSizeBlocks]);
  return null;
}

export function GalleryMapLayer({ images, nativeTileSizeBlocks, onOpen }: {
  images: GalleryImage[];
  nativeTileSizeBlocks: number;
  onOpen: (ids: string[]) => void;
}) {
  const { t } = useTranslation();
  const [zoom, setZoom] = useState<number>();
  const map = useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const groups = useMemo(() =>
    groupMapMarkers(images, (image) => image, map, zoom, nativeTileSizeBlocks, 22),
  [images, map, zoom, nativeTileSizeBlocks]);
  return groups.map(({ position, members }) => (
    <MapMarkerButton
      key={members[0].id}
      position={position}
      label={members.length > 1 ? t('gallery.cluster', { count: members.length }) : members[0].title || t('gallery.untitled')}
      size={22}
      className="rounded-full bg-primary text-primary-foreground"
      onOpen={() => onOpen(members.map(({ id }) => id))}
    >
      {members.length > 1 ? members.length : <Camera className="size-3" aria-hidden />}
    </MapMarkerButton>
  ));
}
