<picture>
  <source media="(prefers-color-scheme: dark)" srcset="scripts/og/banner-dark.png">
  <img src="scripts/og/banner-light.png" alt="Zeiteisen: Gruppen kombinieren, Stundenplan ausprobieren">
</picture>

English version: [README.en.md](README.en.md)

# Zeiteisen

> **Hinweis:** Dieses Projekt wurde größtenteils mit KI generiert: Code,
> Konfiguration und Dokumentation sind mit
> [Claude Code](https://claude.com/claude-code) entstanden.

PWA, mit der man Gruppenkombinationen für den eigenen Stundenplan im Studium
ausprobiert. Läuft komplett im Browser: kein Backend, nichts wird je gesendet.
Die Daten liegen im lokalen Speicher des Browsers; Sicherungen speichert und
lädt man in den Einstellungen. Auf iPhone und iPad die App zum Home-Bildschirm
hinzufügen: Safari löscht Websitedaten, die 7 Tage lang nicht benutzt wurden.
Dort beginnt sie leer, die Daten bringt eine Sicherung mit.

Im Text der Notizen öffnet Strg+Eingabe (am Mac ⌘+Eingabe) den Link, in dem der
Cursor steht.

Vite, Solid 2, TypeScript, Tailwind 4 und Valibot. Aussehen und Bausteine kommen
aus [ohmtools/design](https://github.com/ohmtools/design).

## Entwicklung

Gebraucht wird [Bun](https://bun.sh), für die Tests außerdem Git, Bash,
Python 3, jq und unzip.

```sh
bun install
bun run dev              # Entwicklungsserver, liefert srv/catalog/ unter /catalog/ aus
bun run build            # Typprüfung, Build nach dist/client/ samt ZIP des KI-Skills
bun run serve            # zeigt den Stand in dist/client/
bun run test --run       # Vitest, teils im Browser
bun run test:e2e         # baut eine Entwicklungsversion nach dist/ und prüft sie mit Playwright
bun check && bun lint && bun fmt  # Typen, Linter, Formatierung
bun run icons            # nach Änderungen am Logo
bun run catalog <dir>    # schreibt <dir>/index.json (neu)
bun run catalog-remote   # indiziert ./catalog und kopiert ihn auf den Server
```

Die Browser für die Tests holt
`bunx playwright install --only-shell chromium webkit firefox`. Aufbau des Codes
und die Gründe dahinter: `src/NOTES.md`.

## Katalog (optional)

Statische JSON-Dateien neben der App, damit man Standorte, Fachnamen,
Semestertermine und fertige Stundenpläne nicht von Hand zusammentragen muss.
Fehlt der Katalog, ist er fehlerhaft oder das Gerät offline, funktioniert die
App trotzdem.

```text
catalog/
  index.json                       # generiert: bun run catalog <dir>
  locations.json                   # Gebäude -> Name, Link zur Karte, Link zum Standort
  degrees/*.degree                 # Fächer eines Studiengangs (ohne Unterordner, z. B. B-EI.degree)
  dates.json                       # Semestertermine
  timetables/**/*.{json,timetable} # Stundenpläne, die in der Auswahl angeboten werden
```

Nach jeder Änderung `bun run catalog` neu ausführen. Ein anderer Origin geht
auch (`VITE_CATALOG_URL=https://…/catalog/ bun run build`, braucht CORS).

## Deployment

Ein Release startet man auf GitHub: Actions → Release → „Run workflow“.
`current` veröffentlicht die Version aus `package.json` oder, wenn es sie schon
als Release gibt, die nächste Patch-Version (nach einer Vorabversion die nächste
Vorabversion: auf `1.3.0-rc.1` folgt `1.3.0-rc.2`, weiter ohne `latest`-Image;
die fertige `1.3.0` macht `patch`); `patch`, `minor` und `major` erhöhen sie
vorher, der Workflow committet die neue Version auf `main`. Er testet, setzt den
Tag `v<version>`, baut `zeiteisen-<tag>.zip` und das Image
`ghcr.io/ohmtools/zeiteisen` (`<tag>`, `1.2`, `latest`) und verlinkt dann in der
Zusammenfassung des Laufs einen Release-Entwurf: dort die Beschreibung schreiben
und „Publish release“ drücken. Das Feld `notes` bleibt dort leer: es verschluckt
Zeilenumbrüche, und mit nur einer Zeile bleibt es immer beim Entwurf.
Mehrzeiliges Markdown aus einer Datei veröffentlicht der Workflow selbst als
Beschreibung: `gh workflow run release.yml -f version=minor -F notes=@notes.md`
(im Absatz keine Zeilenumbrüche, GitHub zeigt sie an). Nie mit „Draft a new
release“ auf der Releases-Seite anfangen: Releases sind unveränderlich, das ZIP
ließe sich nicht mehr anhängen. Das Image ist schon vor dem Veröffentlichen da.
Den Origin für die Bilder der Linkvorschau nimmt das ZIP aus der
Repository-Variable `VITE_SITE_URL` (z. B. `https://zeiteisen.example.org`).

Das Image enthält nur `dist/client/` und
[static-web-server](https://static-web-server.net) (Alpine) auf Port 8080 und
läuft als `nobody`. Es sendet alle Header selbst (CSP, CORP, Permissions-Policy,
Caching; siehe `static-web-server.toml`), der Proxy ergänzt TLS, HSTS und
Komprimierung. Die einzige Einstellung ist `SITE_URL`, der Origin für die Bilder
der Linkvorschau; sie wird bei jedem Start angewendet (`container-start.sh`),
leer = Vorschau ohne Bild. Dasselbe Image funktioniert unter jeder Domain.

Rootless-Quadlet in `~/.config/containers/systemd/`, `zeiteisen.network`:

```ini
[Network]
```

`zeiteisen.container`:

```ini
[Container]
Image=ghcr.io/ohmtools/zeiteisen:latest
AutoUpdate=registry
PublishPort=[::1]:8081:8080
# Eigenes Netz; sonst wird die Gastadresse von pasta verwendet, was verwirren kann
Network=zeiteisen.network
Volume=%h/.local/share/zeiteisen/catalog:/public/catalog:ro
Environment=SITE_URL=https://zeiteisen.example.org

ReadOnly=true
NoNewPrivileges=true
DropCapability=ALL
User=65534
Group=65534

[Service]
Restart=always
# Podmans Hilfsprozesse zählen mit; ist es zu wenig, startet der Dienst neu
MemoryMax=256M
OOMPolicy=stop
CPUQuota=10%
TasksMax=32

[Install]
WantedBy=default.target
```

```sh
mkdir -p ~/.local/share/zeiteisen/catalog               # nötig, darf leer bleiben
systemctl --user daemon-reload && systemctl --user start zeiteisen
systemctl --user enable --now podman-auto-update.timer  # tägliche Updates
loginctl enable-linger zeiteisen                        # als root
```

Caddy:

```caddyfile
zeiteisen.example.org {
	encode zstd gzip
	header ?Strict-Transport-Security "max-age=63072000; includeSubDomains"
	reverse_proxy [::1]:8081
}
```

Den Port auf `[::1]` lassen, der Proxy ist der einzige Zugang. Der Katalog muss
für alle lesbar sein (der Server läuft als `nobody`). Rollback: festen Tag
eintragen (`zeiteisen:1.2.9`). Bei einem privaten Image:
`podman login ghcr.io --authfile ~/.config/containers/auth.json` mit einem Token
mit `read:packages`.

`bun run catalog-remote` lädt `./catalog` per ssh hoch (überschreibt, löscht
nie). Die Angaben zum Server kommen aus `.env.local`:

```sh
ZEITEISEN_SSH=ssh://root@example.org:2222
ZEITEISEN_CATALOG_DIR=.local/share/zeiteisen/catalog  # im Home-Verzeichnis des Besitzers
ZEITEISEN_CATALOG_USER=zeiteisen
```

## Lizenz

BSD-3-Clause, siehe [LICENSE](LICENSE). Sie und die Lizenzen der enthaltenen
Bibliotheken und Schriften (`licenses.md`) liegen im ZIP und im Image neben der
App.
