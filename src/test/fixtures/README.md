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

## `synthetic-modern.apkg` (committed)

The modern-format (`collection.anki21b`, zstd + schema v18) counterpart, read by
the B1 `v18Adapter`. Decks **"Test Deck B1"**, **"Test Deck B1::Sub"** (nested,
stored with the `0x1f` separator) and **"Cloze Deck B1"**; note types
**"Basic B1"** (`Front`/`Back`, stored out of `ord` order) and **"Cloze B1"**.
It also carries a protobuf `media` manifest with one image (`dot.png`) and one
audio file (`sound.mp3`), both zstd-compressed, for the B2 media tests. genanki
can't write this format and a real export needs a full Anki install, so the
fixture is hand-built. Needs the `zstd` CLI:

```sh
node src/test/fixtures/make_modern_fixture.mjs
```

## Real decks (git-ignored)

Drop a real legacy `.apkg` here (e.g. `Kaishi 1.5k.apkg`) for manual import
testing in later phases. `src/test/fixtures/*.apkg` is git-ignored except
`synthetic.apkg`, so real decks — often 100 MB+ of audio — never enter history.
