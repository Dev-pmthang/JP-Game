import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBattleEnvironment } from '../app/providers/BattleEnvironment';
import { useContent } from '../app/providers/ContentProvider';
import { usePeerLink } from '../app/providers/PeerLinkProvider';
import { useAudio, useBattleMusic } from '../app/providers/AudioProvider';
import { usePlayerData } from '../app/providers/PlayerDataProvider';
import { PeerLinkError, type PeerChannel, type PeerRoom } from '../application/ports/PeerLink';
import { useAppStore } from '../application/store/appStore';
import { createVersusBattle } from '../application/use-cases/createVersusBattle';
import { awaitHello, GuestSession, HostSession, requestStart, VersusRejected, type VersusSession } from '../application/versus/sessions';
import { ARENA_HEADROOM, BattleHud } from '../components/battle/BattleHud';
import { SkillCallout, type Callout } from '../components/battle/SkillCallout';
import { NeonButton } from '../components/common/NeonButton';
import { PageShell } from '../components/common/PageShell';
import { QuizPanel } from '../components/quiz/QuizPanel';
import type { BattleSnapshot } from '../core/battle/types';
import { practiceQuestions } from '../core/character/questionPool';
import type { Character } from '../core/schemas/character';
import { localize } from '../core/schemas/localized';
import { createRng } from '../core/util/rng';
import { PROTOCOL_VERSION, type RejectReason } from '../core/versus/protocol';
import { makeRoomCode, readRoomCode, ROOM_CODE_LENGTH } from '../core/versus/roomCode';
import { BattleStage, type StageStatus } from '../game/BattleStage';
import type { StageHandle } from '../game/StageHandle';
import type { Dictionary } from '../localization/vi';
import { useT } from '../localization/useT';
import { usePackLibrary } from './shared/usePackLibrary';

/** A player who is turned away is told why; the connection is closed a little later, so the message arrives first. */
const TURN_AWAY_DELAY_MS = 3000;
function turnAway(channel: PeerChannel, reason: RejectReason): void {
  channel.send({ t: 'reject', reason });
  setTimeout(() => channel.close(), TURN_AWAY_DELAY_MS);
}

/** A room code that is already in use is replaced by a new one this many times. */
const CODE_ATTEMPTS = 3;

type ErrorKey = keyof Dictionary['versus']['errors'];

interface Match {
  session: VersusSession;
  me: Character;
  opponent: Character;
  showExplanations: boolean;
}

type Phase =
  | { name: 'setup'; error?: ErrorKey }
  | { name: 'creating' }
  | { name: 'hosting'; code: string }
  | { name: 'joining' }
  | { name: 'battle'; match: Match };

const errorKeyOf = (cause: unknown): ErrorKey =>
  cause instanceof PeerLinkError ? cause.code : cause instanceof VersusRejected ? cause.reason : 'connection';

/**
 * Two players on two machines. One creates a room and gives its code to the
 * other. The battle runs on the machine that created the room; this page is
 * the lobby and then the arena, so the connection lives exactly as long as
 * the page does.
 */
