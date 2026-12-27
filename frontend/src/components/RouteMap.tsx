import 'maplibre-gl/dist/maplibre-gl.css';
import type { FeatureCollection } from 'geojson';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Map, {
  Layer,
  Marker,
  NavigationControl,
  Popup,
  Source,
  type MapLayerMouseEvent,
  type MapRef,
} from 'react-map-gl/maplibre';
import type { CountedLevel, Place, Road, Route, Trip, TripRequest } from '../api/types';
import { COUNTED_LEVELS, RISK_COLORS, RISK_SIGNS } from '../lib/risk';
import { boundsOf, pointAtMile, riskStretches } from '../lib/routeLine';
import { addSignImages } from '../lib/signImages';
import { WIDE_SCREEN_PX } from '../theme';
import { CheckpointDetails } from './CheckpointDetails';
import './RouteMap.css';

/** MapLibre can't find its own worker script after bundling, so tell it where it is. */
const mapLibrary = import('maplibre-gl').then((library) => {
  library.setWorkerUrl(workerUrl);
  return library;
});

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron';
const USA = { longitude: -98, latitude: 39.5, zoom: 3.4 };
const CLICKABLE_LAYERS = ['checkpoints', 'route-hit-area'];
const ROUND_LINE = { 'line-cap': 'round', 'line-join': 'round' } as const;

interface Props {
  request: TripRequest | null;
  /** Shown until the trip with all routes arrives. */
  mainRoute: Road | null;
  trip: Trip | null;
  selected: Route | null;
  onSelect: (routeName: string) => void;
  /** More layers and markers, shown once the map is ready. */
  children?: ReactNode;
}

export function RouteMap({ request, mainRoute, trip, selected, onSelect, children }: Props) {
  const map = useRef<MapRef>(null);
  const [isReady, setIsReady] = useState(false);
  const [cursor, setCursor] = useState('');
  const [open, setOpen] = useState<{ route: string; index: number } | null>(null);

  // More weather can arrive several times. Only a new search should move the map.
  const roads: Road[] = useMemo(
    () => trip?.routes ?? (mainRoute ? [mainRoute] : []),
    [trip, mainRoute],
  );
  const latestRoads = useRef(roads);
  useEffect(() => {
    latestRoads.current = roads;
  }, [roads]);
  useEffect(() => {
    if (!isReady || !request) return;
    const ends = [request.origin, request.destination].map(toLinePoint);
    fit(map.current, boundsOf([ends, ...latestRoads.current.map((road) => road.line)]));
  }, [isReady, request, roads.length]);

  // A popup belongs to one route of one search, so it closes when either changes.
  const [shown, setShown] = useState({ request, routeName: selected?.name });
  if (shown.request !== request || shown.routeName !== selected?.name) {
    setShown({ request, routeName: selected?.name });
    setOpen(null);
  }

  const otherRoutes = useMemo(
    () => lines(roads.filter((road) => road !== selected)),
    [roads, selected],
  );
  const selectedStretches = useMemo(() => stretches(selected), [selected]);
  const checkpoints = useMemo(() => checkpointDots(selected), [selected]);
  const openCheckpoint =
    selected && open?.route === selected.name ? selected.checkpoints[open.index] : null;

  function handleClick({ features }: MapLayerMouseEvent) {
    const feature = features?.[0];
    if (feature?.layer.id === 'checkpoints' && selected) {
      setOpen({ route: selected.name, index: feature.properties.index });
    } else if (feature) {
      onSelect(feature.properties.name);
    }
  }

  return (
    <Map
      ref={map}
      mapLib={mapLibrary}
      initialViewState={USA}
      mapStyle={MAP_STYLE}
      // Not "onLoad": that waits for the whole background, which can be slow on the road.
      onStyleData={({ target }) => {
        addSignImages(target);
        setIsReady(true);
      }}
      interactiveLayerIds={isReady && trip ? CLICKABLE_LAYERS : undefined}
      onClick={handleClick}
      onMouseEnter={() => setCursor('pointer')}
      onMouseLeave={() => setCursor('')}
      cursor={cursor}
      dragRotate={false}
      style={{ width: '100%', height: '100%' }}
    >
      <NavigationControl position="top-right" showCompass={false} />

      {isReady && roads.length > 0 && (
        <>
          <Source id="other-routes" type="geojson" data={otherRoutes}>
            <Layer
              id="other-routes"
              type="line"
              layout={ROUND_LINE}
              paint={{ 'line-color': '#6f8189', 'line-width': 4, 'line-opacity': 0.7 }}
            />
            {/* Invisible, but wide enough to hit with a finger. */}
            <Layer
              id="route-hit-area"
              type="line"
              paint={{ 'line-color': '#000', 'line-width': 24, 'line-opacity': 0 }}
            />
          </Source>
          <Source id="selected-route" type="geojson" data={selectedStretches}>
            <Layer
              id="selected-route-edge"
              type="line"
              layout={ROUND_LINE}
              paint={{ 'line-color': '#10242a', 'line-width': 9 }}
            />
            <Layer
              id="selected-route"
              type="line"
              layout={ROUND_LINE}
              paint={{ 'line-color': ['get', 'color'], 'line-width': 6 }}
            />
          </Source>
          <Source id="checkpoints" type="geojson" data={checkpoints}>
            <Layer
              id="checkpoints"
              type="circle"
              paint={{
                'circle-color': ['get', 'color'],
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 3.5, 6, 7],
                'circle-stroke-color': '#fff',
                'circle-stroke-width': 1.5,
              }}
            />
          </Source>
          <Source id="checkpoint-signs" type="geojson" data={checkpoints}>
            <Layer
              id="checkpoint-signs"
              type="symbol"
              filter={['!=', ['get', 'sign'], '']}
              layout={{
                'icon-image': ['get', 'sign'],
                'icon-offset': [0, -17],
                'icon-padding': 0,
                // Where signs would overlap, only the most dangerous one is shown.
                'symbol-sort-key': ['get', 'signOrder'],
              }}
            />
          </Source>
          {roads.map((road) => road !== selected && <RouteName key={road.name} road={road} />)}
        </>
      )}

      {isReady && children}

      {request && (
        <>
          <PlaceMarker place={request.origin} label="Start" />
          <PlaceMarker place={request.destination} label="End" />
        </>
      )}

      {openCheckpoint && (
        <Popup
          longitude={openCheckpoint.lon}
          latitude={openCheckpoint.lat}
          offset={12}
          maxWidth="320px"
          closeOnClick={false}
          onClose={() => setOpen(null)}
        >
          <CheckpointDetails checkpoint={openCheckpoint} />
        </Popup>
      )}
    </Map>
  );
}

