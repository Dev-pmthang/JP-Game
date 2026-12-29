import { describe, expect, it } from 'vitest';
import { GuestSession, HostSession, awaitHello, requestStart, SILENCE_LIMIT_MS, VersusRejected, VERSUS_RESULT_DELAY_MS } from '../../src/application/versus/sessions';
import type { BattleResult } from '../../src/core/battle/types';
import { createRng } from '../../src/core/util/rng';
import { mirrorHit, mirrorResult, mirrorSnapshot, mirrorState, withoutSecrets } from '../../src/core/versus/mirror';
import { PROTOCOL_VERSION, readGuestMessage, readHostMessage, type StageCue } from '../../src/core/versus/protocol';
import { makeRoomCode, readRoomCode } from '../../src/core/versus/roomCode';
import { channelPair, handTicker } from '../helpers/memoryLink';
import { CORRECT, makeBattle, WRONG, type BattleFixtureOptions } from './helpers/battleFixture';

const twoPlayers = (options: BattleFixtureOptions = {}) =>
  makeBattle({ ...options, right: { answers: true, controller: 'remote', ...options.right } });

describe('room codes', () => {
  it('are six unambiguous characters, and the same seed gives the same code', () => {
    const code = makeRoomCode(createRng(42));
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    expect(makeRoomCode(createRng(42))).toBe(code);
    expect(makeRoomCode(createRng(43))).not.toBe(code);
    expect(makeRoomCode(() => 0.9999999)).toBe('999999');
  });

  it('are read as typed: any case, with spaces or dashes', () => {
    expect(readRoomCode(' abc-d23 ')).toBe('ABCD23');
    expect(readRoomCode('ABCD23')).toBe('ABCD23');
  });

  it.each(['', 'ABC', 'ABCD234', 'ABCD1O', 'ABCD2!', 'ＡＢＣＤ２３'])('reject %j', (input) => {
    expect(readRoomCode(input)).toBeNull();
  });
});

describe('the mirrored view of a battle', () => {
  it('swaps the sides and nothing else', () => {
    const fixture = twoPlayers();
    fixture.toFirstQuestion();
    fixture.battle.update(2000);
    fixture.battle.submitAnswer('right', CORRECT);
    const original = fixture.battle.getSnapshot();
    const mirrored = mirrorSnapshot(original);

    expect(mirrored.sides.left).toEqual({ ...original.sides.right, side: 'left' });
    expect(mirrored.sides.right).toEqual({ ...original.sides.left, side: 'right' });
    expect(mirrored.roundResolutions.right).toBeUndefined();
    expect(mirrored.roundResolutions.left).toMatchObject({ side: 'left', outcome: 'correct', hit: { attacker: 'left', target: 'right' } });
    expect(mirrored.roundResolutions.left?.hit.damage).toBe(original.roundResolutions.right?.hit.damage);
    expect({ ...mirrored, sides: 0, roundResolutions: 0 }).toEqual({ ...original, sides: 0, roundResolutions: 0 });
    expect(mirrorSnapshot(mirrored)).toEqual(original);
  });

  it('turns a victory into a defeat and back, and leaves a draw alone', () => {
    expect([mirrorState('victory'), mirrorState('defeat'), mirrorState('draw'), mirrorState('questionActive')]).toEqual([
      'defeat',
      'victory',
      'draw',
      'questionActive',
    ]);
    const result = { winner: 'left', reason: 'ko', rounds: 1, history: [], sides: twoPlayers().battle.getSnapshot().sides } as BattleResult;
    expect(mirrorResult(result).winner).toBe('right');
    expect(mirrorResult({ ...result, winner: null }).winner).toBeNull();
    expect(mirrorHit({ attacker: 'left', target: 'right' } as never)).toEqual({ attacker: 'right', target: 'left' });
  });

  it('hides the answer, and what the other player answered, until this player has answered', () => {
    const fixture = twoPlayers();
    fixture.toFirstQuestion();
    fixture.battle.submitAnswer('right', CORRECT);

    // The left player has not answered yet.
    const hidden = withoutSecrets(fixture.battle.getSnapshot());
    expect(hidden.question?.question.question).toBe(fixture.battle.getSnapshot().question?.question.question);
    expect(hidden.question?.choices).toHaveLength(4);
    expect(JSON.stringify(hidden)).not.toContain('correctAnswer');
    expect(hidden.question?.question.explanation).toBeUndefined();
    expect(hidden.roundResolutions).toEqual({});
    // The blow itself is no secret: HP is shown as it is.
    expect(hidden.sides.left.hp).toBeLessThan(hidden.sides.left.maxHp);

    fixture.battle.submitAnswer('left', WRONG);
    const open = withoutSecrets(fixture.battle.getSnapshot());
    expect(open.question?.question.correctAnswer).toBe('A');
    expect(open.roundResolutions.left?.correctAnswerId).toBe('A');
    expect(open.roundResolutions.right?.outcome).toBe('correct');
  });
});

