# Fragebogen

Der Big-Five-Test der App ist die deutsche Kurzform des Big Five Inventory 2 (BFI-2-S, 30 Fragen).
Die Fragen gehören Oliver P. John und Christopher J. Soto und sind für nichtkommerzielle
Forschung frei nutzbar, aber nicht gemeinfrei. Deshalb liegen sie nicht in diesem Repo.

Die App erwartet sie in `backend/questionnaire/bfi2s.json`. Fehlt die Datei, läuft alles wie
gewohnt, nur der Test wird nicht angeboten.

```json
{
  "name": "Name und Sprache des Tests",
  "intro": "Anleitung über den Fragen",
  "scale": ["fünf", "Antworten", "von", "Ablehnung bis", "Zustimmung"],
  "source": "Quellenangabe unter dem Test",
  "items": [{ "text": "Frage", "trait": "openness", "reversed": false }]
}
```

Formulare und Auswertungsschlüssel gibt es beim
[Berkeley Personality Lab](https://www.ocf.berkeley.edu/~johnlab/measures.html).

- Soto, C. J., & John, O. P. (2017). *Short and extra-short forms of the Big Five Inventory-2: The BFI-2-S and BFI-2-XS.* Journal of Research in Personality, 68, 69-81.
- Rammstedt, B., Danner, D., Soto, C. J., & John, O. P. (2020). *Validation of the short and extra-short forms of the Big Five Inventory-2 (BFI-2) and their German adaptations.* European Journal of Psychological Assessment, 36(1), 149-161. [doi.org/10.1027/1015-5759/a000481](https://doi.org/10.1027/1015-5759/a000481)
