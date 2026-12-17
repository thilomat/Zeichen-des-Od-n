# Ortsbesuch · Bauweisen nach Region

## Kurzfassung

Jeder Ort bekommt die Bauweise seiner Region. Grundlage ist der Katalog `Wirtschaft/ego/bauweisen.json` mit acht Bauweisen, zusammengefasst aus den Regionalbänden und Spielhilfen (eigene Worte, mit Seitenangaben, keine Zitate). Spielbar sind das Fachwerkhaus des Mittelreichs wie bisher und neu die **bornländische Kate**. Die übrigen Bauweisen sind beschrieben, ihre Umsetzung ist geplant.

- Ansehen: `Aventurien.html?ort=land-166` (Kirwald im Bornland), im Winter mit `&jahreszeit=winter`.
- Jede Bauweise in jedem Ort: `&bauweise=bornland` (Schlüssel aus `stile` im Katalog). Ohne spielbaren Grundriss bleibt das Fachwerkhaus.
- Reihenfolge der Wahl: Ort (`orte`, etwa Festum), dann Region (`regionen`), sonst Mittelreich.

## Regeln aus „Ritterburgen und Spelunken“

Der Band ordnet auf S. 181–185 jeder Bauweise Regionen zu. Der Katalog führt die Listen unter `bauarten` so, wie der Band sie druckt.

| Bauweise | Kurz | Wo |
|---|---|---|
| Bretterbau | Bretter auf einem Holzgerüst, billig und zugig | fast überall, nicht in der Khôm |
| Bohlenbau | ganze Stämme gestapelt, wie das nordische Blockhaus | fast überall, nicht in der Khôm |
| Fachwerk | Balkenrahmen, Gefache aus Flechtwerk und Lehm | Norden und Mitte, Bornland, Thorwal, Horasreich |
| Lehmbau | luftgetrocknete Ziegel, oft verputzt und bemalt | Tulamidenlande, Aranien, Khôm, Süden |
| Steinbau | Ziegel oder behauener Stein, Zeichen von Wohlstand | Mittelreich, Bornland, Horasreich, Tulamidenlande, Süden; Thorwal fehlt |
| Fenster | Luken mit Läden, geöltes Papier oder Schweinsblase | Glas nur im Horasreich, in Aranien, Mhanadistan, Gorien, Khunchom und Al'Anfa |

Daraus folgt zum Beispiel: Ein bornländisches Dorf hat keine Glasfenster, die Kate bekommt darum Fensterhäute.

## Regionen

| Bauweise | Regionen im Spiel | Haus | Stand |
|---|---|---|---|
| Mittelreich | Garetien, Kosch, Weiden, Tobrien, Greifenfurt, Nordmarken, Rommilyser Mark, Perricum, Beilunk, Albernia, Andergast, Nostria, Svelltland, Orkland | Fachwerk über steinernem Erdgeschoss | spielbar |
| Festum | Festum, Vallusa | rote Ziegel, weiß gekalkt, dunkles Tannenfachwerk, graue Schindeln, rot-weiße Läden | geplant, nur neue Materialien |
| Bornland | Bornland | Kate in Blockbau | **spielbar** |
| Thorwal | Thorwal, Hoher Norden | Langhaus mit Kieldach in der runden Ottaskin | geplant |
| Gjalskerland | Gjalskerland | vorläufig wie Thorwal | Quelle fehlt („Die Gestade des Gottwals“) |
| Tulamidenlande | Tulamidenlande, Aranien, Thalusien | Hofhaus mit Flachdach und Innenhof | geplant |
| Khôm | Khôm | Zelt (Aram) und Lehmhaus, in der Oase der Funduq | geplant |
| Horasreich | Horasreich, Almada, Zyklopeninseln | Hofvilla, weiß verputzt, Ziegeldach | geplant |

Maraskan, das Südmeer und Al'Anfa haben noch keinen Eintrag und bleiben beim Fachwerk.

## Die bornländische Kate

Vorbild ist „Das Unbekannte Bornland“ S. 3–4, ergänzt um „Die Winterwacht“ und „Ritterburgen und Spelunken“.