describe('messages', () => {
  it('accepts well-formed commands from the guest', () => {
    expect(readGuestMessage({ t: 'hello', v: 1, characterId: 'yuki' })).toEqual({ t: 'hello', v: 1, characterId: 'yuki' });
    expect(readGuestMessage({ t: 'answer', round: 3, answerId: 'C' })).toEqual({ t: 'answer', round: 3, answerId: 'C' });
    expect(readGuestMessage({ t: 'ready' })).toEqual({ t: 'ready' });
    expect(readGuestMessage({ t: 'continue', round: 1 })).toEqual({ t: 'continue', round: 1 });
  });

  it.each([
    null,
    'answer',
    {},
    { t: 'answer', round: 1, answerId: 'E' },
    { t: 'answer', round: 0, answerId: 'A' },
    { t: 'answer', round: 1.5, answerId: 'A' },
    { t: 'answer', answerId: 'A' },
    { t: 'hello', v: '1', characterId: 'yuki' },
    { t: 'hello', v: 1, characterId: '' },
    { t: 'state', snapshot: {} },
    { t: 'cancel' },
  ])('ignores the malformed command %j', (message) => {
    expect(readGuestMessage(message)).toBeNull();
  });

  it('accepts the shapes the host sends and nothing else', () => {
    const snapshot = JSON.parse(JSON.stringify(twoPlayers().battle.getSnapshot())) as unknown;
    expect(readHostMessage({ t: 'state', snapshot })?.t).toBe('state');
    expect(readHostMessage({ t: 'start', v: 1, hostCharacterId: 'a', guestCharacterId: 'b', showExplanations: true, snapshot })?.t).toBe('start');
    expect(readHostMessage({ t: 'reject', reason: 'busy' })?.t).toBe('reject');
    expect(readHostMessage({ t: 'cue', cue: { type: 'answerResolved', resolution: { hit: {} } } })?.t).toBe('cue');

    for (const bad of [null, 7, {}, { t: 'state' }, { t: 'state', snapshot: { state: 'idle' } }, { t: 'start', v: 1, snapshot }, { t: 'reject', reason: 'rude' }, { t: 'cue', cue: { type: 'explode' } }, { t: 'answer', round: 1, answerId: 'A' }]) {
      expect(readHostMessage(bad)).toBeNull();
    }
  });
});

