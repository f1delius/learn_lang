# Test fixtures

## `synthetic.apkg` (committed)

A tiny deterministic legacy `.apkg` — deck **"Test Deck A2"**, note type
**"Basic A2"** (`Front`, `Back`), 3 notes with known values (one Unicode, one
tagged). Regenerate only if the expectations in
[`src/anki/parseApkg.test.ts`](../../anki/parseApkg.test.ts) change:

```sh
python3 -m venv .venv && .venv/bin/pip install genanki
.venv/bin/python src/test/fixtures/make_fixture.py
```

## Real decks (git-ignored)

Drop a real legacy `.apkg` here (e.g. `Kaishi 1.5k.apkg`) for manual import
testing in later phases. `src/test/fixtures/*.apkg` is git-ignored except
`synthetic.apkg`, so real decks — often 100 MB+ of audio — never enter history.
