import { useMemo, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { DivIcon, DomEvent } from 'leaflet';
import { Marker } from 'react-leaflet';
import { cn } from '@/lib/utils';

export function MapMarkerButton({ position, label, size, className, background, onOpen, children }: {
  position: [number, number];
  label: string;
  size: number;
  className?: string;
  background?: string;
  onOpen: () => void;
  children?: ReactNode;
}) {
  const { host, icon } = useMemo(() => {
    const host = document.createElement('div');
    DomEvent.disableClickPropagation(host);
    return { host, icon: new DivIcon({
      className: 'map-marker-button',
      html: host,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    }) };
  }, [size]);

  return (
    <>
      <Marker position={position} icon={icon} zIndexOffset={1000} interactive={false} keyboard={false} />
      {createPortal(
        <button type="button" title={label} aria-label={label}
          className={cn('pointer-events-auto grid cursor-pointer place-items-center border-2 border-white p-0 font-sans text-[10px] font-bold leading-none text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white', className)}
          style={{ background, width: size, height: size }}
          onClick={onOpen}>
          {children}
        </button>,
        host,
      )}
    </>
  );
}
