# RAG-Pipeline — Audio DNA

Diese Dokumentation erklärt die komplette Retrieval-Pipeline unter `backend/rag/`: was jedes
Modul tut, **warum** es so gebaut ist, welche Konzepte dahinterstehen, und was zuletzt geändert
wurde. Zielgruppe: ich selbst in drei Monaten.

> ## Produktionsstand in fünf Zeilen (Stand 2026-09-07)
>
> - Das Retrieval ist **reine Dense-Vektorsuche** über pgvector. Kein Hybrid Search (das wäre
>   dense + BM25 mit Rank-Fusion), keine lexikalische Suche über `chunks`.
> - Der **Metadatenfilter ist aus**. `retrieve_grounding_context` reicht `use_filter` nicht durch;
>   der Parameter lebt nur noch als Messvariante in `eval_retrieval.py`. Grund: Abschnitt 4b.
> - Der Produktionspfad ist **trait-orientiert**: 5 feste Queries aus `trait_queries.py`, je
>   `top_k=2`, dedupliziert → 5 bis 10 Chunks ins Prompt. Der Dimensions-Pfad ist raus.
> - Die Queries sind **nutzerunabhängig**. Das RAG personalisiert nichts, es liefert den
>   allgemeinen Forschungsstand; personalisiert wird über das Musikprofil im Prompt. Cachebar.
> - `genre_mapping.py` wird von **keiner** Produktionsstelle aufgerufen (nur seine Konstanten von
>   den zwei Experiment-Modulen). Bleibt als Unterbau der Experimente und als Kandidat für ein
>   Frontend-Feature liegen.

---

## 1. Wozu das Ganze? (Big Picture)

Audio DNA leitet aus Spotify-Hördaten ein Big-Five-Persönlichkeitsprofil ab. Die Zuordnung
„Musik → Persönlichkeit" ist wissenschaftlich heikel (die Effekte sind klein). Statt den LLM
frei raten zu lassen, soll er sich auf **echte Forschungsliteratur** stützen. Genau das ist der
Job dieser RAG-Pipeline:

> **RAG = Retrieval-Augmented Generation.** Man sucht (retrieval) relevante Textstellen aus
> einer Wissensbasis und gibt sie dem LLM als Kontext mit, bevor er antwortet (generation).
> Statt „was weiß das Modell zufällig" → „was steht in *diesen* Papern".

