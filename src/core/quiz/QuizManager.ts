import { ANSWER_IDS, isPlayable, type AnswerId, type PlayableQuestion, type Question } from '../schemas/question';
import { shuffle, type Rng } from '../util/rng';

export interface Choice {
  /** Position label shown to the player (A–D in display order). */
  label: AnswerId;
  /** The answer's own id in the question data; this is what gets submitted. */
  id: AnswerId;
  text: string;
}

export interface PreparedQuestion {
  question: PlayableQuestion;
  choices: Choice[];
  timeLimitMs: number;
}

export interface QuizOptions {
  rng: Rng;
  shuffleAnswers: boolean;
  /** Used when a question has no timeLimit of its own. */
  defaultTimeLimitSec: number;
}

/** Whether `answerId` is the correct answer to the question. The single place answers are judged. */
export function evaluateAnswer(question: PlayableQuestion, answerId: AnswerId): boolean {
  return question.correctAnswer === answerId;
}

/**
 * Serves questions for one battle: only playable ones (reviewed, with an answer
 * key), in random order, without repeats until the whole pool has been used.
 */
export class QuizManager {
  private readonly pool: PlayableQuestion[];
  private queue: PlayableQuestion[] = [];
  private last: PlayableQuestion | null = null;

  constructor(
    questions: readonly Question[],
    private readonly options: QuizOptions,
  ) {
    this.pool = questions.filter(isPlayable);
    if (this.pool.length === 0) {
      throw new Error('No playable questions: every question is missing an answer key or awaits review.');
    }
  }

  /** Number of distinct playable questions. */
  get size(): number {
    return this.pool.length;
  }

  next(): PreparedQuestion {
    if (this.queue.length === 0) this.refill();
    const question = this.queue.shift() as PlayableQuestion;
    this.last = question;

    const answers = this.options.shuffleAnswers ? shuffle(question.answers, this.options.rng) : question.answers;
    const choices = answers.map((answer, index) => ({
      label: ANSWER_IDS[index] as AnswerId,
      id: answer.id,
      text: answer.text,
    }));
    const seconds = question.timeLimit ?? this.options.defaultTimeLimitSec;
    return { question, choices, timeLimitMs: seconds * 1000 };
  }

  private refill(): void {
    this.queue = shuffle(this.pool, this.options.rng);
    // Avoid showing the same question twice in a row across a reshuffle.
    if (this.queue.length > 1 && this.queue[0] === this.last) {
      this.queue.push(this.queue.shift() as PlayableQuestion);
    }
  }
}
