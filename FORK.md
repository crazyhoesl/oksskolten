# Patricks Oksskolten-Fork

Fork von [babarot/oksskolten](https://github.com/babarot/oksskolten) mit ein
paar eigenen Usability-Änderungen. Läuft auf dockeee
(`/opt/stacks/oksskolten`, https://oksskolten.ide-duck.ts.net).

## Branches

| Branch | Inhalt |
|---|---|
| `main` | unveränderter Spiegel von upstream `main`, nie direkt ändern |
| `patrick` | `main` + eigene Änderungen, **Default-Branch**, daraus wird das Image gebaut |
| `feat/*`, `fix/*` | einzelne Änderungen, je ein Pull Request nach `patrick` |

Jede Änderung bleibt ein eigener, kleiner Commit bzw. PR. Das hält den
Abgleich mit upstream einfach und lässt sich einzeln upstream anbieten.

## Eigene Änderungen

| Änderung | PR | upstream angeboten |
|---|---|---|
| Card-Ansicht: Spaltenzahl 2/3/4 einstellbar, Kacheln wachsen mit dem Fenster | `feat/card-columns` | – |
| Cmd/Ctrl/Mittelklick auf einen Artikel öffnet die Quellseite im neuen Tab (und markiert ihn gelesen) | `feat/cmd-click-source` | – |
| Seitenleiste „Mark as read…": ungelesene Artikel älter als 1 / 5 Tage als gelesen markieren (offener Feed, offene Kategorie oder alle) | `feat/mark-read-older` | – |
| Fix: Endlos-Scrollen übersprang ungelesene Artikel, wenn sie beim Scrollen als gelesen markiert wurden (Seiten jetzt gegen den Stand beim Öffnen, `as_of`) | `fix/unread-pagination` (#4) | geplant, Fehler steckt auch upstream |
| Cmd-Klick auf die Quellseite zählt als „gelesen“ (`read_at`), wichtigstes Signal für „Für dich“ | #5 | – |
| **„Für dich“-Sortierung als Standard** (Inbox, Feeds, Kategorien) mit Umschalter „For you / Newest“ und Begründung auf der Kachel | #6 | – |
| **KI-Bewertung** neuer Artikel (0–10) gegen ein Interessenprofil, Settings → AI → „For you ranking“ | #7 | – |
| Handy: Artikel per Wisch nach rechts schließen (folgt dem Finger), X unter der Statusleiste und 44 px groß, Zurück-Geste schließt nur den Artikel | #8 | – |
| „You're all caught up“ antippen: Maskottchen-Sprung mit Funken, dann frische Liste von oben | #9 | – |
| Inbox: Zahl der ungelesenen Artikel oben im Header, gleiche Zahl wie in der Seitenleiste (fürs Handy) | #10 | – |
| Artikel-Link zeigt auf die Quellseite: Rechtsklick → „In neuem Tab öffnen“, „Link kopieren“ und iOS-Vorschau führen zur Quelle, normaler Klick bleibt in der App (Kontextmenü markiert nicht gelesen) | #11 | – |
| App-Icon-Badge der installierten Web-App = Inbox-Ungelesen-Zahl; aktualisiert, solange die App offen ist (kein Push). Einschalten: Settings → General → „App icon badge“ (iOS fragt Mitteilungs-Erlaubnis ab) | #12 | – |
| Listenende: „You're all caught up“ direkt nach dem letzten Artikel statt eine Bildschirmhöhe tiefer; bis dorthin scrollen oder antippen markiert die restlichen Artikel als gelesen (bei ausgeschaltetem Maskottchen bleibt der alte Abstand) | #13 | – |

**Regel fürs Schema:** keine Änderungen an Tabellen des Originals. Eigene
Tabellen nur in Migrationen mit Präfix `9xxx` (z. B.
`migrations/9001_fork_article_relevance.sql`): Der Runner merkt sich jede
Datei beim Namen, upstream nummeriert `0001…`, das kollidiert nie.

## „Für dich“ – wie die Sortierung funktioniert

Code: `server/relevance/` (`model.ts`, `rank.ts`, `ai.ts`, `cache.ts`).

Punktzahl je Artikel (Gewichte oben in `rank.ts`):

| Baustein | Gewicht | Quelle |
|---|---|---|
| Quelle | 0,7 × Feed-Gewicht | öffnet Patrick diesen Feed öfter als im Schnitt? (90 Tage, geglättet) |
| Themen | 0,7 × Wort-Gewicht | Titelwörter, die öfter geöffnet werden, **als die Quelle allein erwarten lässt** |
| Mehrfach-Quellen | 0,5 × ln(1 + andere Feeds mit derselben Story) | `article_similarities`, gedeckelt bei 4 |
| KI | 1,0 × (Note − 5) / 2,5 | `article_relevance.ai_score` |
| Alter | −0,3 pro Tag | |

- Als „geöffnet“ zählen `read_at` (App oder Cmd-Klick), Like, Lesezeichen;
  als „gesehen“ zählt `seen_at`.
- Die Reihenfolge wird pro Liste einmal berechnet und am `as_of`-Stempel
  zwischengespeichert, damit Seite 2 ff. nicht springen.
- **KI-Job** alle 10 min (`RELEVANCE_SCHEDULE`): bis 60 neue ungelesene Artikel
  der letzten 3 Tage, Pakete zu 20, günstigstes Modell des
  Zusammenfassungs-Anbieters (Anthropic: Haiku 4.5; Override
  `relevance.model`). Profil aus den letzten 150 geöffneten Überschriften,
  wöchentlich neu, außer Patrick hat es bearbeitet. Sprache `relevance.language`
  (Vorgabe `de`).
- Kosten: erster Lauf am 03.12.2026 $0,022 für 67 Artikel inkl. Profil,
  erwartet um $1–2 im Monat. Stand in Settings → AI.
- Abschalten: Settings → AI → For you ranking → OFF (die lokalen Bausteine
  sortieren weiter), oder oben in der Liste „Newest“.

## Image und Deploy

- `.github/workflows/fork-image.yaml`: Bei jedem Push auf `patrick` laufen
  Typecheck, Lint und Tests, danach wird `ghcr.io/crazyhoesl/oksskolten:patrick`
  (und `:patrick-<sha>`) gebaut, nur amd64. PRs nach `patrick` bekommen nur die
  Prüfungen.
- Die upstream-Workflows (Release, Publish, Labels, Coverage …) sind im Fork
  deaktiviert (`gh workflow disable`), damit sie hier nichts anstoßen.
- dockeee zieht `:patrick`. Watchtower ist für die App aus
  (`com.centurylinklabs.watchtower.enable=false`), aktualisiert wird bewusst:

  ```sh
  cd /opt/stacks/oksskolten
  docker compose pull oksskolten fetch-nudge
  docker compose up -d --no-deps oksskolten fetch-nudge
  ```

  Vorher die Datenbank sichern, wenn upstream neue Migrationen mitbringt
  (`ls migrations/`).

## Mit upstream abgleichen

```sh
git fetch upstream
git switch main && git merge --ff-only upstream/main && git push origin main
git switch patrick && git merge main      # Konflikte lösen, Tests laufen lassen
git push origin patrick                   # baut das neue Image
```

Bewusst `merge` statt `rebase`: `patrick` ist veröffentlicht, die Historie
bleibt nachvollziehbar.

## Lokal ausprobieren

```sh
npm ci
npm run dev:demo      # Frontend mit Demodaten, ohne Server und ohne echte Daten
npx vitest run        # alle Tests
```
