# Question pack formats

How to write a file that Japanese Quiz Battle can import, and what the game exports. Ready-made examples are on the game's **Question packs** page and in `public/templates/`.

One rule holds for every format: **the game never decides which choice is correct.** A question whose source states no answer is imported as "no answer yet". It is saved, it can be edited, and it stays out of battles and practice until a person adds the answer.

## 1. JSON (import and export)

This is the game's own format and the only one that keeps everything. Export always produces it; importing an exported file gives back the same pack.

```json
{
  "schemaVersion": 1,
  "id": "my_first_pack",
  "name": { "vi": "Bộ câu hỏi mẫu", "en": "Example pack" },
  "description": { "vi": "…", "en": "…" },
  "level": "N5",
  "tags": ["example"],
  "source": "template",
  "createdAt": "2026-12-29T10:00:00.000Z",
  "updatedAt": "2026-12-29T10:00:00.000Z",
  "questions": [
    {
      "id": "sample-001",
      "level": "N5",
      "category": "vocabulary",
      "question": "「ねこ」の いみは どれですか。",
      "furigana": "",
      "translation": { "vi": "Nghĩa của \"ねこ\" là gì?", "en": "What does \"ねこ\" mean?" },
      "answers": [
        { "id": "A", "text": "con chó" },
        { "id": "B", "text": "con mèo" },
        { "id": "C", "text": "con chim" },
        { "id": "D", "text": "con cá" }
      ],
      "correctAnswer": "B",
      "explanation": { "vi": "ねこ (猫) là con mèo.", "en": "ねこ (猫) means cat." },
      "difficulty": 1,
      "timeLimit": 20,
      "tags": ["animals"],
      "status": "ready",
      "reviewNotes": []
    }
  ]
}
```

| Field | Required | Rules |
|---|---|---|
| `schemaVersion` | yes | `1` |
| `id` (pack) | yes | Letters without accents, digits, `-`, `_`. Not the ID of a pack included with the game. |
| `name`, `description` | name: yes | A text, or an object of language code → text. |
| `level` (pack and question) | yes | `N5`, `N4`, `N3`, `N2` or `N1`. |
| `id` (question) | yes | Same characters as a pack ID. Unique within the pack. |
| `category` | yes | `grammar`, `vocabulary`, `kanji`, `reading`, `listening`, `other`. |
| `question` | yes | Not empty. Write a blank to fill in as `___`. |
| `furigana` | no | The whole sentence with readings in square brackets: `水[みず]を 飲[の]みます`. |
| `answers` | yes | Exactly four, with the IDs `A`, `B`, `C`, `D` in that order, none empty, no two alike. |
| `correctAnswer` | see `status` | `A`–`D`. |
| `status` | no | `ready` (default; needs `correctAnswer`) or `needs_review` (not playable). |
| `reviewNotes` | no | Why the question waits for review, as codes such as `noAnswerKey`. |
| `translation`, `explanation` | no | A text, or an object of language code → text. |
| `difficulty` | no | Whole number 1–5. Default 1. |
| `timeLimit` | no | Seconds. Default: the battle's own limit. |
| `tags` | no | List of texts. |

The importer also reads:

- a bare list of questions (`[ {…}, {…} ]`) instead of a whole pack;
- the specification's question shape: `prompt` for `question`, `meaning` for `translation`, `options` (four texts) for `answers`, and `correctOptionIndex` (0–3) for `correctAnswer`.

On import, `status` is recomputed: a question with an answer is playable, one without is not.

## 2. CSV and Excel (.xlsx) (import and export)

The first row names the columns; each further row is one question. Column order does not matter.

