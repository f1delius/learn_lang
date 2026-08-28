#!/usr/bin/env python3
"""Generate the deterministic synthetic .apkg fixture used by the A2 parser tests.

The output (`synthetic.apkg`) is committed. Only re-run this if the expected
values in `src/anki/parseApkg.test.ts` change.

    python3 -m venv .venv && .venv/bin/pip install genanki
    .venv/bin/python src/test/fixtures/make_fixture.py

Legacy format: genanki writes `collection.anki2` (schema v11), which the A2
legacy adapter reads. 3 notes, 2 fields ("Front"/"Back"), known values,
including a Unicode value and a note with tags.
"""

import genanki

MODEL = genanki.Model(
    1607392319,
    "Basic A2",
    fields=[{"name": "Front"}, {"name": "Back"}],
    templates=[
        {
            "name": "Card 1",
            "qfmt": "{{Front}}",
            "afmt": '{{FrontSide}}<hr id="answer">{{Back}}',
        }
    ],
)

DECK = genanki.Deck(2059400110, "Test Deck A2")

DECK.add_note(genanki.Note(model=MODEL, fields=["cat", "gato"], tags=["animal", "pet"], guid="fixt-note-1"))
DECK.add_note(genanki.Note(model=MODEL, fields=["dog", "perro"], guid="fixt-note-2"))
DECK.add_note(genanki.Note(model=MODEL, fields=["good morning", "buenos días"], guid="fixt-note-3"))

genanki.Package(DECK).write_to_file("src/test/fixtures/synthetic.apkg")
print("wrote src/test/fixtures/synthetic.apkg")