describe('two sessions joined by a connection', () => {
  function meet(options: BattleFixtureOptions = {}) {
    const { battle, config } = twoPlayers(options);
    const [hostEnd, guestEnd] = channelPair();
    const clock = handTicker();
    const host = new HostSession(hostEnd, battle, clock.ticker);
    const start = host.startMessage('momo', 'yuki', true);
    if (start.t !== 'start') throw new Error('not a start message');
    const guest = new GuestSession(guestEnd, JSON.parse(JSON.stringify(start.snapshot)) as typeof start.snapshot, clock.ticker);
    const cues = { host: [] as StageCue[], guest: [] as StageCue[] };
    const results = { host: [] as BattleResult[], guest: [] as BattleResult[] };
    host.onCue((cue) => cues.host.push(cue));
    guest.onCue((cue) => cues.guest.push(cue));
    host.onFinished((result) => results.host.push(result));
    guest.onFinished((result) => results.guest.push(result));
    const begin = (): void => {
      host.stageReady();
      guest.stageReady();
      clock.advance(config.battle.introDuration * 1000);
    };
    return { battle, config, host, guest, hostEnd, guestEnd, clock, cues, results, begin };
  }
  const correctFor = (session: { getSnapshot(): ReturnType<HostSession['getSnapshot']> }, right: boolean) => {
    const choices = session.getSnapshot().question?.choices ?? [];
    return (right ? choices[0] : choices[1])?.id ?? 'A'; // answers are not shuffled in the fixture: A is correct
  };

  it('waits until both arenas are ready, then starts for both', () => {
    const { host, guest, clock } = meet();
    expect([host.getStatus(), guest.getStatus()]).toEqual(['waiting', 'waiting']);
    host.stageReady();
    clock.advance(5000);
    expect(host.getSnapshot().state).toBe('idle');

    guest.stageReady();
    expect([host.getStatus(), guest.getStatus()]).toEqual(['running', 'running']);
    expect([host.getSnapshot().state, guest.getSnapshot().state]).toEqual(['preparing', 'preparing']);
    clock.advance(1500);
    expect([host.getSnapshot().state, guest.getSnapshot().state]).toEqual(['questionActive', 'questionActive']);
    expect(guest.getSnapshot().question?.question.id).toBe(host.getSnapshot().question?.question.id);
  });

  it('never sends the guest the answer to a question it has not answered', () => {
    const { host, guest, hostEnd, clock, begin } = meet();
    begin();
    clock.advance(3000);
    host.answer(correctFor(host, true));
    clock.advance(500);

    expect(JSON.stringify(hostEnd.sent)).not.toContain('correctAnswer');
    expect(JSON.stringify(hostEnd.sent)).not.toContain('chosenAnswerId');
    expect(guest.getSnapshot().roundResolutions).toEqual({});
    // The guest does see that it was hit.
    expect(guest.getSnapshot().sides.left.hp).toBeLessThan(guest.getSnapshot().sides.left.maxHp);

    guest.answer(correctFor(guest, false));
    expect(guest.getSnapshot().roundResolutions.left).toMatchObject({ outcome: 'incorrect', correctAnswerId: 'A', chosenAnswerId: 'B' });
  });

  it('shows each player the battle from their own side', () => {
    const { host, guest, cues, clock, begin } = meet();
    begin();
    clock.advance(1000);
    guest.answer(correctFor(guest, true));

    const hostView = host.getSnapshot();
    const guestView = guest.getSnapshot();
    expect(hostView.sides.left.characterId).toBe(guestView.sides.right.characterId);
    expect(hostView.sides.left.hp).toBeLessThan(hostView.sides.left.maxHp);
    expect(guestView.sides.right.hp).toBe(hostView.sides.left.hp);
    expect(guestView.roundResolutions.left?.outcome).toBe('correct');
    expect(guestView.sides.left.combo).toBe(1);

    // The same blow, drawn from each side.
    expect(cues.host).toHaveLength(1);
    expect(cues.guest).toHaveLength(1);
    expect(cues.host[0]).toMatchObject({ type: 'answerResolved', resolution: { hit: { attacker: 'right', target: 'left', kind: 'attack' } } });
    expect(cues.guest[0]).toMatchObject({ type: 'answerResolved', resolution: { hit: { attacker: 'left', target: 'right', kind: 'attack' } } });
  });

  it('rewards the faster correct answer with the harder blow, and costs a wrong answer the penalty', () => {
    const { host, guest, clock, begin, config } = meet();
    begin();
    clock.advance(1000);
    host.answer(correctFor(host, true));
    clock.advance(8000);
    guest.answer(correctFor(guest, true));
    const first = host.getSnapshot().roundResolutions;
    expect(first.left?.hit.damage).toBeGreaterThan(first.right?.hit.damage ?? Infinity);

    // Next round: the guest is wrong and pays the penalty; the host does not answer and pays for the timeout.
    host.continue();
    guest.continue();
    clock.advance(config.battle.attackAnimationDuration * 1000 + 100);
    host.continue();
    guest.continue();
    expect(host.getSnapshot().round).toBe(2);
    const before = host.getSnapshot().sides.right.hp;
    guest.answer(correctFor(guest, false));
    expect(before - host.getSnapshot().sides.right.hp).toBe(config.damage.wrongAnswerPenalty);
    expect(host.getSnapshot().state).toBe('questionActive');
    clock.advance(config.battle.questionTimeout * 1000);
    expect(host.getSnapshot().roundResolutions.left?.outcome).toBe('timeout');
  });

  it('moves on from the feedback only when both players have continued', () => {
    const { host, guest, clock, begin, config } = meet();
    begin();
    host.answer(correctFor(host, false));
    guest.answer(correctFor(guest, false));
    clock.advance(config.battle.attackAnimationDuration * 1000 + 100);
    expect(host.getSnapshot().state).toBe('feedback');

    host.continue();
    expect(host.getSnapshot().state).toBe('feedback');
    guest.continue();
    expect(host.getSnapshot().state).toBe('questionActive');
    expect(guest.getSnapshot().round).toBe(2);
  });

  it('ignores an answer meant for an earlier question, a second answer, and nonsense', () => {
    const { host, guest, guestEnd, clock, begin } = meet();
    begin();
    guestEnd.send({ t: 'answer', round: 7, answerId: 'A' });
    guestEnd.send({ t: 'answer', round: 1, answerId: 'Z' });
    guestEnd.send({ t: 'state', snapshot: { state: 'victory' } });
    guestEnd.send('answer');
    expect(host.getSnapshot().roundResolutions).toEqual({});

    guest.answer(correctFor(guest, false));
    const hp = host.getSnapshot().sides.right.hp;
    guestEnd.send({ t: 'answer', round: 1, answerId: 'A' });
    guest.answer('A');
    clock.advance(200);
    expect(host.getSnapshot().sides.right.hp).toBe(hp);
    expect(host.getSnapshot().roundResolutions.right?.outcome).toBe('incorrect');
  });

  it('ends for both with one winner, each told from their own side, after the ending has been shown', () => {
    const { host, guest, clock, begin, results, cues, config } = meet({ config: { battle: { playerHP: 60 } } });
    begin();
    guest.answer(correctFor(guest, true));

    expect(host.getSnapshot().sides.left.hp).toBe(0);
    clock.advance(config.battle.attackAnimationDuration * 1000 + 100);
    expect([host.getSnapshot().state, guest.getSnapshot().state]).toEqual(['defeat', 'victory']);
    expect(cues.host.at(-1)).toEqual({ type: 'battleEnded', result: { winner: 'right', reason: 'ko' } });
    expect(cues.guest.at(-1)).toEqual({ type: 'battleEnded', result: { winner: 'left', reason: 'ko' } });
    expect(results).toEqual({ host: [], guest: [] });

    clock.advance(VERSUS_RESULT_DELAY_MS + 100);
    expect([host.getStatus(), guest.getStatus()]).toEqual(['finished', 'finished']);
    expect(results.host).toHaveLength(1);
    expect(results.guest).toHaveLength(1);
    expect(results.host[0]?.winner).toBe('right');
    expect(results.guest[0]?.winner).toBe('left');
    // Each player's own answers are on the left of their own result.
    expect(results.guest[0]?.history.filter((entry) => entry.side === 'left').map((entry) => entry.outcome)).toEqual(['correct']);
    expect(results.host[0]?.history.filter((entry) => entry.side === 'left')).toEqual([]);

    // The connection closing afterwards is not a disconnection.
    guest.leave();
    expect(host.getStatus()).toBe('finished');
    clock.advance(5000);
    expect(results.host).toHaveLength(1);
  });

  it('stops the battle without a result when the other player is lost', () => {
    const { host, guest, guestEnd, clock, begin, results } = meet();
    begin();
    guestEnd.drop();
    expect([host.getStatus(), guest.getStatus()]).toEqual(['disconnected', 'disconnected']);
    expect(host.getSnapshot().state).toBe('cancelled');
    clock.advance(10_000);
    expect(results).toEqual({ host: [], guest: [] });
  });

  it('tells the other player when one leaves on purpose', () => {
    const { host, guest, begin } = meet();
    begin();
    host.leave();
    expect(guest.getStatus()).toBe('disconnected');
    expect(host.getStatus()).toBe('running'); // the one who left is not shown a disconnection
    host.leave();
  });
});

