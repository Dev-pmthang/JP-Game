import * as T from 'three';
import type { BattleEvent, HitInfo } from '../../core/battle/types';
import { MOVE_TIERS } from '../../core/character/moveTier';
import type { StageCue } from '../../core/versus/protocol';
import type { StageHandle } from '../StageHandle';
import { cinema } from './engine/cine.js';
import { effects, ribbon, type Pair } from './engine/fx.js';
import { Fighter, type ClipName, type Placement } from './engine/paper.js';
import { powers, type PowerDesign } from './engine/power.js';
import { arena as shrine, type SpellLight } from './engine/stage.js';
import { CLIP_OF_TIER, stageMove, type Seat, type StageMove } from './moves';
import type { ArenaPlan } from './plan';

export interface ArenaStageOptions {
  plan: ArenaPlan;
  /** The player asked the system for less motion: no cut-ins, no set pieces, no camera moves. */
  reducedMotion: boolean;
  /** Share of the height, from the top, that the page covers. The fighters are sized to stand below it. */
  headroom?: number;
  onReady(): void;
  /** Called when the staging of a blow has gone far enough for the battle to go on. */
  onAttackAnimationComplete(): void;
  /** Called when the artwork cannot be loaded. The stage has drawn nothing and should be replaced. */
  onFail(cause: unknown): void;
}

const FOV = 26;
const HALF = Math.tan((FOV * Math.PI) / 360);
/** Distance at which the resting camera sees the painting exactly as painted. */
const DIST = 3.085 / HALF;
/** Eye height of the resting camera. */
const MID = 2.565;
/** Fighters stand no further apart than the lanterns of the painting. */
const WIDEST_HOME = 5.6;

