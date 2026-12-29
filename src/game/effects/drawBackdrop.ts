import type Phaser from 'phaser';
import { createRng } from '../../core/util/rng';

const SKY_TOP = 0x070318;
const SKY_BOTTOM = 0x3a0a55;
const SUN = 0xff2d78;
const FAR_CITY = 0x1b0b3a;
const NEAR_CITY = 0x0c0520;
const GROUND = 0x06030f;
const GRID = 0x22d3ee;
const TORII = 0x7a0f3a;

/** Fraction of the stage height at which the ground starts. */
export const HORIZON = 0.7;

/**
 * Paints the arena: a night sky, a striped sun, two layers of skyline, a torii
 * gate and a neon perspective floor. Seeded, so a resize redraws the same city.
 */
export function drawBackdrop(g: Phaser.GameObjects.Graphics, width: number, height: number): void {
  const horizon = Math.round(height * HORIZON);
  const centre = width / 2;
  const unit = Math.min(width, height * 2.2) / 100;
  g.clear();

  g.fillGradientStyle(SKY_TOP, SKY_TOP, SKY_BOTTOM, SKY_BOTTOM, 1).fillRect(0, 0, width, horizon);

  // Retro sun with horizontal cut-outs across its lower half.
  const sunRadius = Math.min(width * 0.2, horizon * 0.46);
  const sunY = horizon - sunRadius * 0.55;
  g.fillStyle(SUN, 0.16).fillCircle(centre, sunY, sunRadius * 1.25);
  g.fillStyle(SUN, 0.9).fillCircle(centre, sunY, sunRadius);
  g.fillStyle(SKY_BOTTOM, 1);
  for (let i = 0; i < 5; i++) {
    const stripeY = sunY + sunRadius * (0.08 + i * 0.19);
    g.fillRect(centre - sunRadius, stripeY, sunRadius * 2, sunRadius * (0.035 + i * 0.022));
  }

  drawSkyline(g, width, horizon, unit * 2.6, horizon * 0.42, FAR_CITY, 11, 0.35);
  drawSkyline(g, width, horizon, unit * 3.4, horizon * 0.27, NEAR_CITY, 29, 0.7);
  drawTorii(g, centre, horizon, Math.min(width * 0.26, horizon * 0.62));

  // Floor.
  g.fillStyle(GROUND, 1).fillRect(0, horizon, width, height - horizon);
  const depth = height - horizon;
  for (let i = 1; i <= 7; i++) {
    const y = horizon + depth * (i / 7) ** 2;
    g.lineStyle(1, GRID, 0.12 + 0.05 * i).lineBetween(0, y, width, y);
  }
  for (let i = -12; i <= 12; i++) {
    g.lineStyle(1, GRID, 0.22).lineBetween(centre + i * unit * 1.6, horizon, centre + i * unit * 11, height);
  }
  g.lineStyle(2, SUN, 0.9).lineBetween(0, horizon, width, horizon);
}

function drawSkyline(
  g: Phaser.GameObjects.Graphics,
  width: number,
  horizon: number,
  buildingWidth: number,
  maxHeight: number,
  colour: number,
  seed: number,
  windowAlpha: number,
): void {
  const rng = createRng(seed);
  const step = Math.max(8, buildingWidth);
  for (let x = -step * 0.5; x < width; x += step) {
    const w = step * (0.7 + rng() * 0.5);
    const h = maxHeight * (0.35 + rng() * 0.65);
    g.fillStyle(colour, 1).fillRect(x, horizon - h, w, h);
    const cell = Math.max(4, step / 5);
    for (let wy = horizon - h + cell; wy < horizon - cell; wy += cell * 1.6) {
      for (let wx = x + cell * 0.6; wx < x + w - cell; wx += cell * 1.4) {
        const roll = rng();
        if (roll > 0.62) {
          g.fillStyle(roll > 0.85 ? 0xff5fa2 : 0x5eead4, windowAlpha * 0.6).fillRect(wx, wy, cell * 0.55, cell * 0.7);
        }
      }
    }
  }
}

function drawTorii(g: Phaser.GameObjects.Graphics, centre: number, horizon: number, size: number): void {
  const half = size / 2;
  const post = size * 0.07;
  const top = horizon - size * 0.78;
  g.fillStyle(TORII, 1);
  g.fillRect(centre - half * 0.72, top, post, size * 0.78);
  g.fillRect(centre + half * 0.72 - post, top, post, size * 0.78);
  // Upper beam flares outward; the tie beam sits below it.
  g.fillPoints(
    [
      { x: centre - half * 1.08, y: top - post * 0.9 },
      { x: centre + half * 1.08, y: top - post * 0.9 },
      { x: centre + half, y: top + post * 0.5 },
      { x: centre - half, y: top + post * 0.5 },
    ],
    true,
  );
  g.fillRect(centre - half * 0.86, top + post * 2.2, half * 1.72, post * 0.8);
  g.fillStyle(0xff2d78, 0.55).fillRect(centre - half * 1.08, top - post * 0.9, half * 2.16, 2);
}