describe('meeting', () => {
  it('the guest says hello with its fighter and receives the start', async () => {
    const [hostEnd, guestEnd] = channelPair();
    const hello = awaitHello(hostEnd);
    const start = requestStart(guestEnd, 'yuki');
    expect(await hello).toEqual({ version: PROTOCOL_VERSION, characterId: 'yuki' });

    const snapshot = twoPlayers().battle.getSnapshot();
    hostEnd.send({ t: 'start', v: PROTOCOL_VERSION, hostCharacterId: 'momo', guestCharacterId: 'yuki', showExplanations: false, snapshot });
    expect(await start).toMatchObject({ hostCharacterId: 'momo', showExplanations: false });
  });

  it('fails with the reason when the host turns the guest away, runs another version, or disappears', async () => {
    const snapshot = twoPlayers().battle.getSnapshot();
    const attempt = async (reply: (hostEnd: ReturnType<typeof channelPair>[0]) => void): Promise<unknown> => {
      const [hostEnd, guestEnd] = channelPair();
      const start = requestStart(guestEnd, 'yuki');
      reply(hostEnd);
      return start.catch((cause: unknown) => cause);
    };

    expect(await attempt((hostEnd) => hostEnd.send({ t: 'reject', reason: 'busy' }))).toMatchObject({ reason: 'busy' });
    expect(
      await attempt((hostEnd) => hostEnd.send({ t: 'start', v: PROTOCOL_VERSION + 1, hostCharacterId: 'a', guestCharacterId: 'b', showExplanations: true, snapshot })),
    ).toMatchObject({ reason: 'version' });
    const closed = await attempt((hostEnd) => hostEnd.close());
    expect(closed).toBeInstanceOf(VersusRejected);
    expect(closed).toMatchObject({ reason: 'closed' });

    const [hostEnd, guestEnd] = channelPair();
    const hello = awaitHello(hostEnd).catch((cause: unknown) => cause);
    guestEnd.close();
    expect(await hello).toMatchObject({ reason: 'closed' });
  });
});

