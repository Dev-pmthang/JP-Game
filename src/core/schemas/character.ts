import { z } from 'zod';
import { LocalizedTextSchema } from './localized';
import { QUESTION_CATEGORIES } from './question';

export const ELEMENTS = ['fire', 'ice', 'lightning', 'slash', 'arcane', 'beam'] as const;
export type ElementType = (typeof ELEMENTS)[number];

const HexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected a colour like #ff3b6b');

export const SkillSchema = z.object({
  id: z.string().min(1),
  name: LocalizedTextSchema,
  element: z.enum(ELEMENTS),
  /** Key of a registered visual effect. Unknown keys fall back to the element's default effect. */
  effect: z.string().default(''),
  /** A skill scales damage; it never carries a damage number of its own. */
  damageMultiplier: z.number().positive().default(1),
  sound: z.string().optional(),
  /**
   * When the skill is used: on any hit, on a critical hit (the special move),
   * once a combo is running, as the ultimate move, or as the finisher: the
   * blow that knocks the opponent out. A finisher only names and stages that
   * blow; its damage was already decided by the move that earned it.
   */
  trigger: z.enum(['normal', 'critical', 'combo', 'ultimate', 'finisher']).default('normal'),
});
export type Skill = z.infer<typeof SkillSchema>;

const AnimationClipSchema = z.object({
  frames: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
  frameRate: z.number().positive().default(10),
  repeat: z.number().int().default(0),
});

export const ANIMATION_STATES = ['idle', 'attack', 'skill', 'hit', 'victory', 'defeat'] as const;
export type AnimationState = (typeof ANIMATION_STATES)[number];

/** The rig key of a painting in one piece. */
export const CUTOUT_RIG = 'cutout';
export const CUTOUT_SHAPES = ['cyclone', 'fan', 'rain', 'rise', 'rings'] as const;
export const CUTOUT_BITS = ['petal', 'leaf', 'feather', 'drop', 'ember', 'shard', 'bolt', 'glow', 'spark', 'star', 'ink', 'flame'] as const;

/** Frames of one move and when each begins, as a share of the move from 0 to 1. */
const FrameRunSchema = z
  .object({ frames: z.array(z.number().int().min(0)).min(1), at: z.array(z.number().min(0).max(1)).min(1) })
  .refine((run) => run.frames.length === run.at.length, { message: 'frames and at must be the same length' });

/** A sheet of drawn poses for a fighter animated frame by frame: every frame on the same canvas, numbered row by row. */
export const FrameSheetSchema = z.object({
  /** The sheet, from the site root. */
  sheet: z.string().min(1),
  /** Size of one frame in pixels. */
  size: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  columns: z.number().int().positive(),
  count: z.number().int().positive(),
  /** Where the feet are in a frame, in pixels from its top left. */
  origin: z.tuple([z.number().nonnegative(), z.number().nonnegative()]),
  /** Height of the standing figure in pixels. */
  height: z.number().positive(),
  /** The frames shown standing still, after winning and after falling. */
  stand: z.number().int().min(0),
  cheer: z.number().int().min(0),
  down: z.number().int().min(0),
  attack: FrameRunSchema,
  /** Without these the skill plays the attack, the big moves play the skill, and a blow bends the standing frame. */
  skill: FrameRunSchema.optional(),
  ultimate: FrameRunSchema.optional(),
  hit: FrameRunSchema.optional(),
});
export type FrameSheet = z.infer<typeof FrameSheetSchema>;

/** A fighter painted in one piece: where it stands in its picture and what its moves look like. */
export const CutoutSchema = z.object({
  /** `slash` runs up to the target and strikes; `shot` stays back and throws. */
  way: z.enum(['slash', 'shot']),
  /** Where the feet are, in pixels from the left edge of the painting. */
  foot: z.number().nonnegative(),
  /** Which way the painted figure looks. It is mirrored when it has to face the other way. */
  facing: z.enum(['left', 'right']),
  /** The shape of the skill; the ultimate and the finisher build on it. */
  shape: z.enum(CUTOUT_SHAPES),
  /** What the air fills with. */
  bit: z.enum(CUTOUT_BITS),
  /** The two colours of the fighter's effects. */
  colours: z.tuple([HexColor, HexColor]),
  /** Drawn frames for its moves. Without them the painting itself is bent into each pose. */
  frames: FrameSheetSchema.optional(),
});
export type Cutout = z.infer<typeof CutoutSchema>;

