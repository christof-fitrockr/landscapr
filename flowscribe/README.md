# Flowscribe

Schlanker Prozess-Modeler im Browser. Prozesse werden als **AS-IS** und **TO-BE** modelliert – grafisch oder als Liste – und als
lesbare **YAML-Dateien** in einem lokalen Ordner gespeichert. Damit lassen sie sich mit Git versionieren und direkt von einer KI
auswerten.

## Starten

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Tests des Datenmodells
npm run build      # statische App in dist/ (braucht einen Webserver)
npm run build:single  # eine einzige HTML-Datei in dist-single/, per Doppelklick nutzbar
```

Die Datei aus `build:single` läuft ohne Installation und offline; einfach in Chrome oder Edge öffnen.

Ordner-Speicherung nutzt die File System Access API und funktioniert in **Chrome und Edge**. In anderen Browsern arbeitet die App
im Browser-Speicher; Dateien lassen sich dort herunterladen und importieren.

## Funktionen

- **Grafischer Editor**: Schritte per Leiste hinzufügen (mit Auswahl direkt danach eingefügt), verbinden durch Ziehen vom unteren
  Punkt, löschen mit Entf, Auto-Layout.
- **Formular und Liste**: Jeder Schritt im Tab „Schritt“, alle Schritte als Tabelle im Tab „Liste“ – synchron mit dem Diagramm.
- **AS-IS/TO-BE**: TO-BE startet als Kopie des AS-IS. Mit „Ersetzt AS-IS-Schritte“ (`replaces`) wird die Verbindung hergestellt.
  Der Tab „Vergleich“ zeigt Kennzahlen (Aufgaben, Zeit, manuelle Schritte, Übergaben), KPIs, Systemwechsel und jede Änderung.
- **Modellprüfung**: JSON-Schema beim Laden plus fachliche Prüfungen (unbekannte Verweise, Entscheidungen ohne Bedingung,
  unerreichbare Schritte …). Klick auf einen Hinweis springt zum Schritt.
- **KI-Export**: Erzeugt einen vollständigen Prompt (Aufgabe, Formatbeschreibung, Kennzahlen, Katalog, YAML). Eine TO-BE-Antwort
  der KI kann im Tab „YAML“ eingefügt und übernommen werden.
- **Katalog**: Rollen und Systeme stehen einmal in `catalog.yaml`, Prozesse verweisen per ID.
- Rückgängig/Wiederholen (Strg+Z / Strg+Umschalt+Z), Speichern (Strg+S).

## Dateiformat `flowscribe/v1`

Ein Ordner enthält `catalog.yaml` und je Prozess eine Datei `<id>.yaml`. Beispiel: [`examples/`](examples/), Schema:
[`examples/flowscribe.schema.json`](examples/flowscribe.schema.json).

```yaml
format: flowscribe/v1
id: rechnungsfreigabe
name: Rechnungsfreigabe
owner: Finance
variants:
  as_is:
    steps:
      - id: start
        type: start            # start | task | decision | parallel | join | subprocess | end
        name: Rechnung geht ein
        next:
          - s1                 # Nachfolger per ID
      - id: s1
        type: task
        name: Rechnung abtippen
        role: buchhaltung      # Verweis auf catalog.yaml
        system: erp
        duration_min: 10
        pain_points: [Manuelles Abtippen]
        next: [d1]
      - id: d1
        type: decision
        name: Betrag > 5.000 €?
        next:
          - { to: s4, when: ja }
          - { to: end, when: nein }
  to_be:
    steps:
      - id: t1
        type: task
        name: Rechnung automatisch erfassen
        system: ocr
        replaces: [s1]         # ersetzt AS-IS-Schritt s1
kpis:
  - { name: Durchlaufzeit, unit: Tage, as_is: 7, to_be: 2 }
layout:                         # nur Diagramm-Positionen, am Dateiende
  as_is:
    start: [92, 20]
```

Regeln für komplexe Prozesse: Schritte flach in einer Liste, Ablauf nur über `next`; Entscheidungen mit `when`, parallele Zweige
über `parallel` + `join`, Schleifen durch Rückverweis, große Teile als eigener Prozess über `subprocess`. Zusätzliche eigene Felder
an Schritten bleiben beim Speichern erhalten.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/model/` | Format, YAML lesen/schreiben, Prüfung, Vergleich, Layout, KI-Export (ohne UI, getestet) |
| `src/storage/` | Ordner- und Browser-Speicher |
| `src/store.ts` | Zustand mit Undo/Redo |
| `src/components/` | Oberfläche (React, React Flow) |
