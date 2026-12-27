import type { CanvasSource } from 'maplibre-gl';
import { useEffect, useMemo, useState } from 'react';
import { Layer, Source, useMap, type SourceProps } from 'react-map-gl/maplibre';
import type { Heatmap, HeatLayerName } from '../api/types';
import { useSmoothNumber } from '../hooks/useSmoothNumber';
import { createHeatRaster, paintHeat, valuesAt } from '../lib/heatRaster';

const SOURCE = 'heat';

interface Props {
  /** More weather may arrive, but the grid must stay the same while this is on the map. */
  heatmap: Heatmap;
  layer: HeatLayerName;
  hour: number;
}

/**
 * Weather risk painted on a small canvas that the map stretches over the area.
 *
 * MapLibre's own heatmap shows how many points are close together, not their values.
 */
export function HeatLayer({ heatmap, layer, hour }: Props) {
  const { current: map } = useMap();
  const shownHour = useSmoothNumber(hour);
  const [raster] = useState(() => createHeatRaster(heatmap));
  const [canvas] = useState(() => {
    const element = document.createElement('canvas');
    element.width = raster.width;
    element.height = raster.height;
    return element;
  });
  // Under the names of cities, and so also under the routes.
  const firstNames = useMemo(
    () => map?.getStyle()?.layers.find(({ type }) => type === 'symbol')?.id,
    [map],
  );

  useEffect(() => {
    const image = new ImageData(raster.width, raster.height);
    paintHeat(raster, valuesAt(heatmap, layer, shownHour), image.data);
    canvas.getContext('2d')?.putImageData(image, 0, 0);

    // MapLibre reads the canvas again only when told to, so nothing runs while it stays the same.
    function refresh() {
      const source = map?.getSource<CanvasSource>(SOURCE);
      source?.play();
      source?.pause();
    }
    refresh();
    map?.on('moveend', refresh);
    return () => {
      map?.off('moveend', refresh);
    };
  }, [map, raster, canvas, heatmap, layer, shownHour]);

  // The library's types leave out canvas sources, but it passes them on to MapLibre.
  const source = { type: 'canvas', canvas, animate: false, coordinates: raster.corners };
  return (
    <Source id={SOURCE} {...(source as unknown as SourceProps)}>
      <Layer
        id="heat"
        type="raster"
        beforeId={firstNames}
        paint={{ 'raster-opacity': 0.55, 'raster-fade-duration': 0 }}
      />
    </Source>
  );
}
