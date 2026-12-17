# Aventurien · Handel und Wandel

## Ausprobieren

Öffne **Aventurien.html** im Browser. Die Einzeldatei enthält die Simulation, die Karte, die Schriften und Babylon.js. Beim Start sind sechs Handelstage vergangen. Mit **Start** läuft die Zeit, mit **+7 Tage** springst du eine Woche weiter. **Neustart** stellt denselben Ausgangszustand wieder her. Die Einzeldatei ist eine Testumgebung ohne Zugriff auf deinen Spielstand.

1. Wähle **Tannhag**. Im Reiter **Berufe** siehst du die 22 arbeitenden Erwachsenen und acht Kinder. Klappe einen Beruf für Schichtzeiten, Lohn, Einsatzstoffe und Ertrag auf.
2. Öffne unter **Ort** den **3D-Ortsplan**. Die Häuser stehen für Betten, die Spielfiguren für Einwohner und die türkisfarbenen Marken für ankommende Transporte. Tippe auf ein Objekt. Der Schalter im Ortsreiter wechselt zwischen Dorfkern und Parzellen. Ziehen dreht den Plan, das Mausrad oder zwei Finger ändern die Entfernung.
3. Suche **Ferdok** und filtere das Lager nach „Ferdoker“. Unter **Handel** stehen Lieferungen, Ankunftstage, Werte und erreichbare Nachbarorte.
4. Über **Ort** erreichst du das Umland der Städte. Große Städte werden zusammengefasst. Für Gehöfte, Weiler und Dörfer steht der Ortsplan zur Verfügung.

Im 3D-Hauptspiel findest du die Übersicht unter **Spielmenü → Aventurien · Handel & Wandel**. Dort bestimmt die Kampagnenuhr den Stand. Die Zeitsteuerung der Testumgebung ist gesperrt. Einkäufe unter „Reisebedarf & Verpflegung“ in Lowangen mindern den Warenbestand, erhöhen die Ortskasse und werden zusammen mit dem Helden gespeichert. Bei Alva in Tannhag zeigt ein Tipp auf die Uhr die aktuellen Vorräte, die Ortskasse und die erwarteten Lieferungen. Die sechs vorhandenen Betten des Viertels sind mit sechs der 30 Einwohner verknüpft.

## Quellcode

Die beiden folgenden Dateien genügen für die Simulation in einer TypeScript-Umgebung oder in Node.js ab 22.18 mit nativer TypeScript-Unterstützung.

- **AventuriaWorldData.ts** definiert 28 Regionen, 84 feste Orte, die Verkehrsachsen, die schematische Küste, 65 Berufsprofile und 79 Waren und Dienste.
- **AventuriaMacroSimulator.ts** erzeugt die Orte, Betriebe, Flächen und Handelsströme und liefert Ortszustände für die aktive Szene.

Im Projektordner lässt sich die Simulation so starten.

```js
import { AventuriaMacroSimulator } from './AventuriaMacroSimulator.ts'

const world = new AventuriaMacroSimulator({ seed: 1034 })
world.tick(7)
console.table(world.overview())
const tannhag = world.activate('tannhag', 12)
console.table(tannhag.residents.map(({ name, job, bedId, wallet }) => ({ name, job, bedId, wallet })))
console.table(tannhag.plots)
console.table(tannhag.shipments)
const journal = world.checkpoint()
const loaded = AventuriaMacroSimulator.restore(journal)
console.table(loaded.audit())
```

Speichere das Beispiel als `demo.mjs` und starte es mit `node demo.mjs`. Für die browserseitigen Module und Tests werden einmalig die in der Sperrdatei festgelegten Abhängigkeiten installiert.

```sh
npm ci
npm test
npm run year
npm run build
```

`npm run build` erzeugt die Einzeldatei. `MacroWorker.ts` führt die Tagesberechnung außerhalb des Renderthreads aus. `client.js` sendet Nachrichten mit einer laufenden Anfragekennung. `atlas.js`, `cartography.js` und `Atlas.html` bilden die Benutzeroberfläche. `AventuriaBabylon.ts` erzeugt das räumliche Planungsmodell. Die Kampagnenanbindung liegt im Hauptprojekt in `app.js` und `webergasse/scene.js`.

## Herkunft und Maßstab

Die Koordinaten und 82 Bevölkerungsangaben stammen aus dem bereitgestellten Aventurischen Atlas mit Stand 1034 BF. Die Koordinaten sind auf volle aventurische Meilen gerundet. Der Kartenursprung liegt im Nordwesten. X wächst nach Osten, Z nach Süden. Tannhag hat eine gesetzte Spielposition und 30 Einwohner. Für Lyrgach wurde die Position übernommen und die Bevölkerung mit 120 angesetzt. Dichten, Exportprofile, Erträge, Verbrauch, Verkehrsachsen und Entfernungszuschläge sind Modellannahmen. Die Karte ist eine schematische Darstellung, kein Navigationsatlas.