describe('a player who goes silent', () => {
  it('is taken to be gone after the silence limit, although the connection never reported closing', () => {
    const { battle } = twoPlayers();
    const [hostEnd, guestEnd] = channelPair();
    const hostClock = handTicker();
    const guestClock = handTicker();
    const host = new HostSession(hostEnd, battle, hostClock.ticker);
    const start = host.startMessage('momo', 'yuki', true);
    if (start.t !== 'start') throw new Error('not a start message');
    const guest = new GuestSession(guestEnd, start.snapshot, guestClock.ticker);
    host.stageReady();
    guest.stageReady();

    // Both clocks run: each hears the other's pings, however long it lasts.
    for (let second = 0; second < 30; second++) {
      hostClock.advance(1000);
      guestClock.advance(1000);
    }
    expect([host.getStatus(), guest.getStatus()]).toEqual(['running', 'running']);
    expect(guestEnd.sent.filter((message) => (message as { t: string }).t === 'ping').length).toBeGreaterThanOrEqual(29);

    // The guest's machine stops (window closed without a goodbye): only the host's clock goes on.
    hostClock.advance(SILENCE_LIMIT_MS - 1000);
    expect(host.getStatus()).toBe('running');
    hostClock.advance(1000);
    expect(host.getStatus()).toBe('disconnected');
    expect(host.getSnapshot().state).toBe('cancelled');
  });

  it('is not declared gone because this machine itself stalled', () => {
    const { battle } = twoPlayers();
    const [hostEnd, guestEnd] = channelPair();
    const clock = handTicker();
    const host = new HostSession(hostEnd, battle, clock.ticker);
    const start = host.startMessage('momo', 'yuki', true);
    if (start.t !== 'start') throw new Error('not a start message');
    const guest = new GuestSession(guestEnd, start.snapshot, clock.ticker);

    // One tick that reports a minute, as after a sleeping tab.
    clock.advance(60_000, 60_000);
    expect([host.getStatus(), guest.getStatus()]).toEqual(['waiting', 'waiting']);
  });
});