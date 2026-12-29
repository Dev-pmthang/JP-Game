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
  /** When the skill is used: on any hit, on a critical hit, or once a combo is running. */
  trigger: z.enum(['normal', 'critical', 'combo']).default('normal'),
});
export type Skill = z.infer<typeof SkillSchema>;

const AnimationClipSchema = z.object({
  frames: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
  frameRate: z.number().positive().default(10),
  repeat: z.number().int().default(0),
});

export const ANIMATION_STATES = ['idle', 'attack', 'skill', 'hit', 'victory', 'defeat'] as const;
export type AnimationState = (typeof ANIMATION_STATES)[number];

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