Mit Startwert 1034 entstehen 1.048 Dörfer, 712 Weiler und 614 Gehöfte zusätzlich zu den festen Orten. Die 956.028 Menschen sind die modellierte Bevölkerung der ausgewählten Knoten und Korridore. Die Simulation erhebt keinen Anspruch auf eine Vollerhebung aller aventurischen Siedlungen oder auf alle Spezialprofessionen aus Regelbänden.

## Rechenmodell

- **Besiedlung**. Die ländliche Dichte multipliziert mit der Stichprobenfläche um einen Ort oder entlang einer Straße ergibt das Einwohnerbudget. Der Generator prüft Küstenmaske, Mindestabstand und Eindeutigkeit. Gehöfte erhalten 4 bis 10, Weiler 11 bis 29 und neue Dörfer 30 bis 158 Personen. Die 2.517 Verbindungen umfassen auch die lokalen Zubringer. Straßen, Flüsse und Seewege unterstützen Verkehr in beide Richtungen.
- **Flächen**. Die Formel lautet `Einwohner × Jahresbedarf × (1 + Exportzuschlag) / regionaler Jahresertrag je ha`. In Garetien bekommen Weizen und Gerste 34 Prozent Zuschlag. Wo die Ergiebigkeit null ist, entsteht Importbedarf. Pro zwei Hektar Bergbaufläche wird ein Stollen angesetzt, Bruchteile werden aufgerundet. Die Flächen sind Produktionskapazitäten. Fehlende Arbeitskräfte oder Vorprodukte können den Ertrag verringern.
- **Terrain**. Jede Parzelle liefert Mittelpunkt, Breite, Tiefe, geschlossenen Zaunzug, Arbeitspunkt und gegebenenfalls Stolleneingänge. Alle lokalen Längen sind Meter, die Summe der Rechteckflächen entspricht den ausgewiesenen Hektar mal 10.000. Das vereinfachte Layout reserviert eine freie Ortsmitte. Der Ortsplan ist ein Datenmodell mit anklickbaren Markern. Die generierten Häuser haben noch keine begehbaren Innenräume.
- **Arbeit**. Das Modell reserviert Grundberufe und vergibt die übrigen Stellen proportional zu Betriebsgewichten, regionalen Gütern und Exporten. Kinder arbeiten nicht. Schichten über Mitternacht werden berücksichtigt. Die Produktion wird auf verfügbare Inputs und Ertragsgrenzen begrenzt. Dienstleistungskapazität wird höchstens bis zum nächsten Tagesbedarf vorgehalten. Der Tagesdurchschnitt ersetzt eine jahreszeitliche Erntesimulation.
- **Geld**. Eine Ortskasse zahlt produktive Schichten in ganzen Kreuzern aus. Haushalte erwerben zuerst Nahrung. Der Rest fließt in weitere Güter und Leistungen. Bei der Aktivierung werden gemeinsame Rücklagen nach Verdienstgewicht auf die Bewohner verteilt. Das ist eine Zuweisung aus dem Ortspool, kein historisches Einzelkonto mit eigenen Sparentscheidungen. Ein Silbertaler entspricht 100 Kreuzern.
- **Fernhandel**. Preisgefälle, Bedarf, Vorrat und georderte Mengen bestimmen den Transport. Die Ware verlässt das Lager einmal. Bis zur Lieferung ist der Kaufpreis gebunden. Bei einem Überfall wird der verlorene Teil ausgebucht und sein Preis zurückerstattet. Am Ziel werden Restlieferung und Auszahlung gemeinsam verbucht. Straßenwachen, Söldner und Schattenwirtschaft beeinflussen das Risiko.
- **Spielstand**. `activate` liefert eine vom Kern getrennte Projektion. Änderungen erfolgen über den Kern, etwa mit `buy`. Die Wiederherstellung spielt bei gleicher Modellversion Startwert, Tage und Buchungsjournal nach. Der Worker bleibt während des Szenenwechsels die einzige buchende Instanz.

## Prüfung und Lizenzen

`check.mjs` prüft Netzwerkkonnektivität, Küsten, Flächen, Produktionsketten, Arbeitszeiten, Betten, alle Berufs- und Warenmengen beim Wechsel in die lokale Ansicht, Zahlung und Wiederherstellung. Der Jahrestest erfasst Fehlbestände, negative Lager, offene Bestellungen und Geld einschließlich gebundener Kaufpreise. Versorgungsengpässe sind möglich.

Inoffizielles, nicht kommerzielles Fanprojekt. Das Schwarze Auge und Aventurien sind Marken ihrer jeweiligen Rechteinhaber. Babylon.js, Cinzel, Alegreya und Alegreya Sans werden mit den Lizenztexten im HTML-Quelltext ausgeliefert. Rohdaten, Kartengrafiken und Regelwerkstexte des privaten Nachschlagewerks sind nicht Bestandteil dieses Pakets.
