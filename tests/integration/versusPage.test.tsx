// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PeerLinkError } from '../../src/application/ports/PeerLink';
import type { AppStorage } from '../../src/application/ports/Storage';
import { createVersusBattle } from '../../src/application/use-cases/createVersusBattle';
import { awaitHello, GuestSession, HostSession, requestStart, VERSUS_RESULT_DELAY_MS } from '../../src/application/versus/sessions';
import { useAppStore } from '../../src/application/store/appStore';
import { playableQuestions } from '../../src/core/character/questionPool';
import { memoryLink, type MemoryLink } from '../helpers/memoryLink';
import { makeConfig } from '../unit/helpers/battleFixture';
import { bundled, manualClock, questionsById, renderApp, resetApp, workingStorage, type ManualClock } from './helpers/app';

// The stage needs a real browser. Here it only reports that it is ready, and
// lets the test say when the animation of a blow has finished.
const stage = vi.hoisted(() => ({ finishAnimation: (): void => undefined }));
vi.mock('../../src/game/BattleStage', async () => {
  const { useEffect } = await import('react');
  return {
    BattleStage: (props: {
      label: string;
      onStatusChange?: (status: string, handle: unknown) => void;
      onAttackAnimationComplete?: () => void;
    }) => {
      useEffect(() => {
        stage.finishAnimation = () => props.onAttackAnimationComplete?.();
        props.onStatusChange?.('ready', { handleEvent: () => undefined, destroy: () => undefined });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return <div role="img" aria-label={props.label} />;
    },
  };
});

let clock: ManualClock;
let link: MemoryLink;
let storage: AppStorage;

beforeEach(() => {
  resetApp();
  clock = manualClock();
  link = memoryLink();
  storage = workingStorage();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const open = (seed = 7) => renderApp({ path: '/versus', clock, storage, peerLink: link, seed });
const battleState = (): string | null => screen.getByTestId('battle').getAttribute('data-battle-state');
const versusStatus = (): string | null => screen.getByTestId('battle').getAttribute('data-versus-status');
/** Both arenas have reported ready. The page's own report comes from an effect, a moment after it is shown. */
const running = () => waitFor(() => expect(versusStatus()).toBe('running'));
const questionId = (): string => screen.getByTestId('question-text').getAttribute('data-question-id') ?? '';
const correctOf = (id: string) => questionsById.get(id)?.correctAnswer ?? 'A';
const wrongOf = (id: string) => (correctOf(id) === 'A' ? 'B' : 'A');
const clickAnswer = (answerId: string): void => {
  const button = document.querySelector<HTMLButtonElement>(`button[data-answer-id="${answerId}"]`);
  if (!button) throw new Error(`No answer button ${answerId}`);
  fireEvent.click(button);
};

/** The other player, joining the room this page created. */
async function joinAsGuest(code: string, characterId = 'yuki'): Promise<GuestSession> {
  let session!: GuestSession;
  await act(async () => {
    const channel = await link.join(code);
    const start = await requestStart(channel, characterId);
    session = new GuestSession(channel, start.snapshot, clock.ticker);
  });
  return session;
}

/** The other player, hosting a room for this page to join. */
async function hostRoom(code: string, config = makeConfig()): Promise<{ session(): HostSession }> {
  const content = await bundled.loadContent();
  const room = await link.host(code);
  let session: HostSession | null = null;
  room.onGuest((channel) => {
    void awaitHello(channel).then(({ characterId }) => {
      const host = content.characters.find((character) => character.id === 'momo');
      const guest = content.characters.find((character) => character.id === characterId);
      if (!host || !guest) throw new Error('unknown fighter');
      const battle = createVersusBattle({ host, guest, questions: playableQuestions(content.questionPacks), config, seed: 3 });
      session = new HostSession(channel, battle, clock.ticker);
      channel.send(session.startMessage(host.id, guest.id, true));
    });
  });
  return {
    session: () => {
      if (!session) throw new Error('No guest has joined yet.');
      return session;
    },
  };
}

describe('the two-player lobby', () => {
  it('is reached from the menu and explains how two machines are connected', async () => {
    renderApp({ peerLink: link });
    fireEvent.click(await screen.findByRole('link', { name: 'Đấu hai người' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Đấu hai người' })).toBeTruthy();
    expect(screen.getByText(/dịch vụ ghép nối công cộng PeerJS \(chỉ mã phòng được gửi tới đó\)/)).toBeTruthy();
    expect(screen.getByText('Trận đấu dùng bộ câu hỏi và cài đặt trên máy của người tạo phòng.')).toBeTruthy();
    const radios = screen.getAllByRole('radio').map((radio) => radio.getAttribute('aria-checked'));
    expect(radios).toHaveLength(22);
    expect(radios.indexOf('true')).toBe(0);
    expect(radios.filter((checked) => checked === 'true')).toHaveLength(1);
  });

  it('creates a room, shows its code, and closes the room again on request', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo phòng' }));
    const code = (await screen.findByTestId('room-code')).textContent ?? '';
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    expect(link.rooms()).toEqual([code]);
    expect(screen.getByRole('status').textContent).toMatch(/Đang chờ họ vào phòng/);

    fireEvent.click(screen.getByRole('button', { name: 'Đóng phòng' }));
    expect(await screen.findByRole('button', { name: 'Tạo phòng' })).toBeTruthy();
    expect(link.rooms()).toEqual([]);
  });

  it('picks another code when the first one is taken', async () => {
    open(7);
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo phòng' }));
    const first = (await screen.findByTestId('room-code')).textContent ?? '';
    cleanup();

    // The same seed would give the same code again, and that room is still open.
    await link.host(first);
    open(7);
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo phòng' }));
    const second = (await screen.findByTestId('room-code')).textContent ?? '';
    expect(second).not.toBe(first);
    expect(link.rooms()).toContain(second);
  });

  it.each([
    ['network', 'Không kết nối được tới dịch vụ ghép nối. Hãy kiểm tra mạng rồi thử lại.'],
    ['unsupported', 'Trình duyệt này không hỗ trợ kết nối trực tiếp giữa hai máy.'],
  ] as const)('explains a room that cannot be created: %s', async (code, message) => {
    link.host = () => Promise.reject(new PeerLinkError(code));
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo phòng' }));
    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(screen.getByRole('button', { name: 'Tạo phòng' })).toBeTruthy();
  });

  it('refuses a malformed code without connecting, and explains a room that does not exist', async () => {
    const join = vi.spyOn(link, 'join');
    open();
    fireEvent.change(await screen.findByLabelText('Mã phòng'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vào phòng' }));
    expect(screen.getByRole('alert').textContent).toBe('Mã phòng gồm 6 chữ và số. Hãy kiểm tra lại.');
    expect(join).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Mã phòng'), { target: { value: 'abc-d23' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vào phòng' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Không tìm thấy phòng có mã này/);
    expect(join).toHaveBeenCalledWith('ABCD23');
  });

  it('tells a third player that the room is full', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo phòng' }));
    const code = (await screen.findByTestId('room-code')).textContent ?? '';
    await joinAsGuest(code);

    const late = await link.join(code);
    await expect(requestStart(late, 'yuki')).rejects.toMatchObject({ reason: 'busy' });
  });

  it('turns away a guest whose fighter this machine does not know, and keeps waiting', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo phòng' }));
    const code = (await screen.findByTestId('room-code')).textContent ?? '';

    const stranger = await link.join(code);
    await expect(requestStart(stranger, 'nobody')).rejects.toMatchObject({ reason: 'character' });
    expect(screen.getByTestId('room-code').textContent).toBe(code);

    await joinAsGuest(code);
    expect(await screen.findByTestId('battle')).toBeTruthy();
  });
});

describe('hosting a battle', () => {
  async function hostWithGuest(): Promise<GuestSession> {
    open();
    fireEvent.click(await screen.findByRole('radio', { name: /Momo/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tạo phòng' }));
    const code = (await screen.findByTestId('room-code')).textContent ?? '';
    const guest = await joinAsGuest(code);
    await screen.findByTestId('battle');
    return guest;
  }

  it('starts when the guest is ready, and shows both players the same question', async () => {
    const guest = await hostWithGuest();
    expect(versusStatus()).toBe('waiting');
    expect(screen.getByRole('status').textContent).toMatch(/Đang chờ sân đấu của cả hai máy/);
    expect(screen.queryByRole('button', { name: 'Tạm dừng' })).toBeNull();

    act(() => guest.stageReady());
    await running();
    clock.advance(1500);
    expect(battleState()).toBe('questionActive');
    expect(guest.getSnapshot().question?.question.id).toBe(questionId());
    expect(guest.getSnapshot().sides.left.characterId).toBe('yuki');
    expect(screen.getByText('Momo (Bạn)')).toBeTruthy();
  });

  it("applies both players' answers: the guest's blow lands here, and the host's own answer is shown as feedback", async () => {
    const guest = await hostWithGuest();
    act(() => guest.stageReady());
    await running();
    clock.advance(1500);
    const id = questionId();

    act(() => guest.answer(correctOf(id)));
    clock.advance(100);
    const hp = screen.getAllByRole('progressbar').find((bar) => bar.getAttribute('aria-label') === 'Máu của Momo (Bạn)');
    expect(Number(hp?.getAttribute('aria-valuenow'))).toBeLessThan(Number(hp?.getAttribute('aria-valuemax')));
    // The guest answering does not answer for the host.
    expect(screen.queryByTestId('feedback')).toBeNull();
    expect(battleState()).toBe('questionActive');

    clickAnswer(wrongOf(id));
    expect(screen.getByTestId('feedback').getAttribute('data-outcome')).toBe('incorrect');
    expect(guest.getSnapshot().roundResolutions.left?.outcome).toBe('correct');
  });

  it('records the finished battle for this player and goes to the results', async () => {
    const config = makeConfig({ battle: { playerHP: 60 } });
    await storage.settings.save(config);
    const guest = await hostWithGuest();
    act(() => guest.stageReady());
    await running();
    clock.advance(1500);

    clickAnswer(correctOf(questionId()));
    act(() => stage.finishAnimation());
    expect(battleState()).toBe('victory');
    expect(screen.getByTestId('ending').textContent).toBe('Chiến thắng!');
    clock.advance(VERSUS_RESULT_DELAY_MS + 100);

    expect((await screen.findByTestId('result-headline')).textContent).toBe('Chiến thắng!');
    expect(screen.getByRole('link', { name: 'Đấu trận khác' }).getAttribute('href')).toBe('/versus');
    expect(screen.queryByRole('link', { name: 'Đấu lại' })).toBeNull();
    expect(useAppStore.getState().lastBattle).toMatchObject({ mode: 'versus', playerId: 'momo', opponentId: 'yuki' });
    await waitFor(async () => expect(await storage.progress.listBattles()).toHaveLength(1));
    expect((await storage.progress.listBattles())[0]).toMatchObject({ outcome: 'victory', playerId: 'momo', opponentId: 'yuki', correct: 1 });
    expect(guest.getSnapshot().state).toBe('defeat');
  });

  it('says so when the guest is lost, counts nothing, and returns to the lobby', async () => {
    const guest = await hostWithGuest();
    act(() => guest.stageReady());
    await running();
    clock.advance(1500);

    act(() => guest.leave());
    expect(versusStatus()).toBe('disconnected');
    expect(screen.getByRole('alert').textContent).toMatch(/Đối thủ đã rời trận.*Trận đấu này không được tính\./);
    clock.advance(10_000);
    expect(await storage.progress.listBattles()).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Về phòng chờ' }));
    expect(await screen.findByRole('button', { name: 'Tạo phòng' })).toBeTruthy();
    expect(link.rooms()).toEqual([]);
  });
});

describe('joining a battle', () => {
  async function joinRoom(config = makeConfig()) {
    const room = await hostRoom('ABCD23', config);
    open();
    fireEvent.click(await screen.findByRole('radio', { name: /Yuki/ }));
    fireEvent.change(screen.getByLabelText('Mã phòng'), { target: { value: 'abcd23' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vào phòng' }));
    await screen.findByTestId('battle');
    return room.session();
  }

  it("plays on the left with this player's own fighter, sends the answer to the host, and shows the host's verdict", async () => {
    const host = await joinRoom();
    expect(screen.getByText('Yuki (Bạn)')).toBeTruthy();
    act(() => host.stageReady());
    await running();
    clock.advance(1500);
    expect(battleState()).toBe('questionActive');
    const id = questionId();
    expect(host.getSnapshot().question?.question.id).toBe(id);

    clickAnswer(correctOf(id));
    expect(host.getSnapshot().roundResolutions.right?.outcome).toBe('correct');
    expect(screen.getByTestId('feedback').getAttribute('data-outcome')).toBe('correct');
    expect(host.getSnapshot().sides.left.hp).toBeLessThan(host.getSnapshot().sides.left.maxHp);
  });

  it('shows a defeat as a defeat, records it, and offers another battle', async () => {
    const host = await joinRoom(makeConfig({ battle: { playerHP: 60 } }));
    act(() => host.stageReady());
    await running();
    clock.advance(1500);

    act(() => host.answer(correctOf(questionId())));
    act(() => host.animationComplete());
    expect(battleState()).toBe('defeat');
    expect(screen.getByTestId('ending').textContent).toBe('Thất bại');
    clock.advance(VERSUS_RESULT_DELAY_MS + 100);

    expect((await screen.findByTestId('result-headline')).textContent).toBe('Thất bại');
    await waitFor(async () => expect(await storage.progress.listBattles()).toHaveLength(1));
    expect((await storage.progress.listBattles())[0]).toMatchObject({ outcome: 'defeat', playerId: 'yuki', opponentId: 'momo' });
  });

  it('says so when the host is lost', async () => {
    const host = await joinRoom();
    act(() => host.stageReady());
    await running();
    clock.advance(1500);
    act(() => host.leave());
    expect(versusStatus()).toBe('disconnected');
    expect(screen.getByRole('alert').textContent).toMatch(/Đối thủ đã rời trận/);
  });
});
