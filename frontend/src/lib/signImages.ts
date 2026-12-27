import type { Map } from 'maplibre-gl';
import { RISK_SIGNS } from './risk';

const SIZE = 22;
/** Drawn larger than shown, to be sharp on phones. */
const SHARPNESS = 3;

/**
 * Give the map a picture of every warning sign.
 *
 * As text, the signs would need a font from the internet. While that is loading,
 * the map would keep showing the signs of the route that was selected before.
 */
export function addSignImages(map: Map) {
  for (const sign of Object.values(RISK_SIGNS)) {
    if (!map.hasImage(sign)) map.addImage(sign, draw(sign), { pixelRatio: SHARPNESS });
  }
}

function draw(sign: string): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * SHARPNESS;
  const context = canvas.getContext('2d')!;
  context.scale(SHARPNESS, SHARPNESS);
  context.font = '700 16px "Overpass Variable", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineWidth = 4;
  context.strokeStyle = '#fff';
  context.fillStyle = '#10242a';
  context.strokeText(sign, SIZE / 2, SIZE / 2);
  context.fillText(sign, SIZE / 2, SIZE / 2);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}
