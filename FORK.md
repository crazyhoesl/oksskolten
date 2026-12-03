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

**Regel:** keine Änderungen am Datenbankschema im Fork. Upstream-Migrationen
sind durchnummeriert; eigene würden beim nächsten Abgleich kollidieren.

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
