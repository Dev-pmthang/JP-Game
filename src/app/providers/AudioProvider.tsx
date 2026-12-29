import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AudioPlayer, SoundLevels } from '../../application/ports/AudioPlayer';
import { soundForResult, soundsForHit, type SoundCue } from '../../core/audio/cues';
import type { SideId } from '../../core/battle/side';
import type { HitInfo } from '../../core/battle/types';
import type { GameConfig } from '../../core/schemas/config';
import { usePlayerData } from './PlayerDataProvider';

export interface GameAudio {
  play(cue: SoundCue): void;
  /**
   * Plays the sounds of a blow: the move setting off now, and the blow landing
   * when the stage shows it. `listener` is the side whose answers are chimed; null for none.
   */
  playHit(hit: HitInfo, landsInMs: number, listener?: SideId | null): void;
  /** The jingle at the end of a battle. */
  playResult(winner: SideId | null, listener?: SideId): void;
  /** Lets the player hear loudness settings that are not saved yet. Null goes back to the saved ones. */
  audition(levels: SoundLevels | null): void;
  /** Asks for battle music; the function it returns takes the request back. */
  claimBattleMusic(): () => void;
}

const GameAudioContext = createContext<GameAudio | null>(null);

/** The loudness a configuration asks for: a switch that is off is silence. */
export function levelsOf(config: GameConfig): SoundLevels {
  return {
    music: config.game.music ? config.game.musicVolume : 0,
    effects: config.game.soundEffects ? config.game.effectsVolume : 0,
  };
}

interface AudioProviderProps {
  player: AudioPlayer;
  children: ReactNode;
}

/**
 * Connects the game to its sound: loudness follows the player's settings,
 * menus and battles have their own music, and sound waits for the first key
 * press or click, as browsers require.
 */
export function AudioProvider({ player, children }: AudioProviderProps) {
  const { config } = usePlayerData();
  const saved = useMemo(() => levelsOf(config), [config]);
  const [trial, setTrial] = useState<SoundLevels | null>(null);
  const [battleClaims, setBattleClaims] = useState(0);

  useEffect(() => {
    player.setLevels(trial ?? saved);
  }, [player, saved, trial]);

  useEffect(() => {
    player.music(battleClaims > 0 ? 'battle' : 'menu');
  }, [player, battleClaims]);

  useEffect(() => {
    const unlock = (): void => player.unlock();
    const onVisibility = (): void => (document.hidden ? player.suspend() : player.resume());
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [player]);

  const playerRef = useRef(player);
  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  const claimBattleMusic = useCallback(() => {
    setBattleClaims((count) => count + 1);
    return () => setBattleClaims((count) => Math.max(0, count - 1));
  }, []);

  const audio = useMemo<GameAudio>(
    () => ({
      play: (cue) => playerRef.current.play(cue),
      playHit: (hit, landsInMs, listener = 'left') => {
        for (const sound of soundsForHit(hit, landsInMs, listener)) {
          playerRef.current.play(sound.cue, { colour: sound.colour, delayMs: sound.atMs, lengthMs: sound.lengthMs });
        }
      },
      playResult: (winner, listener = 'left') => {
        const cue = soundForResult(winner, listener);
        if (cue) playerRef.current.play(cue);
      },
      audition: setTrial,
      claimBattleMusic,
    }),
    [claimBattleMusic],
  );

  return <GameAudioContext.Provider value={audio}>{children}</GameAudioContext.Provider>;
}

const SILENT: GameAudio = {
  play: () => undefined,
  playHit: () => undefined,
  playResult: () => undefined,
  audition: () => undefined,
  claimBattleMusic: () => () => undefined,
};

/** The game's sound. Outside an `AudioProvider` it is silent, so a component never has to check. */
export function useAudio(): GameAudio {
  return useContext(GameAudioContext) ?? SILENT;
}

/** Plays battle music for as long as the component is on screen. */
export function useBattleMusic(): void {
  const { claimBattleMusic } = useAudio();
  useEffect(() => claimBattleMusic(), [claimBattleMusic]);
}