Die Wissensbasis sind **6 Paper** zu Musikgeschmack & Persönlichkeit (`documents/`): Rentfrow &
Gosling (2003), Rentfrow/Goldberg/Levitin (2011), Langmeyer (2012), Schäfer & Mehlhorn (2017),
Anderson (2021, Spotify-Streaming-Daten) und Sust (2023). Sie werden in kleine Stücke („Chunks")
zerlegt, in Vektoren übersetzt („Embeddings") und in Postgres gespeichert. Bei einer Anfrage
übersetzen wir auch die Frage in einen Vektor und suchen die ähnlichsten Chunks.

**Vier der PDFs liegen nicht im Repo**, weil die Verlage eine Weitergabe nicht erlauben. Für einen
Ingest gehören sie unter genau diesen Namen nach `backend/rag/documents/`, sonst bricht das Skript
ab (es ersetzt immer den kompletten Bestand in der DB). Links zu allen Arbeiten stehen im
[Haupt-README](../../README.md#-literature).

| Datei | im Repo? |
|---|---|
| `Anderson_2021.pdf` | nein |
| `Langmeyer_2012.pdf` | nein |
| `Rentfrow_Goldberg_Levitin_2011.pdf` | nein |
| `Rentfrow_Gosling_2003.pdf` | nein |
| `Schaefer_Mehlhorn_2017.md` | ja, eigene Zusammenfassung |
| `Sust_2023.pdf` | ja, CC BY 4.0 |

**Zwei getrennte Aufgaben in diesem Ordner, nicht verwechseln:**

| Aufgabe | Modul | Input | Output | im Produktionspfad? |
|---|---|---|---|---|
| Literatur durchsuchbar machen | `load_documents`, `chunking`, `embed`, `chunk_tagging`, `ingest` | PDF/MD-Paper | getaggte, embeddete Chunks in der DB | ja (offline, beim Ingest) |
| Passende Chunks finden | `trait_queries`, `repository.search_similar_chunks` | ein Big-Five-Trait | Top-k Belegstellen | **ja** |
| Passende Chunks finden (alter Pfad) | `dimension_queries`, `compare_query_strategies` | eine MUSIC-Dimension | Top-k Belegstellen | nein, nur Experiment |
| Genre → MUSIC-Dimension zuordnen | `genre_mapping.py` | ein Spotify-Genre-String (`"synthpop"`) | eine von 5 Dimensionen | **nein** (siehe unten) |

Das **MUSIC-Modell** (Rentfrow, Goldberg & Levitin 2011) sind 5 Musik-Präferenz-Dimensionen:
**M**ellow, **U**npretentious, **S**ophisticated, **I**ntense, **C**ontemporary.

> **Wichtige Weiterentwicklung (siehe Abschnitt „Trait-orientiertes Retrieval"):** Inzwischen gibt
> es zwei Retrieval-Ansätze. Der dimensions-orientierte Pfad (oben) war der erste. Der Produktions-
> pfad ist jetzt **trait-orientiert** (eine Query pro Big-Five-Trait), weil der Output an den 5
> Traits hängt, nicht an den 5 Musik-Dimensionen — und für C/A/N gibt es keine passende Dimension.
> Der Dimensions-Pfad ist aus dem Grounding entfernt (gemessen: identische Scores, ~2x Kontext).

---

## 2. Grundkonzepte (einmal sauber erklärt)

### Embedding
Ein neuronales Modell (`all-MiniLM-L6-v2`) übersetzt einen Text in einen Vektor aus 384 Zahlen.
Ähnliche Bedeutung → ähnliche Vektoren. So wird „Bedeutung" rechenbar.

### Cosinus-Ähnlichkeit / -Distanz
Maß dafür, wie ähnlich sich zwei Vektoren zeigen (Winkel zwischen ihnen).
- **Similarity** 1.0 = identische Richtung, 0.0 = unabhängig, -1.0 = gegensätzlich.
- **Distanz** = `1 - similarity`. pgvector rechnet in Distanz; wir rechnen für die Ausgabe
  zurück auf Similarity, weil „0.78 ähnlich" intuitiver ist als „0.22 Distanz".

### Symmetrischer Encoder (wichtig!)
`all-MiniLM-L6-v2` embeddet Frage und Zieltext mit **demselben** Modell, ohne Spezial-Präfixe.
Konsequenz: **Je ähnlicher die Frage in Sprache, Länge und Stil zum Zieltext ist, desto besser
der Treffer.** Eine deutsche 3-Wort-Frage passt schlecht auf englische Fließtext-Absätze — auch
wenn sie inhaltlich gemeint ist. Dieses Prinzip erklärt fast alle unserer Retrieval-Ergebnisse.
(Das Modell ist zudem überwiegend **englisch** trainiert → deutsche Queries sind doppelt im
Nachteil.)

---

## 3. Die Pipeline Schritt für Schritt

### 3.1 `load_documents.py` — Rohtext laden
`load_documents(path)` liest ein `.pdf` (via PyMuPDF/`fitz`) oder `.md` und gibt reinen Text
zurück. Unverändert, simpel.

### 3.2 `chunking.py` — in Stücke schneiden + Müll filtern

**Warum chunken?** Ein ganzes Paper ist als ein Vektor zu grob. Man zerlegt es in ~1000-Zeichen-
Stücke mit 200 Zeichen Überlappung (damit ein am Rand zerschnittener Gedanke nicht verloren geht).

**Was zuletzt geändert wurde — Boilerplate-Filter.** PDFs von Fachzeitschriften enthalten auf
*jeder Seite* Kopf-/Fußzeilen (Journal-Name, Autorennamen, Copyright, Download-URLs). Ungefiltert
landen die als Rauschen in den Chunks und verschlechtern die Embeddings. Zwei Mechanismen:

1. **`_BOILERPLATE_PATTERNS`** — kuratierte Regex-Liste für *bekannte, konkrete* Muster
   (APA-Copyright-Zeile, DOI-Präfix, „Downloaded from http…"). Gut für Muster, die in vielen
   Papern gleich aussehen.
2. **`_strip_repeated_lines`** — der eigentlich clevere Teil: Kopf-/Fußzeilen sind pro Paper
   *unterschiedlich* (mal „RENTFROW AND GOSLING", mal „A. Langmeyer et al."), aber sie
   **wiederholen sich wörtlich** auf jeder Seite. Also: zähle alle Zeilen (`Counter`), wirf die
   raus, die ≥3× vorkommen und kurz genug für eine Kopfzeile sind (≤150 Zeichen). Das skaliert
   automatisch auf neue Paper, ohne dass ich für jedes neue PDF Regexes pflegen muss.

**`is_boilerplate(chunk)`** ist ein Sicherheitsnetz auf Chunk-Ebene (fängt zu kurze Rest-Chunks
< 200 Zeichen ab). *Vorher hatte diese Funktion zwei Bugs* (`chunk < MIN_LENGTH` verglich String
mit Int; `chunk in _PATTERNS` prüfte Gleichheit statt Regex-Match) — beide gefixt und die Funktion
wird jetzt tatsächlich aufgerufen.

> **Ehrliche Grenze:** Der Sentence-Split `text.split(". ")` ist fragil (bricht bei „e.g.",
> „et al.", „r = .15"). Für diesen kleinen Korpus okay, aber der offensichtlichste nächste
> Verbesserungspunkt.

### 3.3 `embed.py` — Text → Vektor
- `embed_text(text)` — ein String → ein 384-dim-Vektor.
- **`embed_texts(texts)`** (neu) — eine **Liste** von Strings → Liste von Vektoren, in *einem*
  Modell-Aufruf. `SentenceTransformer.encode()` verarbeitet Batches intern viel effizienter als
  N Einzelaufrufe in einer Schleife. Wird beim Stem-Embedding und beim Batch-Genre-Mapping genutzt.

### 3.4 `chunk_tagging.py` (neu) — Chunks mit Metadaten versehen

**Zweck:** Jeden Chunk mit den MUSIC-Dimensionen und Big-Five-Traits taggen, die er *behandelt*.
Diese Tags ermöglichen später gefiltertes Retrieval (siehe 3.7).

**Warum lexikalisch (Stichwortsuche) statt per Embedding?** Beim Query-Vergleich haben wir
gesehen, dass Embeddings über diesen kleinen Korpus auf generische Chunks kollabieren. Fürs
*Tagging* will ich das Gegenteil: präzise, deterministisch, nachvollziehbar. Ein Chunk bekommt
das Tag `Intense`, wenn er charakteristisches Vokabular enthält (`"intense"`, `"rock"`, `"punk"`,
`"heavy metal"`…). `DIMENSION_VOCAB` und `TRAIT_VOCAB` sind kuratierte Wortlisten; Matching per
**Wortgrenzen-Regex** (`\brock\b`), damit `"rock"` nicht in `"rockville"` matcht.

Ein Chunk kann **mehrere** Tags tragen (die Meta-Analyse-Zusammenfassung nennt alle 5 Dimensionen)
oder **keins** (reine Methodik-Absätze). `tag_chunk(text)` gibt `(dimensions, traits)` zurück.

**Ergebnis an echten Daten (nachgemessen 2026-09-07 über alle 514 Chunks):**

| | ohne Tag | Verteilung |
|---|---|---|
| `dimensions` | **70 %** (359/514) | Intense 103 · Sophisticated 83 · Contemporary 82 · Unpretentious 57 · Mellow 44 |
| `traits` | **81 %** (418/514) | Openness 64 · Extraversion 47 · Conscientiousness 40 · Neuroticism 37 · Agreeableness 36 |

Die ungetaggten Chunks sind überwiegend generische Methodik-Absätze, die man aus einer
dimensionsspezifischen Suche draußen haben will. (Frühere Angabe „75 %" bezog sich auf 328 Chunks.)

Die **81 % ohne Trait-Tag** sind die entscheidende Zahl für Abschnitt 4b: ein harter Trait-Filter
wirft im Schnitt vier von fünf Chunks weg, bevor überhaupt gemessen wird.

### 3.5 `ingest.py` — alles zusammenführen
Orchestriert: für jedes Dokument → laden → chunken → für jeden Chunk embedden **und taggen** →
`Chunks`-Objekt bauen → `replace_chunks` (leert die Tabelle und schreibt alles neu, atomar).
Der neue Teil ist der `tag_chunk`-Aufruf, der `dimensions` und `traits` befüllt.

### 3.6 Datenbank: `models.py` + Migration

Die `Chunks`-Tabelle hat neu zwei Spalten:
```python
dimensions = Column(ARRAY(String), nullable=False, default=list)
traits     = Column(ARRAY(String), nullable=False, default=list)
```
`ARRAY(String)` ist ein natives Postgres-Array — ein Chunk kann mehrere Dimensionen tragen, ohne
Extra-Tabelle. Filterbar per `wert = ANY(spalte)`.

Die **Alembic-Migration** `c2d4e6f80a1b_add_chunk_metadata.py` fügt die Spalten hinzu. Wichtig:
`server_default='{}'` (leeres Array) füllt die bestehenden Zeilen, damit `NOT NULL` beim
Hinzufügen nicht bricht.

> **Konzept Migration:** Der Code-`Column` beschreibt, wie die Tabelle aussehen *soll*. Damit die
> echte DB-Tabelle nachzieht, braucht es ein Migrations-Skript (`alembic upgrade`). `replace_chunks`
> löscht nur *Zeilen*, nicht *Spalten* — die Spalte muss vorher per Migration existieren.

### 3.7 `repository.py` — die Suche

`search_similar_chunks(db, query_vector, top_k, dimension=None, trait=None)`:
```python
distance = Chunks.embedding.cosine_distance(query_vector)
query = db.query(Chunks, distance.label("distance"))
if dimension is not None:
    query = query.filter(Chunks.dimensions.any(dimension))   # dimension = ANY(chunks.dimensions)
if trait is not None:
    query = query.filter(Chunks.traits.any(trait))
rows = query.order_by(distance).limit(top_k).all()
return [(chunk, 1.0 - distance_value) for chunk, distance_value in rows]
```

Zwei Änderungen:
1. **Gibt jetzt `(Chunk, Similarity)`-Tupel zurück** statt nur Chunks — damit ich sehe, *wie gut*
   ein Treffer ist (und Strategien vergleichen kann).
2. **Optionale Filter** `dimension`/`trait` → **metadatengefiltertes Retrieval**.

> **Konzept filtered vector search:** reine Vektorsuche = „semantisch am ähnlichsten". Gefiltert =
> erst **hart filtern** nach Metadaten (nur Chunks mit Tag `Sophisticated`), *dann* innerhalb
> dieser Teilmenge semantisch sortieren. Kombiniert Präzision (Filter) mit Semantik (Vektor).
>
> **Begriffskorrektur (2026-09-07):** Das hieß hier früher „Hybrid-Retrieval". Falsch. *Hybrid
> Search* meint die **Fusion zweier Retrieval-Verfahren** — dense (Embeddings) plus sparse/
> lexikalisch (BM25, `tsvector`) — deren Trefferlisten zusammengeführt werden, klassisch per
> Reciprocal Rank Fusion. Hier gibt es nur **ein** Verfahren, das auf einer Teilmenge läuft; der
> korrekte Name ist *filtered vector search* (so nennt es z.B. Qdrant). Im Backend existiert keine
> lexikalische Suche über `chunks`; lexikalisch ist nur das **Tagging beim Ingest**, also
> Schreibzeit, nicht Suchzeit.
>
> **Und: produktiv ist dieser Filter aus.** Siehe Abschnitt 4b. Der Produktionspfad ist reine
> Dense-Vektorsuche.

### 3.8 `dimension_queries.py` (neu) — wie formuliere ich die Frage?

Der Knackpunkt: Mit *welchem* Vektor suche ich pro Dimension? Drei Strategien zum Vergleich:

- **A `centroid_query`** — Mittelwert aller Genre-Stem-Embeddings der Dimension. *Schwäche:*
  mittelt 15-22 stilistisch gestreute Genres zu einem unspezifischen Punkt.
- **B `description_query`** — Embedding der kurzen **deutschen** `description`. *Confound:*
  deutsch gegen englischen Korpus → doppelt benachteiligt (siehe symmetrischer Encoder).
- **C `trait_query`** — **englischer Fließtext-Satz**, der den Persönlichkeit×Dimension-Zusammenhang
  benennt, im Stil der Zielpassagen. `DIMENSION_TRAIT_QUERIES` hält diese Sätze.

**Zuletzt geschärft (Schritt 2):** Die C-Queries teilten sich anfangs zu viel Vokabular
(„preference for … music … personality traits"), was zu Kollisionen führte. Jetzt führt jede
Query mit ihren *eigenen* Adjektiven + Genres + dem spezifischen Trait (z.B. Intense →
„sensation seeking and openness … rock, punk, heavy metal, alternative").

### 3.9 `compare_query_strategies.py` (neu) — das Experiment
Läuft alle 5 Dimensionen × 4 Varianten (A, B, C, **C+Filter**) durch und druckt Treffer + Scores
nebeneinander. Das ist kein Produktionscode, sondern mein Messinstrument, um zu *sehen*, welche
Strategie schärfere Treffer liefert.

---

## 4. Was die Experimente ergeben haben (die Erkenntnisse)

1. **Score steigt klar A < B < C** (typisch ~0.33 → ~0.45 → ~0.75). Bestätigt das Prinzip
   des symmetrischen Encoders: Query in Sprache + Stil des Korpus = viel höhere Similarity.
2. **B (deutsche Beschreibung) ist eine Sackgasse:** höherer Score als A, aber kaum trennschärfer —
   die deutsche Query greift im englischen Korpus immer denselben zentralen Chunk. Sprach-Mismatch.
3. **C ist die richtige Richtung:** zieht inhaltstragende Befunde statt Methodik-Boilerplate.
4. **Der Filter brachte auf dem Dimensions-Pfad einen strukturellen Gewinn:** die ungetaggten
   Boilerplate-Chunks sind ausgeschlossen; er half am meisten dort, wo der generische Chunk *nicht*
   dimensionsgetaggt war (Mellow, Sophisticated verbesserten sich deutlich).
   > **Achtung, gilt nicht mehr für den Produktionspfad.** Dieser Punkt wurde an *Similarity-Scores*
   > auf dem **Dimensions**-Pfad beurteilt. Auf dem trait-orientierten Produktionspfad, gemessen an
   > *recall@k*, gilt das Gegenteil: gefiltert ist schlechter, der Filter ist aus. Siehe 4b.
5. **Ehrliche Restgrenze = Chunking-Artefakt, kein Bug:** Die Schäfer-Zusammenfassung packt mehrere
   Korrelationen in einen großen Chunk. Der ist damit *korrekt* mit mehreren Dimensionen getaggt und
   taucht bei mehreren oben auf — er *ist* für alle relevant. Der nächste Hebel wäre feineres
   Chunking (eine Korrelation pro Chunk).

---

## 4b. Trait-orientiertes Retrieval + Evaluation (aktueller Produktionsstand)

Der dimensions-orientierte Pfad (Abschnitte 3.7–3.9) war der erste Ansatz. Das eigentliche Ziel
ist aber: pro **Big-Five-Trait** einen Beleg ins LLM-Prompt geben, denn der Output hat 5 Traits,
nicht 5 Musik-Dimensionen. Für Openness/Extraversion deckt sich Dimension ↔ Trait zufällig; für
Conscientiousness/Agreeableness/Neuroticism gibt es **keine** saubere Dimension.

### `trait_queries.py` (neu)
Eine handgeschriebene, englische Fließtext-Query **pro Trait** (`big_five_query(trait)`), im Stil
der Zielpassagen (symmetrischer Encoder). Für C/A/N bewusst mit Verhaltens-Vokabular (repetition,
listening frequency, diversity), damit die Anderson-Verhaltens-Chunks ziehen. Die Queries sind
gegen das Eval getunt.

### Produktionsentscheidung: nur Trait-Pfad, ungefiltert
- **Dimensions-Pfad raus.** Empirisch (science-mode, gleiches Profil): identische Scores und gleich
  gute Reasonings, aber ~2x Kontext-Tokens (~21% teurer). Der Pfad zog überwiegend Hintergrund-Chunks.
- **Filter aus.** Der Trait-Tag-Filter schließt valide, aber **ungetaggte** Chunks aus. Ungefiltert
  ist messbar besser (`recall@5` 1.00 statt 0.80). Der Filter kommt zurück, sobald das Chunking
  feiner ist — oder besser als *Soft Boost im Ranking* statt als hartes `WHERE`, damit ein
  ungetaggter Chunk mit sehr hoher Similarity weiterhin gewinnen kann.

  **Der konkrete Fall (nachgestellt 2026-09-07).** In `Schaefer_Mehlhorn_2017.md` schneidet der
  Chunker mitten in eine Bullet-Liste:

  ```
  chunk 4 (Ende):   "- **Neuroticism:** No consistent relationship, despite theoretical expectations"
  chunk 5 (Anfang): "Individual studies found links to Intense or Mellow music, but these did not
                     replicate in aggregate."
  ```

  Chunk 5 trägt den Befund, enthält das Wort „Neuroticism" aber nicht mehr — getaggt ist er
  deshalb nur mit `traits=['Openness']` (falsch-positiv, weil zufällig „Openness → Sophisticated"
  im selben Chunk steht). Mit `trait='Neuroticism'` fliegt genau dieser Beleg raus, bevor die
  Vektorsuche ihn sehen darf. Und sie *würde* ihn finden: die Neuroticism-Query in
  `trait_queries.py` sagt fast wörtlich dasselbe.

  **Merksatz:** Ein Prefilter kann einen Tagging-Fehler nicht reparieren, er zementiert ihn.
  Das Tagging produziert hier beide Fehlerarten gleichzeitig (Chunk 5: False Negative für
  Neuroticism, False Positive für Openness).
- **Bonus:** Der Trait-Pfad ist **nutzer-unabhängig** (gleiche 5 Queries für alle) → das Grounding
  ist cachebar/vorberechenbar (nächster Kosten-Hebel).

### `eval_retrieval.py` — recall@k
Formales Retrieval-Eval, trait-gekeyed, **any-of**: pro Trait mehrere gegen den Korpus verifizierte
Belegstellen (jeweils in 1–2 Chunks), ein Treffer genügt. „Single-gold"-recall unterschätzt, weil
pro Trait mehrere valide Chunks existieren.

**Baseline (6 Paper / 514 Chunks), ungefiltert:** `recall@1 = 0.80`, `recall@5 = 1.00`.
Gefiltert schlechter (`recall@5 = 0.80`) — siehe Tagging-Lücke oben.

### Zentrale Erkenntnis für die Kalibrierung
**Evidenz *über* einen Trait ≠ Evidenz *für* eine Richtung.** Für C/A/N sagt die retrievte Literatur
überwiegend „near-zero / kein konsistenter Zusammenhang". Deshalb hält der Science-Mode diese Traits
ehrlich nahe 0.5 mit `confidence: low` — nicht weil das Retrieval versagt, sondern weil die Studien
schlicht keine verlässliche Richtung hergeben.

---

## 5. Wie man alles ausführt

Die DB läuft im Docker-Netz unter dem Hostnamen `db`. **Vom Host (Mac) aus** ist der nicht
auflösbar — der Port 5432 ist aber nach `localhost` gemappt. Also `DATABASE_URL` für Host-Runs
auf `localhost` überschreiben (echte Env-Var schlägt den `.env`-Wert):

```bash
# 1. DB starten
docker compose up -d db

# 2. Für Host-Runs: Credentials aus .env ziehen, Host auf localhost umbiegen
source venv/bin/activate
set -a && source .env && set +a
export DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@localhost:5432/${POSTGRES_DB}"

# offline, damit sentence-transformers nicht bei jedem Start HuggingFace anpingt
export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1

# 3. Schema aktualisieren (Migration von der Repo-Wurzel mit explizitem Config-Pfad)
alembic -c backend/alembic.ini upgrade head

# 4. Paper einlesen, chunken, taggen, embedden, speichern
python -m backend.rag.ingest

# 5. Query-Strategien vergleichen
python -m backend.rag.compare_query_strategies
```

Einzelne Module haben `__main__`-Selbsttests: `python -m backend.rag.genre_mapping` (Regressions-
tests + Threshold-Sweep), `python -m backend.rag.chunk_tagging` (Tagging an Beispielen).

---

## 6. Geänderte/neue Dateien (Änderungsübersicht)

| Datei | Status | Kern der Änderung |
|---|---|---|
| `embed.py` | geändert | `embed_texts()` für Batch-Embedding ergänzt |
| `genre_mapping.py` | überarbeitet | Prosa-Anchor → Stem-Prototypen (Max-Similarity); Wortgrenzen- + Tie-Break-Fix im Keyword-Layer; `lru_cache`; Batch-Mapping; Threshold-Kalibrier-Harness |
| `chunking.py` | überarbeitet | Boilerplate-Filter (kuratierte Regexes + generischer Repeated-Line-Filter); `is_boilerplate`-Bugs gefixt und eingebunden |
| `chunk_tagging.py` | **neu** | Lexikalisches Tagging der Chunks mit Dimensionen/Traits |
| `ingest.py` | geändert | ruft `tag_chunk` auf, befüllt `dimensions`/`traits` |
| `dimension_queries.py` | **neu** | 3 Query-Strategien (Centroid / DE-Description / EN-Trait-Prosa), geschärfte Trait-Queries |
| `compare_query_strategies.py` | **neu** | Vergleichs-Experiment A/B/C/C+Filter über alle Dimensionen |
| `db/models.py` | geändert | `Chunks.dimensions`, `Chunks.traits` (ARRAY-Spalten) |
| `db/repository.py` | geändert | `search_similar_chunks`: Similarity-Score + optionale Dimension/Trait-Filter (produktiv nicht genutzt) |
| `migrations/versions/c2d4e6f80a1b_*.py` | **neu** | Migration für die zwei neuen Spalten |
| `documents/` | ergänzt | +2 Paper: Rentfrow/Goldberg/Levitin (2011), Anderson (2021) → 514 Chunks |
| `trait_queries.py` | **neu** | Eine Query pro Big-Five-Trait (`big_five_query`), gegen das Eval getunt |
| `eval_retrieval.py` | überarbeitet | Trait-gekeyedes any-of recall@k; Baseline recall@5 = 1.00 (ungefiltert) |
| `../services/retrieval_service.py` | geändert | Trait-orientiertes Grounding; Dimensions-Pfad entfernt (Kosten/Redundanz) |

---

## 7. Offene nächste Schritte

- [x] **RAG in den LLM-Prompt eingebunden** (`llm_personality_service.py`): Belegstellen als Kontext
  ins Big-Five-Scoring, inkl. der Kalibrierung (C/A/N near-zero → nahe 0.5, `confidence: low`).
  Zwei Modi (`science` / `lucas`) über austauschbare Prompt-Strategien. Das war der Mehrwert-Payoff.
- **Prompt-Caching des Groundings**: da der Trait-Pfad nutzer-unabhängig ist, lässt sich der
  Kontext einmal vorberechnen/cachen → Grounding pro Analyse ~gratis.
- **Feineres Chunking** der Zusammenfassung (eine Korrelation pro Chunk). Löst auch die Tagging-
  Lücke, wodurch der Trait-Filter wieder helfen könnte (aktuell aus).
- **Robusteres Sentence-Splitting** in `chunking.py` (Abkürzungen, Statistik-Notation).
- **Optionaler nutzer-spezifischer Retrieval-Pfad** (1–2 genre-spezifische Chunks), falls
  Science-Mode gezieltere Nudges bekommen soll. Das genre→MUSIC-Mapping (`genre_mapping.py`) eignet
  sich außerdem als **Frontend-Feature** („deine Musik-DNA in 5 Dimensionen").