export const CharacterVisualSchema = z.object({
  /** `procedural` is drawn by code. `spritesheet` / `atlas` load custom art. */
  type: z.enum(['procedural', 'spritesheet', 'atlas']).default('procedural'),
  palette: z.object({
    primary: HexColor,
    secondary: HexColor,
    glow: HexColor,
    hair: HexColor.optional(),
    skin: HexColor.optional(),
  }),
  /** Options for the procedural drawing. Ignored by sprite-based characters. */
  style: z
    .object({
      hair: z.enum(['spiky', 'long', 'ponytail']).default('spiky'),
      weapon: z.enum(['katana', 'staff', 'gauntlet']).default('katana'),
    })
    .prefault({}),
  /** A small square picture for lists. Path from the site root, like the sheet. */
  portrait: z.string().optional(),
  /** A full-length picture for the fighters page. */
  fullBody: z.string().optional(),
  /**
   * What the frames of the sheet show. `full` is the whole figure, feet at the
   * bottom of the frame. `bust` is a close-up from the waist up: it is drawn
   * larger, rising from the bottom edge of the arena, with no shadow.
   */
  framing: z.enum(['full', 'bust']).default('full'),
  /** A picture of this fighter's arena. The arena of the fighter on the left is used. */
  arena: z.string().optional(),
  /**
   * The same arena cut into layers that stand at different depths: a folder
   * holding `far.webp`, `gate.webp`, `trees.webp` and `lamps.webp`. Used by
   * the jointed stage; without it that stage is not used.
   */
  arenaLayers: z.string().optional(),
  /**
   * A full-body painting moved by joints. When both fighters have one and the
   * browser can draw it, the battle is shown on the jointed stage; otherwise
   * the sprite sheet (or the drawing by code) is used, so this is never required.
   */
  rig: z
    .object({
      /**
       * Which registered set of joints and movements fits this painting.
       * `cutout` is a painting in one piece, described by `cutout` below.
       */
      key: z.string().min(1),
      /** The painting: cut into body, forearms and weapon, or in one piece for a cut-out. */
      layers: z.string().min(1),
      /** The relief of the same painting, which light rolls over. */
      relief: z.string().min(1),
      /** How a painting in one piece stands, moves and fights. Needed by the `cutout` rig, ignored by the others. */
      cutout: CutoutSchema.optional(),
    })
    .refine((rig) => rig.key !== CUTOUT_RIG || rig.cutout !== undefined, { message: 'A cut-out rig needs its "cutout" description', path: ['cutout'] })
    .optional(),
  /**
   * Paintings shown over the arena when a move is announced: one beside the
   * name of the skill, one filling the arena before the ultimate and the finisher.
   */
  cutIns: z
    .object({
      skill: z.string().min(1).optional(),
      ultimate: z.string().min(1).optional(),
      /** Where the ultimate's painting is centred, 0 (left edge) to 100 (right edge), so narrow screens show the fighter. */
      ultimateFocus: z.number().min(0).max(100).default(50),
    })
    .optional(),
  sheet: z.string().optional(),
  frameWidth: z.number().int().positive().optional(),
  frameHeight: z.number().int().positive().optional(),
  animations: z.partialRecord(z.enum(ANIMATION_STATES), AnimationClipSchema).optional(),
});
export type CharacterVisual = z.infer<typeof CharacterVisualSchema>;

export const CharacterSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[A-Za-z0-9_-]+$/, 'Invalid character ID'),
  name: LocalizedTextSchema,
  title: LocalizedTextSchema.optional(),
  level: z.string().min(1),
  /** Where the fighter comes from. Fighters of the same group are listed together. */
  group: LocalizedTextSchema.optional(),
  description: LocalizedTextSchema.optional(),
  questionSetIds: z.array(z.string()).min(1, 'A character needs at least one question set'),
  questionFilter: z
    .object({
      categories: z.array(z.enum(QUESTION_CATEGORIES)).default([]),
      minDifficulty: z.number().int().min(1).max(5).default(1),
      maxDifficulty: z.number().int().min(1).max(5).default(5),
    })
    .optional(),
  stats: z
    .object({
      hpMultiplier: z.number().positive().default(1),
      attackMultiplier: z.number().positive().default(1),
    })
    .prefault({}),
  roles: z.array(z.enum(['player', 'enemy', 'boss'])).default(['player', 'enemy']),
  skills: z.array(SkillSchema).min(1, 'A character needs at least one skill'),
  visual: CharacterVisualSchema,
});
export type Character = z.infer<typeof CharacterSchema>;

export const CharacterListSchema = z.array(CharacterSchema).superRefine((characters, ctx) => {
  const seen = new Set<string>();
  characters.forEach((character, index) => {
    if (seen.has(character.id)) {
      ctx.addIssue({ code: 'custom', path: [index, 'id'], message: `Duplicate character ID "${character.id}"` });
    }
    seen.add(character.id);
  });
});
