# RecallMint

**Study the things you were sure you knew.** Turn your notes into checkable questions, predict how well you will do, then see where confidence outruns recall.

[Open the study garden](https://cybom.github.io/recallmint/#en) · [中文说明](README.zh-CN.md) · [中文体验](https://cybom.github.io/recallmint/#zh) · [Checks](https://github.com/cybom/recallmint/actions/workflows/checks.yml) · [MIT](LICENSE)

![The illustrated Lumen-8 study dashboard. Five questions are due, including two confident misses.](docs/workspace.png)

### Try a two-minute experiment

1. Open **Start review** on the fictional Lumen-8 deck. Answer the KV cache question and commit to your confidence **before** revealing the reference.
2. Compare your recall with the highlighted source. Try **Missed** with high confidence. Open **Progress** to see your answer and the exact numerator behind each confidence band.
3. Open **Cards → Revise sources**. Change a quoted sentence. The preview names affected cards. After saving, the study queue quarantines them until the original wording returns or a learner links fresh evidence.
4. Start your own deck in **Library**. Paste the [sample notes](examples/notes.md) into **Add notes**. Edit, reject or accept each draft. Or import this [portable deck](examples/field.json) directly.

The sample includes invented history. Counts change with local time and study activity. Use **Library → Add demo copy** to start over without losing work.

## Three loops in one workspace

| Goal | Mechanism |
| --- | --- |
| Keep answers connected to the material | Literal quotes, source context, page and line pointers, revision previews and drift checks. Citewake import takes current sources only. |
| Spend a short break well | Due queue, prerequisite map, weak-spot sprints, timed mixed-topic exams, targeted retry and a downloadable missed-question worksheet. |
| Find misplaced confidence | Personal answers, three confidence bands, daily activity, seven-day load forecast and a persistent flag for high-confidence mistakes. AI feedback is optional and never assigns a grade. |

### How scheduling works

A correct answer earns one day first. Further credited successes grow the interval by about 1.35×, 2× or 2.35× according to confidence, with a one-day minimum increase and a 120-day cap. Correct repeats within 12 hours of a credited success do not extend it. An incomplete answer is due in three hours. A miss is due in 12 minutes, or five if you were certain. Two spaced successes clear a confident miss. These are inspectable heuristics, not a validated memory model.

The daily queue unlocks new chapters after each prerequisite contains at least one current card with a positive streak and its own prerequisites are open. Reviewed cards remain eligible. Sprints and exams allow manual practice anywhere except paused cards. All graded attempts affect scheduling. A partial answer earns half a point in session scores and no credit in full-recall accuracy. A session saves each rated answer. Leaving before grading loses ungraded work.

## Run locally

Open `docs/index.html` from a downloaded checkout or serve it with [Node.js](https://nodejs.org/) 24.12+ on loopback. The committed build and CLI need no package installation. A consistent HTTP origin is recommended for browser storage.

```sh
git clone https://github.com/cybom/recallmint.git
cd recallmint
node bin/recallmint.ts serve --port 4391
# http://127.0.0.1:4391/
```

### Local AI

Use a Chat Completions compatible model. Start your own model separately. For example, with a local [Ollama](https://github.com/ollama/ollama) model already installed, set its exact name before launch.

```sh
RECALLMINT_MODEL=your-installed-model node bin/recallmint.ts
```

```powershell
$env:RECALLMINT_MODEL = "your-installed-model"
node bin/recallmint.ts
```

The base URL defaults to `http://127.0.0.1:11434/v1`. Set `RECALLMINT_BASE_URL` to change it. Optional `RECALLMINT_KEY` stays on the Node side. Remote hosts require HTTPS and `RECALLMINT_ALLOW_REMOTE=1`. Use `RECALLMINT_JSON=0` if your endpoint lacks JSON mode or `RECALLMINT_MODERN=1` for `max_completion_tokens`. Run only on a trusted machine. Avoid personal material on shared hosts.

- Static mode has no inference endpoint. Use **View prompt & import a response** to work with another model manually. Check the prompt before sharing. No model is needed for local note parsing or practice.
- **Send to model** transmits the selected note (up to 14,500 characters), or a written answer with its question, reference and quote, to the configured provider. The CLI sends notes only with `--ai`.
- Drafts need a question mark, a distinct question and a verbatim source passage. An exact quotation can still support a misleading card. Review every answer. Generated explanations may be wrong. Model output is treated as text or validated data.
- A local smoke test used llama.cpp and Qwen2.5-0.5B-Instruct Q4_K_M. On two tiny library notes it produced two English questions and one Chinese question with matching quotations. A repeated follow-up question was suppressed. This checks integration on synthetic inputs. It does not measure educational benefit.

## File workflows

```sh
node bin/recallmint.ts create examples/notes.md > deck.json
node bin/recallmint.ts check deck.json
node bin/recallmint.ts worksheet deck.json > practice.md
node bin/recallmint.ts anki deck.json > cards.tsv
node bin/recallmint.ts sample --zh > demo.json
```

Use UTF-8 output, such as Bash or PowerShell 7.4+. Add `--ai` to `create` only if the note may be sent to the configured model. A check exits with 2 for stale citations, 1 for errors, 0 otherwise. Output files can contain sensitive text.

- The local parser accepts `term: definition`, `question :: answer`, bold terms, highlighted terms and unambiguous numeric blanks. It considers the first 150 matches. Long prose often needs manual work.
- [Anki text export](https://docs.ankiweb.net/importing/text-files.html) uses UTF-8 tab-separated front, back and topic tag. Import reads the first two simple fields per physical line, without history or HTML. This is a text bridge, not an APKG reader. Avoid opening untrusted deck text in a spreadsheet.
- With Python 3.10+ and `pypdf`, convert a **trusted, text-based** PDF using `python tools/pdf_notes.py course.pdf course.txt`. Import the TXT from **Add notes**. Form feeds separate pages. Verify reading order, especially for columns and formulas. OCR is outside this converter.
- [Citewake](https://github.com/cybom/citewake) JSON is accepted from **Add notes → Import from Citewake**. Choose one current source. Unverified claims and old editions are excluded.

## Storage and limits

A library lives in IndexedDB for the current browser origin. It is not encrypted or synced. The app checks revisions to prevent a stale tab from overwriting a newer library. If storage is unavailable, an explicit warning indicates temporary mode. Back up regularly. A portable deck includes **complete sources**, without attempts. A full backup includes **all typed answers**, dates and source text. Restoring requires confirmation. Keep private study material outside your public checkout.

Up to 20 decks, 48 topics, 48 sources, 1,500 cards and 60,000 attempts per deck, subject to a 126 MB serialized library limit and browser storage quotas. Use smaller decks on phones. Preserve backups before major edits. Changing a card’s question, answer or evidence resets its history.

## Development

```sh
npm ci --ignore-scripts
npm run check
npm run build
npm test
npm run test:browser
```

The browser check uses Chrome, Edge on Windows, or `BROWSER_PATH`. It runs without external HTTP requests and checks real practice, backup/restore, source changes, mock exams, English and Chinese layouts, six widths and automated accessibility rules. Source lives in [src](src), [web](web) and [bin](bin). Generated assets and dependency notices live in [docs](docs).

Design references include [DeepTutor](https://github.com/HKUDS/DeepTutor) for learning from material, [Anki](https://github.com/ankitects/anki) for durable card workflows, and [Open Notebook](https://github.com/lfnovo/open-notebook) for a local source library. The example course is original, with fictional parameters. For background see the [Hugging Face course](https://huggingface.co/learn/llm-course/chapter1/6) and [cache guide](https://huggingface.co/docs/transformers/en/kv_cache).

[MIT](LICENSE) · Contributions with small reproducible notes and tests are welcome. Use fictional data in public issues.