export function VersusPage() {
  const { t, language } = useT();
  const content = useContent();
  const link = usePeerLink();
  const environment = useBattleEnvironment();
  const { config } = usePlayerData();
  const library = usePackLibrary();

  const [phase, setPhase] = useState<Phase>({ name: 'setup' });
  const [fighterId, setFighterId] = useState(content.characters[0]?.id ?? '');
  const [codeInput, setCodeInput] = useState('');
  const fighter = content.characters.find((character) => character.id === fighterId);

  // What must be closed when the page is left or the lobby is reset.
  const open = useRef<{ room?: PeerRoom; channel?: PeerChannel; session?: VersusSession; attempt: number }>({ attempt: 0 });
  const closeAll = useCallback(() => {
    const { room, channel, session } = open.current;
    open.current = { attempt: open.current.attempt + 1 };
    session?.leave();
    channel?.close();
    room?.close();
  }, []);
  useEffect(() => closeAll, [closeAll]);

  const backToSetup = useCallback(
    (error?: ErrorKey) => {
      closeAll();
      setPhase({ name: 'setup', ...(error ? { error } : {}) });
    },
    [closeAll],
  );

  const createRoom = async (): Promise<void> => {
    if (!fighter) return;
    closeAll();
    const attempt = open.current.attempt;
    const stale = (): boolean => open.current.attempt !== attempt;
    setPhase({ name: 'creating' });

    const rng = createRng(environment.nextSeed());
    try {
      let room: PeerRoom | null = null;
      let code = '';
      for (let tries = 1; room === null; tries++) {
        code = makeRoomCode(rng);
        try {
          room = await link.host(code);
        } catch (cause) {
          if (!(cause instanceof PeerLinkError && cause.code === 'codeTaken' && tries < CODE_ATTEMPTS)) throw cause;
        }
      }
      if (stale()) return room.close();
      open.current.room = room;
      setPhase({ name: 'hosting', code });

      room.onGuest((channel) => {
        // One opponent at a time: a third player is told the room is taken.
        if (stale() || open.current.channel) {
          void awaitHello(channel).then(
            () => turnAway(channel, 'busy'),
            () => undefined,
          );
          return;
        }
        open.current.channel = channel;
        awaitHello(channel)
          .then(({ version, characterId }) => {
            if (stale()) return;
            const opponent = content.characters.find((character) => character.id === characterId);
            if (version !== PROTOCOL_VERSION || !opponent) {
              turnAway(channel, version !== PROTOCOL_VERSION ? 'version' : 'character');
              delete open.current.channel;
              return;
            }
            const battle = createVersusBattle({
              host: fighter,
              guest: opponent,
              questions: practiceQuestions(library).questions,
              config,
              seed: environment.nextSeed(),
            });
            const showExplanations = config.learning.feedback === 'immediate';
            const session = new HostSession(channel, battle, environment.steadyTicker ?? environment.ticker);
            open.current.session = session;
            channel.send(session.startMessage(fighter.id, opponent.id, showExplanations));
            setPhase({ name: 'battle', match: { session, me: fighter, opponent, showExplanations } });
          })
          .catch(() => {
            // The guest left before saying hello: keep waiting for another one.
            if (!stale()) delete open.current.channel;
          });
      });
    } catch (cause) {
      if (!stale()) backToSetup(errorKeyOf(cause));
    }
  };

  const joinRoom = async (): Promise<void> => {
    const code = readRoomCode(codeInput);
    if (!fighter) return;
    if (!code) return setPhase({ name: 'setup', error: 'codeInvalid' });
    closeAll();
    const attempt = open.current.attempt;
    const stale = (): boolean => open.current.attempt !== attempt;
    setPhase({ name: 'joining' });

    try {
      const channel = await link.join(code);
      if (stale()) return channel.close();
      open.current.channel = channel;
      const start = await requestStart(channel, fighter.id);
      if (stale()) return;
      const opponent = content.characters.find((character) => character.id === start.hostCharacterId);
      if (!opponent) throw new VersusRejected('character');
      const session = new GuestSession(channel, start.snapshot, environment.steadyTicker ?? environment.ticker);
      open.current.session = session;
      setPhase({ name: 'battle', match: { session, me: fighter, opponent, showExplanations: start.showExplanations } });
    } catch (cause) {
      if (!stale()) backToSetup(errorKeyOf(cause));
    }
  };

  if (phase.name === 'battle') {
    return <VersusArena match={phase.match} onLeave={() => backToSetup()} />;
  }

  return (
    <PageShell title={t.versus.title} backTo="/">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        <p className="text-slate-200">{t.versus.intro}</p>

        {phase.name === 'setup' && phase.error && (
          <p role="alert" className="rounded-lg bg-rose-950/60 p-3 text-rose-100 ring-1 ring-rose-400/50">
            {t.versus.errors[phase.error]}
          </p>
        )}

        {phase.name === 'setup' && (
          <>
            <fieldset className="panel rounded-xl p-4">
              <legend className="px-2 text-lg font-bold text-neon-cyan">{t.versus.chooseFighter}</legend>
              <div role="radiogroup" aria-label={t.versus.chooseFighter} className="grid gap-3 sm:grid-cols-2">
                {content.characters.map((character) => {
                  const selected = character.id === fighterId;
                  return (
                    <button
                      key={character.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setFighterId(character.id)}
                      className={`min-h-14 rounded-lg px-4 py-2 text-left ring-1 ${
                        selected ? 'bg-neon-cyan/15 ring-2 ring-neon-cyan' : 'bg-ink/50 ring-white/15 hover:bg-white/5'
                      }`}
                    >
                      <span className="block text-lg font-bold text-white">{localize(character.name, language)}</span>
                      <span className="block text-sm text-slate-300">{localize(character.title, language)}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <section className="panel flex flex-col items-start gap-3 rounded-xl p-4">
              <h2 className="text-lg font-bold text-neon-cyan">{t.versus.createTitle}</h2>
              <p className="text-sm text-slate-300">{t.versus.hostRules}</p>
              <NeonButton onClick={() => void createRoom()} disabled={!fighter}>
                {t.versus.create}
              </NeonButton>
            </section>

            <form
              className="panel flex flex-col items-start gap-3 rounded-xl p-4"
              onSubmit={(event) => {
                event.preventDefault();
                void joinRoom();
              }}
            >
              <h2 className="text-lg font-bold text-neon-cyan">{t.versus.joinTitle}</h2>
              <label className="flex flex-col gap-1 text-slate-200">
                {t.versus.codeLabel}
                <input
                  value={codeInput}
                  onChange={(event) => setCodeInput(event.target.value)}
                  maxLength={ROOM_CODE_LENGTH + 4}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  className="w-48 rounded-md bg-ink px-3 py-2 font-mono text-2xl uppercase tracking-[0.3em] text-white ring-1 ring-white/25"
                />
              </label>
              <button
                type="submit"
                className="cut-corners min-h-12 bg-panel-2 px-6 py-3 font-bold uppercase tracking-wider text-neon-cyan ring-1 ring-inset ring-neon-cyan/50 hover:bg-neon-cyan/15"
              >
                {t.versus.join}
              </button>
            </form>

            <p className="text-sm text-slate-400">{t.versus.serviceNote}</p>
          </>
        )}

        {phase.name === 'creating' && <p role="status">{t.versus.creating}</p>}
        {phase.name === 'joining' && (
          <div className="flex flex-col items-start gap-3">
            <p role="status">{t.versus.joining}</p>
            <NeonButton variant="secondary" onClick={() => backToSetup()}>
              {t.versus.cancel}
            </NeonButton>
          </div>
        )}

        {phase.name === 'hosting' && (
          <section className="panel flex flex-col items-start gap-3 rounded-xl p-5">
            <h2 className="text-lg font-bold text-neon-cyan">{t.versus.roomCode}</h2>
            <p data-testid="room-code" className="font-mono text-5xl font-black tracking-[0.25em] text-neon-yellow">
              {phase.code}
            </p>
            <p role="status" className="text-slate-200">
              {t.versus.waiting}
            </p>
            <NeonButton variant="secondary" onClick={() => backToSetup()}>
              {t.versus.closeRoom}
            </NeonButton>
          </section>
        )}
      </div>
    </PageShell>
  );
}

/** Republishes a session's snapshot and status to React. */
function useSession(session: VersusSession): { snapshot: BattleSnapshot; status: ReturnType<VersusSession['getStatus']> } {
  const [view, setView] = useState(() => ({ snapshot: session.getSnapshot(), status: session.getStatus() }));
  useEffect(() => {
    const publish = (): void => setView({ snapshot: session.getSnapshot(), status: session.getStatus() });
    publish();
    return session.subscribe(publish);
  }, [session]);
  return view;
}

/** One two-player battle, drawn from this player's side. */
function VersusArena({ match, onLeave }: { match: Match; onLeave(): void }) {
  const { session, me, opponent, showExplanations } = match;
  const { t, language } = useT();
  const navigate = useNavigate();
  const { recordBattle } = usePlayerData();
  const showFurigana = useAppStore((state) => state.showFurigana);
  const setShowFurigana = useAppStore((state) => state.setShowFurigana);
  const setLastBattle = useAppStore((state) => state.setLastBattle);
  const { snapshot, status } = useSession(session);

  const stageRef = useRef<StageHandle | null>(null);
  const announced = useRef(false);
  const [stageFailed, setStageFailed] = useState(false);
  // Without a stage there is no animation to wait for. Only the host's report counts; a guest's is ignored.
  useEffect(() => {
    if (stageFailed && snapshot.state === 'attackAnimation') session.animationComplete();
  }, [stageFailed, snapshot.state, session]);
  const onStageStatus = useCallback(
    (stageStatus: StageStatus, stage: StageHandle | null) => {
      stageRef.current = stage;
      setStageFailed(stageStatus === 'error');
      // A stage that fails must not hold the other player up.
      if (stageStatus !== 'loading' && !announced.current) {
        announced.current = true;
        session.stageReady();
      }
    },
    [session],
  );

  const [callout, setCallout] = useState<Callout | null>(null);
  const audio = useAudio();
  useBattleMusic();
  useEffect(
    () =>
      session.onCue((cue) => {
        stageRef.current?.handleEvent(cue);
        if (cue.type === 'answerResolved') {
          const { hit } = cue.resolution;
          const landsInMs = stageRef.current?.impactDelayMs?.(hit) ?? 0;
          setCallout((last) => ({ hit, id: (last?.id ?? 0) + 1, landsInMs }));
          audio.playHit(hit, landsInMs);
        }
        if (cue.type === 'battleEnded' && cue.result.reason !== 'cancelled') audio.playResult(cue.result.winner);
      }),
    [session, audio],
  );
  useEffect(
    () =>
      session.onFinished((result) => {
        setLastBattle({ result, playerId: me.id, opponentId: opponent.id, mode: 'versus' });
        // Not awaited: the results screen must not wait for, or depend on, storage.
        void recordBattle(result, me.id, opponent.id);
        void navigate('/result', { replace: true });
      }),
    [session, me.id, opponent.id, setLastBattle, recordBattle, navigate],
  );

  const myName = localize(me.name, language);
  const opponentName = localize(opponent.name, language);
  const ending =
    snapshot.result && snapshot.result.reason !== 'cancelled'
      ? snapshot.result.winner === 'left'
        ? t.result.victory
        : snapshot.result.winner === 'right'
          ? t.result.defeat
          : t.result.draw
      : null;

  return (
    <PageShell title={t.versus.title} backTo="/" wide>
      <div data-testid="battle" data-battle-state={snapshot.state} data-versus-status={status}>
        <p className="sr-only" aria-live="polite">
          {t.battle.state[snapshot.state]}
        </p>

        <BattleHud snapshot={snapshot} playerName={`${myName} (${t.select.you})`} opponentName={opponentName} blow={callout}>
          <BattleStage
            left={me.visual}
            right={opponent.visual}
            label={t.battle.stageLabel(myName, opponentName)}
            loadingText={t.battle.stageLoading}
            errorText={t.battle.stageError}
            className="h-full w-full"
            headroom={ARENA_HEADROOM}
            onStatusChange={onStageStatus}
            onAttackAnimationComplete={() => session.animationComplete()}
          />
          <SkillCallout callout={callout} fighters={{ left: me.visual, right: opponent.visual }} />
          {ending && (
            <p
              data-testid="ending"
              className="pointer-events-none absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 text-center text-4xl font-black tracking-wider text-neon-yellow drop-shadow-[0_2px_10px_rgb(0_0_0/0.9)] sm:text-6xl"
            >
              {ending}
            </p>
          )}
        </BattleHud>

        {status === 'disconnected' ? (
          <section role="alert" className="panel flex flex-col items-start gap-3 rounded-xl p-5">
            <h2 className="text-xl font-bold text-neon-yellow">{t.versus.opponentLeftTitle}</h2>
            <p className="text-slate-200">{t.versus.opponentLeftHint}</p>
            <NeonButton onClick={onLeave}>{t.versus.backToLobby}</NeonButton>
          </section>
        ) : status === 'waiting' ? (
          <p role="status" className="panel rounded-xl p-6 text-center text-lg text-slate-200">
            {t.versus.waitingStage}
          </p>
        ) : (
          <QuizPanel
            snapshot={snapshot}
            showFurigana={showFurigana}
            showExplanations={showExplanations}
            onToggleFurigana={setShowFurigana}
            onAnswer={(answerId) => session.answer(answerId)}
            onContinue={() => session.continue()}
          />
        )}
      </div>
    </PageShell>
  );
}