const sat = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number): number => {
  const k = sat((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
const hex = (colour: string): number => Number.parseInt(colour.slice(1), 16);
const sign = (seat: Seat): number => (seat === 0 ? 1 : -1);

/** Contact almost stops the pose for a few frames while the effects keep running. */
const hold = (t: number, s: number, at: number): number => (t < at ? t : t < at + s ? at + (t - at) * 0.15 : t - s * 0.85);
/** A finisher drops into slow motion instead. */
const slow = (t: number, at: number): number => (t < at ? t : t < at + 0.6 ? at + (t - at) * 0.16 : t - 0.504);
/** The blade's ultimate lands three times and the target flinches each time. */
const again = (t: number, tier: number): number => (tier !== 2 || t < 0.7 ? t : t < 0.845 ? t - 0.125 : t - 0.27);

/** A shot names a point to look at and the places that must stay in the picture; the camera backs off until they do. */
interface Shot {
  /** Shots with the same key glide into each other; a new key is a cut. */
  key: string;
  yaw?: number;
  pitch?: number;
  near?: number;
  xs?: number[];
  /** Room kept on either side of each place. */
  b?: number;
  roll?: number;
  cx?: number;
  cy?: number;
}

/** A critically damped spring: the camera eases into a move as well as out of it. */
class Spring {
  private velocity = 0;
  constructor(public value = 0) {}
  jump(to: number): void {
    this.value = to;
    this.velocity = 0;
  }
  follow(to: number, stiffness: number, gap: number): number {
    const e = Math.exp(-stiffness * gap);
    const d = this.value - to;
    const c = (this.velocity + stiffness * d) * gap;
    this.velocity = (this.velocity - stiffness * c) * e;
    this.value = to + (d + c) * e;
    return this.value;
  }
}

function uniform<V>(mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>, name: string): V {
  const slot = mesh.material.uniforms[name];
  if (!slot) throw new Error(`The fighter's material has no "${name}"`);
  return slot.value as V;
}

/**
 * The jointed arena: two full-body paintings moved by joints in front of the
 * shrine laid out in depth. Like every stage it only plays back what the
 * battle has decided; the tier of a move comes from the skill the battle names.
 *
 * Throws when WebGL 2 is not available, so the caller can use another stage.
 */
export function createArenaStage(parent: HTMLElement, options: ArenaStageOptions): StageHandle {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' });
  if (!context) throw new Error('WebGL 2 is not available');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';

  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const camera = new T.PerspectiveCamera(FOV, 1, 1, 60);
  camera.position.z = 30;
  const scene = new T.Scene();
  const lite = options.reducedMotion;
  const url = (path: string): string => new URL(path, document.baseURI).href;

  const temple = shrine(scene, MID, DIST, (layer) => url(`${options.plan.layers}/${layer}.webp`));
  // Effects are painted on one plane between the fighters, so they stay on target as the camera swings.
  // Mirroring the plane lets either fighter's effects play from either side.
  const paintLayer = new T.Group();
  paintLayer.scale.z = 0.02;
  scene.add(paintLayer);
  const fx = effects(paintLayer);
  const cine = cinema(paintLayer);
  const arc = ribbon(paintLayer);

  const plans = [options.plan.fighters.left, options.plan.fighters.right] as const;
  const kind: Pair<Seat> = [plans[0].rig, plans[1].rig];
  // A fighter painted in one piece draws its own moves, from either side. The two jointed ones use the set pieces made for them.
  const heroOf = (seat: Seat): PowerDesign | null => {
    const cutout = plans[seat].cutout;
    if (!cutout) return null;
    return { c1: hex(cutout.colours[0]), c2: hex(cutout.colours[1]), way: cutout.way, skill: cutout.shape, bit: cutout.bit };
  };
  const hero: Pair<PowerDesign | null> = [heroOf(0), heroOf(1)];
  const power = [hero[0] ? powers(paintLayer) : null, hero[1] ? powers(paintLayer) : null] as const;
  const aim = new T.Vector3();
  let actors: Pair<Fighter> | null = null;
  let lights: Pair<{ rim: T.Vector3; hue: T.Color; key: T.Vector4 }> | null = null;

  let destroyed = false;
  let frame = 0;
  let width = 10;
  let zoom = 1;
  let previous = -1e4;
  /** Slow devices step down in resolution, judged on the median of 45 frames. */
  let slowTier = 0;
  let gaps: number[] = [];

  let phase: 'idle' | 'reveal' | 'end' = 'idle';
  let move: StageMove | null = null;
  let stamp = 0;
  let reported = true;
  let winner = -1;
  let downed = false;
  const waiting: (BattleEvent | StageCue)[] = [];

  // Camera.
  const camP = new T.Vector3();
  const camL = new T.Vector3();
  const springP = [new Spring(), new Spring(), new Spring()] as const;
  const springL = [new Spring(), new Spring(), new Spring()] as const;
  const tilt = new Spring();
  const lookAt = new T.Vector3();
  const eye = new T.Vector3();
  let shotKey = '';
  let blur = 0;
  /** The pointer moves the eye a little, which is what sells the depth. */
  const peek = { x: 0, y: 0, tx: 0, ty: 0 };

  const cast: SpellLight = { k: 0, dark: 0, x: 0, c: 0xffffff };
  const warm = new T.Color(1, 0.66, 0.36);
  const tint = new T.Color();
  const gem = new T.Vector3();

  function shoot(shot: Shot, gap: number, sx: number, sy: number): void {
    const { key, yaw = 0, pitch = 0, near = 1, xs, b = 1.5, roll = 0, cx = 0 } = shot;
    const cy = shot.cy ?? MID - (1 - near) * 1.2;
    const c = Math.cos(yaw);
    const n = Math.sin(yaw);
    const h = HALF * camera.aspect;
    let R = DIST * near;
    let s = 0;
    if (xs) {
      for (let k = 0; k < 120; k++) {
        let lo = -1e9;
        let hi = 1e9;
        let fits = true;
        for (const x of xs) {
          const d = R - x * n;
          lo = Math.max(lo, x * c + b * zoom - d * h);
          hi = Math.min(hi, x * c - b * zoom + d * h);
          if ((cy + 0.22) / d > HALF || (4.62 * zoom - cy) / d > HALF) fits = false;
        }
        if (lo <= hi && fits) {
          s = Math.max(lo, Math.min(hi, 0));
          break;
        }
        s = (lo + hi) / 2;
        R *= 1.01;
      }
    }
    lookAt.set(cx + c * s, cy, -n * s);
    eye.set(n * Math.cos(pitch), Math.sin(pitch), c * Math.cos(pitch)).multiplyScalar(R).add(lookAt);
    const cut = key !== shotKey;
    shotKey = key;
    if (lite) {
      peek.x = peek.y = 0;
    } else {
      peek.x += (peek.tx - peek.x) * (1 - Math.exp(-gap * 5));
      peek.y += (peek.ty - peek.y) * (1 - Math.exp(-gap * 5));
    }
    const goalP = [eye.x, eye.y, eye.z] as const;
    const goalL = [lookAt.x, lookAt.y, lookAt.z] as const;
    for (const axis of [0, 1, 2] as const) {
      if (cut) {
        springP[axis].jump(goalP[axis]);
        springL[axis].jump(goalL[axis]);
      } else {
        springP[axis].follow(goalP[axis], 13, gap);
        springL[axis].follow(goalL[axis], 13, gap);
      }
    }
    if (cut) tilt.jump(roll);
    else tilt.follow(roll, 13, gap);
    camP.set(springP[0].value, springP[1].value, springP[2].value);
    camL.set(springL[0].value, springL[1].value, springL[2].value);
    camera.position.copy(camP);
    camera.position.x += sx + peek.x * 0.95;
    camera.position.y = Math.max(0.7, camera.position.y + sy + peek.y * 0.42);
    camera.lookAt(camL.x + sx, camL.y + sy, camL.z);
    camera.rotateZ(tilt.value);
  }

  function resize(): void {
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    if (!w || !h) return;
    zoom = Math.min(1.16, tallest, (w / h) * (w < 560 ? 0.58 : 0.44));
    width = (6.17 * w) / h;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite || slowTier ? 1.25 : 2));
    renderer.setSize(w, h, false);
    previous = -1e4;
  }
  // The resting camera sees from just under the floor to 5.65 above it; a fighter with its weapon is 4.62 tall at size 1.
  const tallest = (5.65 - 6.17 * Math.max(0, Math.min(0.5, options.headroom ?? 0))) / 4.62;
  const observer = new ResizeObserver(resize);

  function pace(ms: number): void {
    if (lite || slowTier || ms > 250 || ms < 1) return;
    gaps.push(ms);
    if (gaps.length < 45) return;
    const median = gaps.sort((a, b) => a - b)[22] ?? 0;
    gaps = [];
    if (median > 24) {
      slowTier++;
      resize();
    }
  }

  /** Cards turn most of the way towards the camera, so a swinging shot never shows them edge on. */
  const facing = (): number => Math.atan2(camP.x - camL.x, camP.z - camL.z) * 0.55;

  /** Light on a fighter: sunset rim from the middle of the stage, a flickering lantern, and whatever spell is going off. */
  function light(seat: Seat, x: number, time: number): void {
    if (!lights) return;
    const u = lights[seat];
    const k = lite ? 0 : 1;
    const s = sign(seat);
    const toward = Math.sign(cast.x - x) || s;
    const f = temple.flicker(seat, time);
    u.rim.set(s * 0.75, 0.66, k * (0.95 - 0.5 * cast.dark));
    u.hue.copy(warm).lerp(tint.set(cast.c), sat(cast.k * 2));
    u.key.set(cast.k > 0.03 ? toward : -s, cast.k > 0.03 ? 0.15 : 0.25, k * (0.1 * f + 0.75 * cast.k), k * (0.05 * f + 0.35 * cast.k));
  }

  function place(
    pair: Pair<Fighter>,
    seat: Seat,
    name: ClipName | null,
    t: number,
    hurt: number | null,
    time: number,
    gap: number,
    x: number,
    travel: number,
  ): Placement {
    const actor = pair[seat];
    const s = sign(seat);
    actor.view = Math.atan2(camP.x - camL.x, camP.z - camL.z);
    light(seat, x + s * actor.p.go * travel, time);
    actor.set(name, t, hurt, time, gap);
    return actor.place(x + s * actor.p.go * travel, zoom, facing(), gap, lite);
  }

  function finishMove(): void {
    if (reported) return;
    reported = true;
    options.onAttackAnimationComplete();
  }

  function loop(t: number): void {
    if (destroyed) return;
    frame = requestAnimationFrame(loop);
    const pair = actors;
    if (!pair || document.hidden) return;
    if (t - previous < (lite ? 30 : slowTier ? 11 : 6)) return;

    if (phase === 'reveal' && move) {
      if (t - stamp >= move.doneMs) finishMove();
      if (t - stamp >= move.showMs) phase = 'idle';
    }
    parent.dataset.move = phase === 'reveal' && move ? MOVE_TIERS[move.tier] : phase;

    const show = phase === 'reveal' && move !== null;
    const end = phase === 'end';
    const T0 = (t - stamp) / 1000;
    const gap = Math.min(0.05, Math.max(0, (t - previous) / 1000));
    const time = t * 0.001;
    const aspect = parent.clientWidth / Math.max(1, parent.clientHeight);
    pace(t - previous);
    previous = t;

    const a: Seat = show && move ? move.attacker : 0;
    const top = show && move ? move.tier : 0;
    const lead = show && move ? move.lead : 0;
    const at = show && move ? move.at : 0.565;
    const hit: Pair<number> = show ? [a === 0 ? 1 : 0, a === 1 ? 1 : 0] : [0, 0];
    const tier: Pair<number> = [hit[0] ? top : 0, hit[1] ? top : 0];
    const clip = CLIP_OF_TIER[top];
    const names: Pair<ClipName> = [hit[0] ? clip : 'Attack', hit[1] ? clip : 'Attack'];
    const fin = top > 2;
    const raw = T0 - lead;
    const ht = lite || !show ? raw : fin ? slow(raw, at) : hold(raw, top > 1 ? 0.12 : 0.07, 0.575);
    const dt = fin ? ht : raw;
    if (show) downed = fin;
    else if (!end) downed = false;

    const X = Math.min(width * 0.315, WIDEST_HOME);
    const home: Pair<number> = [-X, X];
    const melee = kind[a] === 0;
    // A blade runs up to its target, and its finisher runs straight through. A staff only steps forward.
    const travelOf = (seat: Seat): number =>
      kind[seat] === 1 ? Math.max(0, (2 * X - 3.1 * zoom) * 0.22) : fin && seat === a ? 2 * X + 2.7 * zoom : Math.max(0, 2 * X - 2.55 * zoom);
    const travel: Pair<number> = [travelOf(0), travelOf(1)];

    const placeSeat = (seat: Seat): Placement => {
      const foe = other(seat);
      const lost = end && winner === foe;
      const won = end && winner === seat;
      const fall = fin && seat !== a;
      const hurt = show && hit[foe] ? again(ht - at + 0.565, kind[foe] === 1 ? 0 : tier[foe]) : null;
      const name: ClipName | null = show && hit[seat] ? names[seat] : won ? 'Victory' : lost || (fall && ht > at) ? 'Defeat' : null;
      const clock = fall ? ht - at : lost && downed ? 9 : won || lost ? T0 : ht;
      return place(pair, seat, name, clock, hurt, time, gap, home[seat], (show && !hit[seat]) || end ? zoom * 1.2 : travel[seat]);
    };
    const places: Pair<Placement> = [placeSeat(0), placeSeat(1)];
    pair[0].front(a === 0);
    pair[1].front(a === 1);

    // The effects know the blade on the left and the staff on the right. Any other arrangement is drawn mirrored.
    const lead0: Seat | -1 = show ? a : end && (winner === 0 || winner === 1) ? winner : -1;
    const mirrored = lead0 !== -1 && !hero[lead0] && kind[lead0] !== lead0;
    paintLayer.scale.x = mirrored ? -1 : 1;
    const flip = mirrored ? -1 : 1;
    const swap = <V>(values: Pair<V>): Pair<V> => (mirrored ? [values[1], values[0]] : values);
    const seen: Pair<Placement> = mirrored
      ? [{ x: -places[1].x, ground: places[1].ground }, { x: -places[0].x, ground: places[0].ground }]
      : places;
    const staff: Seat | -1 = kind[a] === 1 ? a : kind[other(a)] === 1 ? other(a) : -1;
    if (staff !== -1) pair[staff].tip(gem);
    const gemSeen = { x: gem.x * flip, y: gem.y };
    const winnerSeen = winner < 0 ? -1 : mirrored ? 1 - winner : winner;

    const [sx, sy] = fx({
      time,
      width,
      zoom,
      x: X,
      lite,
      art: false,
      show,
      dt: end ? T0 : dt,
      hit: fin || hero[a] ? [0, 0] : swap(hit),
      tier: swap(tier),
      names: swap(names),
      places: seen,
      end,
      winner: end ? winnerSeen : -1,
      gem: gemSeen,
    });
    // The arc is swept from the clip itself, so it always matches the blade.
    const blade = pair[a];
    arc(
      show && melee && !hero[a] && !lite && ht > 0.38,
      sat(blade.swing / 9) * (dt < 0.36 ? 0 : 1),
      (u, out, n) => blade.blade(clip, ht - (1 - u) * 0.085, out, n, -X, travel[a], zoom),
      top > 1 ? 0xff2f77 : 0xff5b93,
      0xffe3ee,
    );
    const [cx, cy] = cine({
      z: zoom,
      width,
      aspect,
      tier: show && !lite && !hero[a] ? top : 0,
      side: kind[a],
      t: dt,
      T: T0,
      places: seen,
      home,
      gem: gemSeen,
    });

    let px = 0;
    let py = 0;
    for (const seat of [0, 1] as const) {
      const draw = power[seat];
      if (!draw) continue;
      const on = show && seat === a && !lite;
      if (on) pair[seat].tip(aim);
      const [u, v] = draw({ hero: hero[seat], on, tier: top, side: seat, t: dt, T: T0, z: zoom, width, aspect, places, home, gem: aim });
      px += u;
      py += v;
    }

    // Spells light the floor and both fighters, and the shrine falls into shade behind them.
    const f0 = dt - at;
    const live = show && !lite;
    cast.k = live ? Math.max(f0 > 0 ? Math.exp(-f0 * 4.5) : 0, 0.35 * smooth(0.1, 0.45, dt) * (f0 < 0 ? 1 : 0) * (top ? 1 : 0.4)) : 0;
    cast.c = hero[a]?.c1 ?? (kind[a] === 1 ? 0x7f6bff : 0xff5f97);
    cast.x = f0 > 0 ? places[other(a)].x : places[a].x;
    cast.dark = live ? smooth(0, 0.3, dt) * (1 - smooth(0.9, 1.5, dt)) * (top ? 1 : 0.45) : 0;

    const frameShot = (): Shot => {
      const S = sign(a);
      const z = zoom;
      const xs = [places[0].x, places[1].x];
      const settle = 1 - smooth(1.0, 1.8, dt);
      // The painting is flat, so shots lean on distance, tilt and cuts more than on orbiting.
      if (end) {
        const side = winner < 0 ? 0 : winner === 1 ? 1 : -1;
        const victor = winner === 1 ? places[1].x : places[0].x;
        return {
          key: 'end',
          yaw: side * 0.1 * smooth(0.1, 1.6, T0),
          near: 1 - 0.1 * smooth(0, 1.6, T0) * Math.abs(side),
          xs: downed && winner >= 0 ? [victor, 0] : xs,
        };
      }
      if (!show) return { key: 'idle', yaw: 0.075 * Math.sin(time * 0.38), pitch: 0.012 * Math.sin(time * 0.29), xs };
      if (top === 0) {
        return { key: 'idle', yaw: S * 0.17 * smooth(0.05, 0.4, dt) * settle, near: 1 - 0.12 * settle, roll: -S * 0.03 * settle * smooth(0.3, 0.55, dt), xs };
      }
      if (top === 1) {
        return {
          key: 'idle',
          yaw: S * (-0.16 * smooth(0.0, 0.22, dt) * (1 - smooth(0.26, 0.5, dt)) + 0.22 * smooth(0.28, 0.55, dt) * settle),
          pitch: 0.06,
          near: 1 - 0.16 * settle,
          roll: S * (0.05 * smooth(0, 0.2, dt) * (1 - smooth(0.28, 0.45, dt)) - 0.05 * smooth(0.3, 0.55, dt) * settle),
          xs,
        };
      }
      if (dt < 0 || (fin && dt < 0.42 && melee) || (!fin && dt < 0.17)) {
        return { key: 'close', yaw: S * (0.22 - 0.14 * sat(T0 / 1.5)), pitch: -0.02, near: 0.66 - 0.1 * sat(T0 / 1.5), roll: S * 0.07, cx: home[a] + S * 0.35 * z, cy: 2.75 * z };
      }
      if (!fin) {
        return {
          key: 'land',
          yaw: S * (-0.16 + 0.36 * smooth(0.25, 0.6, dt) - 0.14 * smooth(1.3, 2.1, dt)),
          pitch: 0.03 + 0.03 * smooth(0.3, 0.6, dt),
          near: 1.04 - 0.18 * smooth(0.3, 0.58, dt) + 0.12 * smooth(1.3, 2.0, dt),
          roll: S * (0.045 - 0.1 * smooth(0.35, 0.58, dt) + 0.055 * smooth(1.2, 1.9, dt)),
          xs,
        };
      }
      if (!melee) {
        return dt < at - 0.02
          ? { key: 'sky', yaw: -S * (0.14 - 0.1 * smooth(0, 1.3, dt)), pitch: -0.03, near: 1.12, cy: 3.1, xs }
          : { key: 'ko', yaw: S * (0.2 - 0.1 * smooth(1.4, 2.6, dt)), pitch: 0.06, near: 0.9, roll: 0.05 * settle, xs };
      }
      return dt < 1.14
        ? { key: 'dash', yaw: S * 0.08 * smooth(0.5, 1.1, dt), pitch: 0.03, near: 1, xs: [...home, places[a].x] }
        : { key: 'ko', yaw: S * (0.26 - 0.12 * smooth(1.3, 2.6, dt)), pitch: 0.04, near: 0.72, roll: -0.05 * settle, xs: [places[a].x, places[other(a)].x], b: 1.35 };
    };

    const view: Shot = lite ? { key: 'flat', pitch: 0, xs: home } : frameShot();
    const sharp = view.key === 'close' ? 1 : (view.near ?? 1) < 0.92 ? 0.45 : 0.12;
    blur += (sharp - blur) * (view.key === shotKey ? 1 - Math.exp(-gap * 7) : 1);
    // During a big move the shrine gives way to the fighter's own world.
    const hidden = live && top > 1 && T0 > 0.95 && T0 < (fin ? 3.3 : 2.4);
    temple.draw(!hidden, time, blur, cast, lite);
    shoot(view, gap, (sx + cx) * flip + px, sy + cy + py);
    renderer.render(scene, camera);
  }

  /** Every effect is compiled before the first blow, otherwise the first ultimate would stutter. */
  let warming: Promise<unknown> = Promise.resolve();
  function preheat(): void {
    const was: [T.Object3D, boolean][] = [];
    scene.traverse((object) => {
      was.push([object, object.visible]);
      object.visible = true;
    });
    const done = renderer.compileAsync(scene, camera);
    for (const [object, visible] of was) object.visible = visible;
    warming = done.catch(() => undefined);
  }

  /** The number the battle decided, shown over the fighter who was struck at the moment the blow lands. */
  const numbers = new Set<HTMLElement>();
  function showDamage(hit: HitInfo, staged: StageMove): void {
    if (hit.hpLost <= 0) return;
    const number = document.createElement('div');
    number.className = 'arena-damage';
    number.dataset.side = hit.target;
    number.dataset.tier = MOVE_TIERS[staged.tier];
    number.textContent = `−${hit.damage}`;
    const lands = staged.lead + staged.at;
    number.style.animationDelay = `${lands}s`;
    numbers.add(number);
    parent.append(number);
    window.setTimeout(() => {
      number.remove();
      numbers.delete(number);
    }, (lands + 1.6) * 1000);
  }

  function play(event: BattleEvent | StageCue): void {
    if (event.type === 'answerResolved') {
      // A blow that arrives while another is still being shown takes the stage; the earlier one counts as shown.
      finishMove();
      move = stageMove(event.resolution.hit, lite);
      showDamage(event.resolution.hit, move);
      phase = 'reveal';
      stamp = performance.now();
      reported = false;
    } else if (event.type === 'battleEnded') {
      finishMove();
      phase = 'end';
      winner = event.result.winner === 'left' ? 0 : event.result.winner === 'right' ? 1 : -1;
      stamp = performance.now();
    }
  }

  const onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse') return;
    const box = parent.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const unit = (x: number): number => Math.max(-1, Math.min(1, x));
    peek.tx = unit(((event.clientX - box.left) / box.width) * 2 - 1);
    peek.ty = -unit(((event.clientY - box.top) / box.height) * 2 - 1);
  };
  const onPointerLeave = (): void => {
    peek.tx = peek.ty = 0;
  };
  const onContextLost = (event: Event): void => event.preventDefault();

  const loader = new T.TextureLoader();
  const loaded: T.Texture[] = [];
  const load = async (path: string): Promise<T.Texture> => {
    const texture = await loader.loadAsync(url(path));
    texture.colorSpace = T.NoColorSpace;
    loaded.push(texture);
    return texture;
  };
  // Both paintings and the shrine load before the first frame, so nothing pops in.
  Promise.all([Promise.all(plans.map((fighter) => Promise.all([load(fighter.layers), load(fighter.relief)]))), temple.ready])
    .then(([art]) => {
      if (destroyed) return;
      const build = (seat: Seat): Fighter => {
        const [map, relief] = art[seat] as [T.Texture, T.Texture];
        map.premultiplyAlpha = true;
        map.anisotropy = 4;
        map.needsUpdate = true;
        const cutout = plans[seat].cutout;
        if (cutout) {
          const [c1, c2] = cutout.colours;
          return new Fighter(scene, kind[seat], map, relief, { way: cutout.way, c1: hex(c1), c2: hex(c2), face: cutout.facing === 'right' ? 1 : -1, foot: cutout.foot, side: seat, frames: cutout.frames });
        }
        // A jointed painting drawn for the other side is mirrored to face its opponent.
        return new Fighter(scene, kind[seat], map, relief, undefined, kind[seat] === seat ? 1 : -1);
      };
      const pair: Pair<Fighter> = [build(0), build(1)];
      const lightOf = (fighter: Fighter) => ({
        rim: uniform<T.Vector3>(fighter.body, 'rim'),
        hue: uniform<T.Color>(fighter.body, 'hue'),
        key: uniform<T.Vector4>(fighter.body, 'key'),
      });
      lights = [lightOf(pair[0]), lightOf(pair[1])];
      actors = pair;

      parent.prepend(canvas);
      parent.dataset.renderer = 'arena';
      observer.observe(parent);
      resize();
      parent.addEventListener('pointermove', onPointerMove);
      parent.addEventListener('pointerleave', onPointerLeave);
      canvas.addEventListener('webglcontextlost', onContextLost);
      stamp = performance.now();
      if (!lite) preheat();
      for (const event of waiting.splice(0)) play(event);
      frame = requestAnimationFrame(loop);
      options.onReady();
    })
    .catch((cause: unknown) => {
      if (!destroyed) options.onFail(cause);
    });

  function release(): void {
    scene.traverse((object) => {
      if (!(object instanceof T.Mesh)) return;
      (object.geometry as T.BufferGeometry).dispose();
      const materials = (Array.isArray(object.material) ? object.material : [object.material]) as T.Material[];
      for (const material of materials) {
        if (material instanceof T.ShaderMaterial) {
          for (const slot of Object.values(material.uniforms)) if (slot.value instanceof T.Texture) slot.value.dispose();
        }
        material.dispose();
      }
    });
    for (const texture of loaded) texture.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return {
    handleEvent(event) {
      if (destroyed) return;
      if (actors) play(event);
      else waiting.push(event);
    },
    impactDelayMs(hit) {
      const staged = stageMove(hit, lite);
      return (staged.lead + staged.at) * 1000;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      parent.removeEventListener('pointermove', onPointerMove);
      parent.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.remove();
      for (const number of numbers) number.remove();
      numbers.clear();
      delete parent.dataset.renderer;
      delete parent.dataset.move;
      // The renderer is still looking at the materials while it compiles them; they are let go once it has finished.
      void warming.then(release);
    },
  };
}
