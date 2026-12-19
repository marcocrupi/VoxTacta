<img align="right" src="docs/images/voxtacta.png" width="88" height="88" alt="">

# VoxTacta

<p>
  <a href="README.it.md" title="Italiano" aria-label="Italiano">🇮🇹</a> &nbsp;
  <a href="README.md" title="English" aria-label="English">🇺🇸</a> &nbsp;
  <a href="README.es.md" title="Español" aria-label="Español">🇪🇸</a> &nbsp;
  <a href="README.fr.md" title="Français" aria-label="Français">🇫🇷</a> &nbsp;
  <a href="README.de.md" title="Deutsch" aria-label="Deutsch">🇩🇪</a>
</p>

Wenn dir das Sprechen schwerfällt, kannst du die Stimme deines Tablets
nutzen. Tippe auf eine Karte, um „Ich habe Durst“ zu sagen, oder schreibe
eine Nachricht und lass sie vom Tablet vorlesen.

VoxTacta ist eine kostenlose Open-Source-App für Unterstützte Kommunikation
(UK). Sie funktioniert offline, ohne Konto, Werbung oder kostenpflichtige
Funktionen.

<p>
  <img src="docs/images/de-grid.png" width="49%" alt="Die sechs Karten der ersten Tafel, darunter Ja, Nein und Ich habe Durst">
  <img src="docs/images/de-keyboard.png" width="49%" alt="Alphabetische Tastatur mit der Nachricht HALLO zum Vorlesen. Das Vorlesen einzelner Buchstaben ist ausgeschaltet.">
</p>

## Was du mit VoxTacta machen kannst

- **Erstelle eigene Karten.** Speichere Buchstaben, Wörter oder Sätze, die
  du oft verwendest. Du kannst ein Foto hinzufügen, um die Karte leichter zu erkennen.
- **Gestalte deine Tafeln.** Wähle weniger Zeilen und Spalten für größere
  Karten. Wenn du das Tablet drehst, bleiben die Karten an ihrem Platz.
- **Schreibe mit großen Tasten.** Wähle die alphabetische Tastatur oder QWERTY.
  Du kannst dir beim Tippen jeden Buchstaben vorlesen lassen oder erst am
  Ende die ganze Nachricht.
- **Wähle Sprache und Stimme.** Du kannst zwischen Deutsch, Italienisch,
  Englisch, Spanisch und Französisch wechseln und die verfügbaren Stimmen
  auf deinem Tablet ausprobieren.

## So kannst du VoxTacta ausprobieren

**iPadOS ab 15.1 · Tablets mit Android ab 7.0**

VoxTacta ist in Entwicklung. Es gibt noch keine öffentliche Version. Für
die Offline-Sprachausgabe brauchst du eine installierte Stimme für die
gewählte Sprache und Region.

Die englische Anleitung zeigt dir, wie du VoxTacta aus dem Quellcode auf
einem [Android-Tablet](docs/DEVELOPMENT.md#android-tablet) oder im
[iPad-Simulator auf einem Mac](docs/DEVELOPMENT.md) ausprobierst.

## Deine erste Nachricht

Öffne **Meine Tafeln** und wähle die erste Tafel aus. Auf Deutsch heißt
sie **Alltagskommunikation**. Tippe auf **Ich habe Durst**. Dein Tablet
spricht den Satz aus.

## Datenschutz und Speicherung

VoxTacta speichert deine Tafeln, Einstellungen und eine Kopie der ausgewählten
Fotos auf deinem Tablet. Die App sendet keine Nutzungsstatistiken und
synchronisiert keine Daten mit der Cloud. Das iPad-Backup kann diese Daten
enthalten. Auf Android können bei der Deinstallation deine Tafeln und
ihre lokale Sicherung verloren gehen.

**Persönliche Vorschläge** sind anfangs eingeschaltet. Solange sie
eingeschaltet sind, lernt die Tastatur ausschließlich, wenn du auf
**Vorlesen** tippst. Dann zählt sie Wörter, Wortpaare und Folgen aus drei
Wörtern nur auf diesem Tablet. Die Zählerstände und diese Einstellung sind
von der Sicherung ausgeschlossen. Die Zählerstände sind keine Liste deiner
Nachrichten, könnten aber ausreichen, um auch längere Nachrichten oder
Teile davon Wort für Wort zu rekonstruieren. Wenn du die Funktion in den
Einstellungen ausschaltest, endet das Lernen und die Zählerstände bleiben
erhalten. **Gelernte Wörter löschen** entfernt sie in allen Sprachen.

Unter **Einstellungen → Sichern und wiederherstellen** kannst du mit
**Sicherung erstellen** eine `.voxtacta`-Datei auf dem Tablet, einem externen
Laufwerk oder bei einem angezeigten Dienst speichern. **Die Datei ist
unverschlüsselt und kann private Texte und Fotos enthalten.** Bewahre sie
sicher auf. Mit **Sicherung wiederherstellen** kannst du die Inhalte
vergleichen, bevor du alle Tafeln, Karten, Bilder und Einstellungen auf
einem iPad oder Android-Tablet ersetzt.

## Anleitung

Die [englische Anleitung für VoxTacta](docs/USER_GUIDE.md) zeigt dir, wie du
[eine Nachricht schreibst](docs/USER_GUIDE.md#type-a-message),
[eine Tafel erstellst](docs/USER_GUIDE.md#create-a-grid) und
[eine Stimme auswählst](docs/USER_GUIDE.md#choose-a-language-and-voice).

## Hilfe und Mitarbeit

Auf GitHub kannst du [ein Problem melden oder eine Verbesserung vorschlagen](https://github.com/marcocrupi/VoxTacta/issues).
Wenn etwas nicht funktioniert, gib das Tablet-Modell und die Version des Betriebssystems
an und beschreibe, was passiert ist. Verwende erfundene Beispiele und
teile keine persönlichen Nachrichten oder Fotos.

Wenn du am Code mitarbeiten möchtest, lies die [englische Entwicklungsanleitung](docs/DEVELOPMENT.md).

## Autor und Lizenz

[@marcocrupi](https://github.com/marcocrupi) hat VoxTacta entwickelt und betreut das Projekt.

[Apache-Lizenz 2.0](LICENSE) · [Hinweise zu Software von Drittanbietern](NOTICE)
