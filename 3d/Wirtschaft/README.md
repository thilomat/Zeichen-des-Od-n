# Aventurien · Ortsbesuch und Handel

## Einstieg

**Im 3D-Hauptspiel** öffnest du das Spielmenü und wählst **Aventurien · Handel & Wandel → Ort → Ort betreten**. Der Besuch beginnt am Marktplatz. Über **← Karte** kehrst du zur Karte und von dort ins Hauptspiel zurück. Dabei bleiben Standort und Questfortschritt deiner Figur erhalten. Beim Ortsbesuch vergehen Kampagnenminuten. Geld, Handelswaren, geleerte Truhen und die Uhr werden im Spielstand gespeichert. Die Reise zwischen Städten erfolgt über die Karte und kostet bisher keine Reisezeit.

**Zum Ausprobieren** öffnest du [Tannhag](https://thilomat.github.io/Zeichen-des-Od-n/3d/Aventurien.html?ort=tannhag) oder [Lowangen](https://thilomat.github.io/Zeichen-des-Od-n/3d/Aventurien.html?ort=lowangen). Die separate Karte startet mit 2.800 Kreuzern an Tag 7. Sie verwendet eine eigene Sitzung. Beim Neuladen oder bei **Neustart** beginnt sie von vorn.

| Eingabe | Aktion |
|---|---|
| WASD oder Pfeiltasten | Gehen |
| Umschalt | Schneller laufen |
| Klick ins Bild und Mausbewegung | Blick drehen |
| Esc | Maus freigeben oder Menü öffnen und schließen |
| E | Tür, Truhe, Münzbeutel, Gespräch, Marktstand oder Frachtbrief |
| I oder Tasche | Geld, Waren, Ortsbuch, Schrittgeräusche und Grafikstufe |
| T oder Uhr | Warten oder Zeitfluss ändern |
| Touchscreen | Links steuern, rechts wischen und E oder den eingeblendeten Hinweis antippen |

### Rundgang durch Tannhag

1. Am gestreiften Stand steht Egil. Schau ihn an, gehe auf weniger als drei Meter heran und drücke E. Kaufe Brot und verkaufe es zurück. Der Händler zahlt einen niedrigeren Ankaufspreis. Gegenüber steht Ada Birk am Webstuhl. Sie handelt mit Tuch, Wolle und Seilen.
2. Rechts vom Stand öffnet sich die Haustür. Auf dem Arbeitstisch liegt eine Truhe. Die Treppe an der rechten Wand führt bis auf 3,20 Meter Höhe. Im Schlafzimmer findest du die zugeordneten Betten.
3. Der erste Frachtkarren eines Liefertags erreicht die Kreuzung um 09:35 Uhr. Wähle auf der Uhr **Markt** für den Beginn der Einfahrt. Am siebten Tag bringt er Weizen. Die Menge kommt aus der letzten Tagesabrechnung.
4. Über **Abendessen** gelangst du zur Tischrunde. Um 21:44 Uhr kannst du die Familie auf dem Weg nach oben begleiten. Ab 22 Uhr schlafen die Bewohner. Bei einem Sprung zu einer früheren Uhrzeit wird bis zum nächsten Tag gewartet.
5. Die Felder liegen östlich und westlich des Orts. Folge der Marktstraße bis zum Weidezaun und biege nach Süden ab. Das Ortsbuch zeigt den Kassenstand und die Zahl der Lieferungen.

## Unwetter und Zerstörung

**M** öffnet die Ortslage. Auf dem Touchscreen hat die Schaltfläche links oben denselben Zweck. Sie zeigt je nach Lage „Wetter“, „Regen“, „Gewitter“, „Frost“ oder „Hochwasser“. Ein ausgewähltes Wetter gilt für diesen Ort, bis du wieder **Kalender** wählst. Die Szenarien wirken sich auf den Spielstand aus. Schalte im Winter auf Tauwetter, um den Pegel ansteigen zu sehen.

| Eingabe | Aktion |
|---|---|
| Linksklick nach Mausklick ins Bild | Axtschlag auf anvisierte Bauteile in bis zu 3 m Entfernung. Im Duell hat der Gegner Vorrang. |
| X | Gezielt die Axt benutzen |
| B | Brennbares Ziel in bis zu 4,6 m Entfernung anzünden |
| N | Am Brunnen links vom Markt einen Eimer füllen, im Umkreis eines Feuers löschen. Bei zerstörtem Brunnen hilft der Bach westlich des Marktes. |
| M | Wetter, Brände, Schäden, Vorräte und Bußgeld anzeigen. Die drei Aktionen sind hier auch antippbar. |

**Proberunde in Tannhag.** Mit X den Webstuhl zweimal treffen. Die Weberin setzt aus. Die Wache verfolgt den Spieler und zieht für den ersten Treffer 12 und für die Zerstörung weitere 52 Kreuzer ein. Jorun läuft zum Webstuhl. Nach fünf Sekunden Arbeit erhält die Schreinerei 18 Kreuzer aus der Ortskasse und verbraucht 1,5 Einheiten Holz. Reicht der Vorrat nicht, wird der Auftrag erneut versucht. Für Stein wird zuerst ein Maurer gesucht. Ohne Spezialisten helfen Holzfäller, Schmiede oder Tagelöhner.

**Simulation.** Der Wirtschaftskern folgt dem Kalender mit zwölf Monaten und den fünf Namenlosen Tagen. Die Travia-Ernte füllt den Getreidevorrat. Im Winter ruhen die Pflanzenberufe und knappe Lebensmittel verteuern sich. Hochwasser kostet pro Flut bis zu drei Tagesrationen oder 22 Prozent der Weizen-, Gersten- und Heuvorräte. Neue Straßenlieferungen erhalten zwei Tage Umweg. Die sichtbaren Karren und Schlitten zeigen bereits gebuchte Lieferungen. Eine zerstörte Fuhre storniert diese Buchung nicht.

**Reichweite.** Die begehbaren Orte der Kampagne und des eigenständigen Atlas teilen dieselben Module. Die Kampagne schreibt Ereignisse ins Wirtschaftsbuch. Im eigenständigen Atlas gilt die laufende Sitzung. Im Ortsbesuch bewegen sich Helfer und Trümmer in Echtzeit. Entfernte Brände ruhen beim Entladen der zugehörigen Objekte. Lokale Wege der Einsatzkräfte sind vereinfacht, bei Hochwasser folgen die Bewohner der Treppe oder suchen die erhöhte Schlafplattform der Kate auf. Die Flut verwendet einen Wasserstand mit Geländeverschnitt. Die Statik ordnet Lasten einzelnen Wandfeldern zu, beim Ausfall zweier tragender Felder bricht das Obergeschoss ein. Terrain, Figuren, Fernkulissen und reine Ziervegetation bleiben intakt.

**Physik und Export.** [Fraktur.py](Fraktur.py) schneidet die Geometrie in Blender vor dem Export. Jedes der 74 zerstörbaren Module enthält sechs oder acht verborgene Bruchstücke mit eigenen Ankern, Schnittflächen und Kanten. Die neuen Module liegen bei den übrigen GLBs in `assets/modules`. Babylon erzeugt höchstens 48 gleichzeitige Havok-Körper mit vereinfachten Kollisionsboxen. Geländedreiecke und nahe Hindernisse bilden die Kontaktflächen. Nach 3,4 bis 4,4 Sekunden werden die Körper freigegeben. Die W20 verwenden ein separates Havok-Spielfeld mit konvexen Hüllen. Der Build bettet die gemeinsame WebAssembly-Laufzeit in Siedlung.html ein.

| Quelltext | Aufgabe |
|---|---|
| [Hazards.ts](Hazards.ts), [AventuriaMacroSimulator.ts](AventuriaMacroSimulator.ts), [MacroWorker.ts](MacroWorker.ts) | Materialwerte, Prognose, Arbeitsausfälle, Reparaturen und gespeicherte Buchungen |
| [DestructionEngine.js](ego/DestructionEngine.js), [structure.js](ego/structure.js) | Treffer, Havok-Impulse, tragende Wände und Kollisionslücken |
| [ClimateAndHazardEngine.js](ego/ClimateAndHazardEngine.js), [HazardEffects.js](ego/HazardEffects.js) | Pegel, Eis, Brände, Niederschlag, Blitze, Partikel und Donner |
| [VillageResponse.js](ego/VillageResponse.js) | Wache, Wiederaufbau, Winterkleidung, Flucht und Löschwasser |
| [hazard-check.mjs](hazard-check.mjs), [browser-check.py](browser-check.py) | GLB-Prüfung, Bilanz, Wiederherstellung und Spielabläufe |

## Helden, Würfel und Begegnungen

Wähle beim Ortsbeginn oben rechts DSA 4.1 oder DSA 5. Der erste Besuch beginnt mit 4.1. Später öffnet **Esc** oder **Menü** die Regelwahl. Bei aktiver Mausbindung gibt der Browser mit dem ersten Esc eventuell nur den Mauszeiger frei. **C** oder ein Klick auf die Vitalwerte öffnet den Heldenbogen. Dort lassen sich Rüstung, AT/PA-Verteilung, Manöver, Ansage und Zauber wählen.

| Eingabe | Aktion |
|---|---|
| V | Zwischen Ego- und Verfolgerkamera wechseln |
| Strg halten, P | Schleichen, bei einem Erwachsenen in Reichweite einen Taschendiebstahl versuchen |
| J, Leertaste | Springen, am Boden ausweichen oder im Sattel springen |
| K | Direkt vor einer Außenwand zur Dachkante klettern |
| Linksklick, Umschalt + Linksklick | Nach dem Binden der Maus angreifen oder das gewählte Manöver ausführen |
| Rechtsklick, H, G | Parieren, zwischen Schwert und Fäusten wechseln, in Griffweite ringen |
| F | Den im Bogen gewählten Zauber wirken |
| E am Pferd, I im Sattel | Aufsteigen oder absteigen, Satteltaschen im Gepäck öffnen |

**Erster Rundgang.** Am Stand vor dir kannst du um den Preis feilschen oder Unterricht kaufen. Stelle dich westlich des Marktplatzes vor den Waffenmeister. Wähle H und nähere dich auf etwa einen Meter für ein Handgemenge. Nordwestlich steht das Pferd Falk. Reite die Nordstraße entlang. Nach rund 36 Metern stellt sich ein Wegelagerer in den Weg. Steige ab, sprich ihn mit E an oder kämpfe. Ein Erfolg bringt pro Ort und Spieltag einmal 8 AP.

**Proben.** Bei der 4.1-Probe verändert die Erschwernis den Punktevorrat. Ein negativer Rest senkt alle drei Zielwerte. In der 5er-Probe sinkt jeder Zielwert um die Erschwernis. Übrige Punkte ergeben QS 1 bis 6. Die drei Körper der W20-Szene haben je zwölf Ecken und zwanzig Dreiecke. Havok bewegt sie in getrennten Bahnen. Die oberste Flächennormale bestimmt die Zahl. Die Beschriftung und die Probe benutzen dieselbe Zuordnung. AT und PA laufen als einzelne W20-Proben mit Bestätigungswurf. Die Wachen vergleichen Verbergen mit Sinnesschärfe im Hintergrund.

**Geld und Fortschritt.** Tagesproben der örtlichen Handwerker beeinflussen die Kaufpreise ihrer Waren. Sie hängen von Person, Spieltag, Regelwerk und Nässe ab. Der Worker berechnet den Kaufpreis erneut und bucht Unterricht und Heilung im Haushalt der Lehrperson. Unterricht kostet AP und vier Kreuzer je Punkt des Zielwerts. Eine Behandlung kostet 45 Kreuzer. In Tannhag hilft auch die örtliche Kräuterkundige. Die Satteltaschen reservieren bis zu 16 Einheiten der vorhandenen Ladung. Hole sie vor dem Verkauf zurück.

**Umfang.** Der Ortsbesuch nutzt eine Spieladaption ausgewählter Regeln. Die Eigenschaftstrios, Kampfzeiten, vereinfachten Gegnerwerte, Regeneration, Zauberkosten, Lerneffekte und Aufschläge sind für Echtzeitspiel ausgelegt. Die Steigerungstabelle A–H endet beim Zielwert 18. DSA 5 nutzt die Faktoren A–D. Beide Modi teilen sich einen örtlichen Heldenbogen und denselben AP-Vorrat. Die Animationen sind prozedural erzeugte Skelettclips. Auch der Fall bei null LeP ist ein Clip. Der Kampf findet am Übungsplatz und auf der Nordstraße statt. Die bisherige Kampagne, das Kartenspiel und die Webergasse behalten ihre eigenen Kampfregeln.

Der Browser speichert Bogen, Satteltaschen und abgeschlossene Begegnungen pro Modus unter `aventurien.held.v1.atlas` oder `aventurien.held.v1.kampagne`. Der Bogen bleibt beim Neustart der Wirtschaft erhalten. Er ist unabhängig von der bisherigen Kampagnenfigur. Uhr, Geld, Handelswaren und das Wirtschaftsjournal werden beim Aufruf aus der Kampagne weiter über die bestehende Verbindung übertragen. Bei gesperrtem Browserspeicher gilt der Bogen nur für den laufenden Besuch.

### Quellcode und Tests

| Datei | Aufgabe |
|---|---|
| [Helden.py](Helden.py) und [Siedlung.py](Siedlung.py) | Gemeinsames humanoides Rig, 30 Heldenclips, Pferd mit fünf Clips und Sattelanker |
| [DSARulesEngine.ts](DSARulesEngine.ts) | Proben, Kampfwerte, Wunden, Zustände, Steigerung und Handwerksqualität |
| [W20.ts](W20.ts) und [W20Overlay.ts](ego/W20Overlay.ts) | Starrkörper, nummerierte Flächen und eingeblendetes Würfelbrett |
| [ActorRig.ts](ego/ActorRig.ts) und [DSAActionController.ts](ego/DSAActionController.ts) | Animationsgruppen für Beine und Oberkörper, Bewegung und Aktionen |
| [held.js](ego/held.js) | Bogen, Gespräche, Unterricht, Handel und Satteltaschen |

`npm run helden` exportiert nur die beiden neuen Figuren ins lokale Modulverzeichnis. Im Git-Checkout zuerst mit `npm run build` die übrigen Modelle kopieren. Für die Veröffentlichung die beiden neuen GLBs nach `../assets/modules` übernehmen. `npm run release` baut Karte und Ortsbesuch aus den öffentlichen Modulen im Elternordner und ersetzt gezielt den eingebetteten Wirtschafts-Worker der Kampagne. Dieser letzte Befehl ist nur für den vollständigen Git-Checkout gedacht.

`npm test` prüft TypeScript, Proben, AP-Kosten, Physik, GLB-Clips, Jahresabläufe, Wirtschaft und Ortspläne. Für den optionalen Browsertest mit Python, Playwright und Chromium zuerst `npm run build` ausführen und in diesem Ordner `python3 -m http.server 3123 --bind 127.0.0.1` starten. Ein zweites Terminal führt `python3 browser-check.py` aus. Der Test würfelt zunächst physikalisch, erzwingt danach gezielt Sonderfälle und prüft beide Bauweisen einschließlich Winterwetter.

## Teil 1 – Blender 4.x

Das ZIP enthält alle 81 bereits exportierten Module, davon 27 für die bornländische Kate. Für die optionale Neuerzeugung im entpackten Projektordner genügt Blender 4.3.2 mit aktiviertem glTF-Exporter. Das Skript setzt die laufende Blender-Szene zurück. Starte es darum in einer eigenen Sitzung.

```sh
blender -b --factory-startup --python-exit-code 1 -P Siedlung.py
blender -b --factory-startup --python-exit-code 1 -P Bauweisen.py
blender -b --factory-startup --python-exit-code 1 -P Helden.py
```

`Bauweisen.py` baut die Module der regionalen Bauweisen, zuerst die bornländische Kate, und läuft auch mit dem Python-Modul `bpy` als `python3 Bauweisen.py`. `npm run bauweisen` erzeugt und packt nur diese, `python3 Bauweisen.py -- KateRoofThatch` ein einzelnes Modul. Welche Region wie baut, steht in `ego/bauweisen.json` und `../BAUWEISEN.md`.

Der Generator baut die Geometrie in Metern, weist Principled-Materialien zu und schreibt nach `./assets/modules/`. Danach packt `npm run modelle` die Dateien mit EXT_meshopt_compression, einschließlich der beiden neuen Figuren. `npm run blender` erledigt alles nacheinander. Positionen werden dabei nicht quantisiert, Knoten, Drehpunkte und Anker bleiben unverändert. Jede Datei enthält ihre Geometrie ohne Texturbilder. Das Raster misst 2 × 3,2 Meter. Die Treppe führt über vier Meter Lauflänge. Das Mesh mit dem Namensbestandteil `_Collision_` ist die Rampe. `_Lid_` enthält den Deckel mit eigenem Drehpunkt, `Wheel` die vier Räder und `SOCKET_` die Auflageflächen für Bett und Stuhl. Der Export enthält für beide Dorfbewohner ein Skelett und sechs Animationsgruppen.

## Teil 2 – Babylon.js und Wirtschaft

Die kompilierten Dateien im ZIP umfassen die Karte und die Ego-Ansicht. Beim lokalen Test ist ein HTTP-Server zuverlässig, auch wenn der Browser den Zugriff auf benachbarte Dateien sperrt.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Öffne anschließend [Tannhag auf localhost](http://127.0.0.1:8080/Aventurien.html?ort=tannhag). Die Karte ist der Einstiegspunkt. Sie behält den Worker beim Wechsel in die Siedlung. Einzelne Häuser haben keine Ladebildschirme. Für einen Neubau mit Node ab 22.18 dienen die Befehle weiter unten. Im Git-Checkout stehen die Module unter `3d/assets/modules`. Starte dort vor den Tests in `3d/Wirtschaft` einmal `npm run build`, um sie in das lokale Projekt zu kopieren.

| Datei | Aufgabe |
|---|---|
| `ego/main.js` und `ego/world.html` | Szene, Zeitsteuerung, Eingabe, Bildmittenstrahl, Kontur und Handel |
| `ego/kit.js` | Modulimport, zweigeschossiger Grundriss, Türen, Treppen, Kollision, Beleuchtung und Sichtweite |
| `ego/materials.js` | GPU-Shader für Farbe, Normalen und Rauheit aus derselben Rauschfunktion, Stil 5 ist der Rasen |
| `ego/wind.js` | Material-Plugin, das Gras, Blüten und Ähren im Wind wiegt |
| `ego/patina.js` | Plugins `Patina` (Feuchte, Schmutz, Moos, Schnee an Häusern) und `Boden` (Wiese, Matsch, Fahrrinnen, Pfützen) |
| `ego/witterung.js` | Jahreszeit nach aventurischem Kalender, Nässe, Trübung und Laub, `set()` für ein Wettersystem |
| `ego/rauch.js` | Rauch aus den Schornsteinen, nach Tageszeit und Jahreszeit |
| `ego/terrain.js` | Umgebungsabschnitte von 40 Metern, Hügel, Feldmasken, Saatreihen, Vegetation und Zäune |
| `ego/people.js` und `ego/cast.js` | Zuordnung von Haushalten, Zeitplan, Freundschaften und animierten Figuren |
| `ego/freight.js` | Einfahrt, Räder, Fuhrknecht und Abladen von Warenkisten |
| `MacroWorker.ts` | Überprüft Angebote, Zeit, Guthaben und Ladung. Verbucht eine Aktion jeweils einmal. |
| `visit-check.mjs` | Überprüft GLBs, Hauspläne, Anker, Wege, Handel, Beute und Wiederherstellung |
| `modelle.mjs` | Packt die Module mit meshopt, der Decoder liegt im Bündel |

Die Häuser teilen sich einen Grundriss mit zwei Etagen. Tannhag hat 15 Haushalte und 30 Einwohner, darunter acht Kinder. Lowangen hat 5.750 Haushalte. Der Plan gruppiert Betten zu Häusern. Die Vorderseite verläuft auf beiden Straßenseiten zum Marktweg. In der Ego-Ansicht wird die Nordkoordinate auf die negative Babylon-Z-Achse abgebildet. Der Maßstab bleibt gleich. Jedes Haus hat einen eigenen Eingangsbereich, Arbeitsraum, eine Küche und Schlafplätze. Am jeweiligen Stand steht je nach Beruf ein Webstuhl, ein Verkaufstisch oder eine Werkbank.

Detaillierte Gebäudeteile und Innenräume erscheinen in der Nähe. Entfernte Bewohner erhalten ihre Position aus Tageszeit und Wegpunkten. Bis zu 24 nahe Figuren sind gleichzeitig detailliert animiert, auf kleinen Geräten bis zu zehn. Fuhrknechte reisen mit der Fracht und erhalten kein zweites Bett im Zielort. Die grafische Ankunft zeigt die bereits gebuchte Tageslieferung. Echte Warenmengen und Löhne werden um Mitternacht abgerechnet. Gespräche und Gesten folgen dem Tagesplan. Die vereinfachten Familienzeiten haben Vorrang vor individuellen Nachtberufen. Die prozedurale Optik ist stilisiert. Der Boden nutzt die CC0-Texturen `leafy_grass` und `forest_ground_04` aus `../Texturen`, `npm run build` kopiert sie neben die Seite, `npm run offline` bettet sie ein. Die Geschwindigkeit hängt vom WebGL-2-Gerät ab. Unter **Tasche → Grafik** wählst du Automatisch, Hoch oder Schnell. Automatisch nimmt Schnell auf Handys, Tablets und Rechnern mit höchstens vier Kernen. Schnell verzichtet auf Umgebungsverdeckung und Baumschatten und zeichnet weniger Gras. Pflanzen werden je Art in einem Aufruf gezeichnet, Gras, Blüten und Ähren nur auf der eigenen und den acht Nachbarkacheln. Messwerte stehen in `../OPTIMIERUNG.md`.

Der Besitzer einer Truhe gibt beim Plündern 35 Prozent seines verfügbaren Guthabens ab, beim Beutel zwölf Prozent. Die Beträge werden in ganzen Kreuzern abgerechnet. Kinder besitzen keine plünderbaren Behälter. Jede Quelle ist nur einmal verfügbar. Nach der ersten Entnahme führt der Kern für diesen Ort Einzelguthaben. Weitere Nettozuwächse verteilen sich nach Lohngewicht, Ausgaben nach Guthaben. Jeder Buchungssatz enthält das Datum und den Ort. In der Kampagne teilen sich der Ortsbesuch und der Held denselben Geldbeutel. Die Handelswaren werden im Handelsgepäck geführt. Alvas bisherige Quest in der Webergasse bleibt als eigenständige Szene erhalten.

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
npm run build
npm test
npm run year
```

`npm run build` erzeugt beide HTML-Dateien für einen Webserver. `npm run offline` bettet die Modelle zusätzlich in die Ego-Ansicht ein. `MacroWorker.ts` führt die Tagesberechnung außerhalb des Renderthreads aus. `client.js` sendet Nachrichten mit einer laufenden Anfragekennung. `atlas.js`, `cartography.js` und `Atlas.html` bilden die Benutzeroberfläche. `AventuriaBabylon.ts` erzeugt das räumliche Planungsmodell. Die Kampagnenanbindung liegt im Hauptprojekt in `app.js` und `webergasse/scene.js`.

## Herkunft und Maßstab

Die Koordinaten und 82 Bevölkerungsangaben stammen aus dem bereitgestellten Aventurischen Atlas mit Stand 1034 BF. Die Koordinaten sind auf volle aventurische Meilen gerundet. Der Kartenursprung liegt im Nordwesten. X wächst nach Osten, Z nach Süden. Tannhag hat eine gesetzte Spielposition und 30 Einwohner. Für Lyrgach wurde die Position übernommen und die Bevölkerung mit 120 angesetzt. Dichten, Exportprofile, Erträge, Verbrauch, Verkehrsachsen und Entfernungszuschläge sind Modellannahmen. Die Karte ist eine schematische Darstellung, kein Navigationsatlas.

Mit Startwert 1034 entstehen 1.048 Dörfer, 712 Weiler und 614 Gehöfte zusätzlich zu den festen Orten. Die 956.028 Menschen sind die modellierte Bevölkerung der ausgewählten Knoten und Korridore. Die Simulation erhebt keinen Anspruch auf eine Vollerhebung aller aventurischen Siedlungen oder auf alle Spezialprofessionen aus Regelbänden.

## Rechenmodell

- **Besiedlung**. Die ländliche Dichte multipliziert mit der Stichprobenfläche um einen Ort oder entlang einer Straße ergibt das Einwohnerbudget. Der Generator prüft Küstenmaske, Mindestabstand und Eindeutigkeit. Gehöfte erhalten 4 bis 10, Weiler 11 bis 29 und neue Dörfer 30 bis 158 Personen. Die 2.517 Verbindungen umfassen auch die lokalen Zubringer. Straßen, Flüsse und Seewege unterstützen Verkehr in beide Richtungen.
- **Flächen**. Die Formel lautet `Einwohner × Jahresbedarf × (1 + Exportzuschlag) / regionaler Jahresertrag je ha`. In Garetien bekommen Weizen und Gerste 34 Prozent Zuschlag. Wo die Ergiebigkeit null ist, entsteht Importbedarf. Pro zwei Hektar Bergbaufläche wird ein Stollen angesetzt, Bruchteile werden aufgerundet. Die Flächen sind Produktionskapazitäten. Fehlende Arbeitskräfte oder Vorprodukte können den Ertrag verringern.
- **Terrain**. Jede Parzelle liefert Mittelpunkt, Breite, Tiefe, geschlossenen Zaunzug, Arbeitspunkt und gegebenenfalls Stolleneingänge. Alle lokalen Längen sind Meter, die Summe der Rechteckflächen entspricht den ausgewiesenen Hektar mal 10.000. Das vereinfachte Layout reserviert eine freie Ortsmitte. Der Ortsplan hat anklickbare Marker. Über „Ort betreten“ öffnet sich die Ego-Ansicht mit den zugehörigen Haushalten.
- **Arbeit**. Das Modell reserviert Grundberufe und vergibt die übrigen Stellen proportional zu Betriebsgewichten, regionalen Gütern und Exporten. Kinder arbeiten nicht. Schichten über Mitternacht werden berücksichtigt. Die Produktion wird auf verfügbare Inputs und Ertragsgrenzen begrenzt. Dienstleistungskapazität wird höchstens bis zum nächsten Tagesbedarf vorgehalten. Der Tagesdurchschnitt ersetzt eine jahreszeitliche Erntesimulation.
- **Geld**. Eine Ortskasse zahlt produktive Schichten in ganzen Kreuzern aus. Haushalte erwerben zuerst Nahrung. Der Rest fließt in weitere Güter und Leistungen. Bei der Aktivierung werden gemeinsame Rücklagen nach Verdienstgewicht auf die Bewohner verteilt. Die erste Entnahme fixiert die einzelnen Guthaben für spätere Abrechnungen. Ein Silbertaler entspricht 100 Kreuzern.
- **Fernhandel**. Preisgefälle, Bedarf, Vorrat und georderte Mengen bestimmen den Transport. Die Ware verlässt das Lager einmal. Bis zur Lieferung ist der Kaufpreis gebunden. Bei einem Überfall wird der verlorene Teil ausgebucht und sein Preis zurückerstattet. Am Ziel werden Restlieferung und Auszahlung gemeinsam verbucht. Straßenwachen, Söldner und Schattenwirtschaft beeinflussen das Risiko.
- **Spielstand**. `activate` liefert eine vom Kern getrennte Projektion. Änderungen erfolgen über den Kern, etwa mit `buy`. Die Wiederherstellung spielt bei gleicher Modellversion Startwert, Tage und Buchungsjournal nach. Der Worker bleibt während des Szenenwechsels die einzige buchende Instanz.

## Prüfung und Lizenzen

`check.mjs` prüft Netzwerkkonnektivität, Küsten, Flächen, Produktionsketten, Arbeitszeiten, Betten, alle Berufs- und Warenmengen beim Wechsel in die lokale Ansicht, Zahlung und Wiederherstellung. Der Jahrestest erfasst Fehlbestände, negative Lager, offene Bestellungen und Geld einschließlich gebundener Kaufpreise. Versorgungsengpässe sind möglich.

Inoffizielles, nicht kommerzielles Fanprojekt. Das Schwarze Auge und Aventurien sind Marken ihrer jeweiligen Rechteinhaber. Babylon.js, Cinzel, Alegreya und Alegreya Sans werden mit den Lizenztexten im HTML-Quelltext ausgeliefert. Rohdaten, Kartengrafiken und Regelwerkstexte des privaten Nachschlagewerks sind nicht Bestandteil dieses Pakets.