- **Haus.** Blockbau aus Rundstämmen auf dem gleichen Grundstück wie das Fachwerkhaus (10 × 8 m), Fugen mit Moos, Ecken mit Vorköpfen, Giebel- und Innenwände eine halbe Lage versetzt. Vorn ein Erdwall mit Bänken (Sawalinka). Drei von fünf Häusern tragen Stroh, zwei ein Holzdach mit Firstbalken, Pferdeköpfen und geschnitzten Windbrettern. Nur drei von zehn haben einen Schornstein, die übrigen einen Rauchabzug. Geschnitzte Fensterrahmen, Fenster aus Schweinsblase.
- **Innen.** Im Osten die Seni als Windfang und Lager mit Fässern und Kräutern. Im Westen die Stube ohne Zwischendecke: die Petschka neben der inneren Tür, darüber die Polati, davor das Kücheneck hinter einem bunten Vorhang mit Kellerluke und Bord. Schräg gegenüber das schöne Eck mit Schrein, Tisch, Leuchter und Bänken. Die Matka trennt den vorderen vom hinteren Teil, im Eck der Hausherren stehen Pritsche und Truhe.
- **Bewohner.** Erwachsene schlafen auf Pritschen, Kinder auf der Polati und steigen über die Leiter. Abends sitzen alle auf Schemeln am Tisch. Namen nach „Die Winterwacht“ S. 58, Leibeigene oft nur „aus Kirwald“.
- **Licht.** Die Fensterhäute sind tags trüb und bernsteinfarben, von innen hell, abends glimmen sie im Ofenschein.
- **Werkplatz.** Vor Häusern mit Weber, Händler oder Handwerker ohne Feld steht wie beim Fachwerk ein Webstuhl, Marktstand oder eine Werkbank.
- **Dorf.** Mehr Birken, kein Efeu, etwas nässer und trüber, im Winter mehr Schnee.
- **Im Spiel.** Die Ortsanzeige nennt Seni, Stube, Kücheneck und schönes Eck.

## Technik

- **Module.** `Wirtschaft/Bauweisen.py` erzeugt die 27 Kate-Module mit Blender ab 4.2 oder dem Python-Modul `bpy`. `npm run bauweisen` erzeugt und packt sie, einzelne Module mit `python3 Bauweisen.py -- KateRoofThatch`. Jedes Modul hat einen eigenen Zufall, ein einzeln erzeugtes Modul gleicht dem aus dem Gesamtlauf.
- **Code.** `ego/bauweise.js` wählt die Bauweise, `kate()` in `ego/kit.js` setzt das Haus zusammen, `ego/people.js` führt die Wege, `ego/witterung.js` verschiebt das Klima der Region.
- **Laden.** Jeder Ort lädt nur die Module seiner Bauweise (`STYLE_MODULES` in `kit.js`): ein Fachwerkdorf 47 von 74 wie vorher, ein bornländisches Dorf 46.
- **Tests.** `visit-check.mjs` prüft die Kate: keine Treppe, ein Ofen, zwei Türen, Wege frei von Wänden und Möbeln, nur Kinder auf der Leiter, Sitzen und Schlafen zur richtigen Zeit, und die Modullisten beider Bauweisen.
- **Messwerte.** Kirwald auf Hoch (SwiftShader, nur zum Vergleich): Marktplatz 214 Aufrufe und 1,3 Mio. Dreiecke, Stube 171 Aufrufe. Tannhag zum Vergleich 253 Aufrufe und 2,7 Mio. Dreiecke.

## Nächste Schritte

1. **Festum und Vallusa.** Nur Materialvarianten für das Fachwerkhaus, kleiner Aufwand.
2. **Thorwal.** Langhaus von etwa 20 × 8 Schritt mit Halla, fünf Säulen, Fellbänken, zwei Feuerstellen und Hochsitz, für rund zwölf Menschen. Dafür braucht der Simulator Hausplätze im Ring statt an der Straße und mehr Bewohner je Haus, das Dorf einen runden Erdwall mit Palisade und vier Toren (Ritterburgen S. 33–34 mit Plan, 171–172). Größter Brocken.
3. **Tulamidenlande.** Hofhaus mit Flachdach und begehbarem Dach, Sand- und Lehmboden, Palmen.
4. **Khôm.** Zeltlager und Funduq einer Oase.
5. **Horasreich.** Hofvilla mit Laubengang, Ziegeldach, Glasfenster.
6. **Gjalskerland.** Erst mit „Die Gestade des Gottwals“.
7. **Fensterregel im Mittelreich.** Nach S. 185 wären auch dort Ölpapier und Läden üblich. Das Glas der Fachwerkhäuser ließe sich beim Laden gegen die Fensterhaut tauschen.

## Quellen

Das Unbekannte Bornland (S. 3, 4, 8) · Die Winterwacht (S. 7, 17, 19, 30–31, 42, 46, 58) · Ritterburgen und Spelunken (S. 33–34, 70–72, 76–87, 171–172, 181–185) · Geographia Aventurica · Land der Ersten Sonne (S. 50–51, 84–86) · Raschtuls Atem · Schild des Reiches · Patrizier und Diebesbanden (S. 112). Seiten im Einzelnen im Katalog.