/** Written next to the middle of the line. */
function RouteName({ road }: { road: Road }) {
  const [longitude, latitude] = pointAtMile(road.line, road.miles / 2);
  return (
    <Marker
      longitude={longitude}
      latitude={latitude}
      anchor="bottom"
      offset={[0, -4]}
      style={{ pointerEvents: 'none' }}
    >
      <div
        style={{
          color: '#10242a',
          font: '700 14px/1.4 "Overpass Variable", sans-serif',
          textShadow: '0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff',
        }}
      >
        {road.name}
      </div>
    </Marker>
  );
}

function PlaceMarker({ place, label }: { place: Place; label: string }) {
  return (
    <Marker
      longitude={place.lon}
      latitude={place.lat}
      anchor="bottom"
      offset={[0, -10]}
      style={{ pointerEvents: 'none' }}
    >
      <div
        style={{
          padding: '3px 9px 1px',
          borderRadius: 6,
          background: '#10242a',
          color: '#fff',
          font: '700 13px/1.5 "Overpass Variable", sans-serif',
        }}
      >
        {label}
      </div>
    </Marker>
  );
}

function toLinePoint(place: Place): [number, number, number, number] {
  return [place.lon, place.lat, 0, 0];
}

function fit(map: MapRef | null, [west, south, east, north]: [number, number, number, number]) {
  const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // On wide screens, the form and the time panel cover parts of the map.
  const isWide = window.matchMedia(`(min-width: ${WIDE_SCREEN_PX}px)`).matches;
  const padding = isWide
    ? { top: 130, left: 60, right: 60, bottom: 230 }
    : { top: 120, left: 40, right: 40, bottom: 50 };
  // The map may have just been shown or changed its size.
  map?.resize();
  map?.fitBounds([west, south, east, north], { padding, duration: isCalm ? 0 : 900 });
}

function lines(routes: Road[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: routes.map(({ name, line }) => ({
      type: 'Feature',
      properties: { name },
      geometry: { type: 'LineString', coordinates: line.map(([lon, lat]) => [lon, lat]) },
    })),
  };
}

function stretches(route: Route | null): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: (route ? riskStretches(route) : []).map(({ risk, coordinates }) => ({
      type: 'Feature',
      properties: { color: RISK_COLORS[risk] },
      geometry: { type: 'LineString', coordinates },
    })),
  };
}

function checkpointDots(route: Route | null): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: (route?.checkpoints ?? []).map(({ lon, lat, risk }, index) => ({
      type: 'Feature',
      properties: {
        index,
        color: RISK_COLORS[risk],
        sign: RISK_SIGNS[risk] ?? '',
        signOrder: -COUNTED_LEVELS.indexOf(risk as CountedLevel),
      },
      geometry: { type: 'Point', coordinates: [lon, lat] },
    })),
  };
}