| Column | Required | Also accepted as |
|---|---|---|
| `question` | yes | `prompt`, `Câu hỏi`, `問題` |
| `answerA` … `answerD` | yes | `optionA`, `A`, `option1`…`option4`, `Lựa chọn A`, `Đáp án A` |
| `correctAnswer` | no | `answer`, `correct`, `Đáp án`, `Đáp án đúng`, `正解` — a letter `A`–`D` |
| `correctOptionIndex` | no | An index `0`–`3`, as an alternative to `correctAnswer` |
| `id` | no | `Mã` — generated when empty |
| `level` | no | `Cấp độ` — the pack's level when empty |
| `category` | no | `Loại` — English, Vietnamese or Japanese names; the import's default when empty |
| `furigana` | no | |
| `translation`, `translation_vi`, `translation_en` | no | `meaning`, `Nghĩa` |
| `explanation`, `explanation_vi`, `explanation_en` | no | `Giải thích`, `解説` |
| `difficulty`, `timeLimit`, `tags` | no | `Độ khó`, `Thời gian`, `Nhãn` |

- CSV is read as UTF-8 (with or without a byte-order mark), UTF-16 with a mark, or Shift_JIS. Comma, semicolon and tab separators are detected. Exported CSV is UTF-8 with a mark, so Excel shows Japanese correctly.
- In a spreadsheet only the first sheet with content is read. Cells are taken as displayed; a formula contributes its shown value.
- Unknown columns are ignored and listed in the preview.
- A table keeps only Vietnamese and English texts. Other languages, `audio`, `image` and review notes survive only in JSON.
- A number in `correctAnswer`, or an index outside 0–3, is not interpreted: the row is shown as invalid for you to correct.

## 3. Word (.docx), PDF with selectable text, plain text (.txt) (import only)

These are free text, so the reader needs a recognisable layout:

```text
1. 「ねこ」の いみは どれですか。
A. con chó
B. con mèo
C. con chim
D. con cá
Đáp án: B
Giải thích: ねこ (猫) là con mèo.

2. わたしは まいにち がっこう（　）いきます。
A. を　B. に　C. が　D. で

Đáp án
2. B
```

- **Question**: starts with a number and `.` `)` `:` or `、` — or with `問1`, `第1問`, `Câu 1`, `Q1`, `Question 1`. Unnumbered questions are not recognised.
- **Choices**: `A`–`D` (any width, upper or lower case) followed by `.` `)` `:` or `、`, or `①`–`④`. Several may share a line.
- **Answer** (optional): `Đáp án: B`, `Answer: B`, `正解：B`, `答え: B` inside the question, or an answer-key section — a line `Đáp án` / `Answer key` / `解答` followed by entries such as `1. B  2. A` or `1-B`.
- **Explanation / meaning** (optional): `Giải thích:` / `Explanation:` / `解説:`, and `Nghĩa:` / `Meaning:` / `意味:`.
- Lines that wrap are joined to what they continue.

What is deliberately **not** read as an answer: bold, colour, highlighting, underline, an asterisk, a tick.

When the source is unclear, nothing is assumed:

| Situation | Result |
|---|---|
| No answer stated | Imported as "no answer yet". |
| Two different answers for one question | No answer; the record says so. |
| Answer in a different notation from the choices (`2` for lettered choices) | Kept as written and shown as invalid. |
| Choice labels out of order or repeated | The answer is dropped; the record says so. |
| More than four choices | Invalid until you discard the extra ones. |
| Two questions with the same number, and an answer key | The key is not applied to them. |

Known limits of text extraction are listed in `docs/reports/PHASE_5_REPORT.md`.

## 4. Not supported

| File | Why | What to do |
|---|---|---|
| Scanned PDF | It contains pictures of pages, not text. Reading it needs OCR, which the game does not have. | Use the original document, or type the questions into a template. |
| `.doc` (Word 97–2003) | Old binary format. | Open in Word, *Save as* `.docx`. |
| `.xls` (Excel 97–2003) | Old binary format. | Open in Excel, *Save as* `.xlsx`. |
| Password-protected PDF | Cannot be opened. | Remove the password. |

Limits: 10 MB per file, 2,000 questions per pack, 300 pages per PDF.
