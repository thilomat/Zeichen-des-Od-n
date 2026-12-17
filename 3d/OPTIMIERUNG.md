# Ortsbesuch · Grafik und Leistung

Stand 17. Dezember 2026, Zweig `claude/grafik-und-leistung`. Betrifft die begehbaren Orte aus **Aventurien · Handel & Wandel** (`Siedlung.html`, Quellen in `Wirtschaft/ego/`). Das 3D-Hauptspiel liegt im Repo nur als fertiges Bündel vor und ist unverändert.

## Kurzfassung

Die Orte brauchen pro Bild 58 bis 86 Prozent weniger Zeichenaufrufe und 40 bis 72 Prozent weniger Dreiecke. Die Module sind 58 Prozent kleiner. Der Boden ist ruhiger und natürlicher, Nebel und Himmel passen zusammen, Tannen haben eine geschlossene Form, Gras und Ähren bewegen sich im Wind. In der Tasche gibt es eine Grafikstufe: Automatisch, Hoch oder Schnell.

## Messwerte

Tannhag, 1280 × 720 Bildpunkte, Chrome ohne Grafikkarte. Gezählt wurden alle Zeichenaufrufe eines Bildes einschließlich Nachbearbeitung. Die Zahlen hängen nicht vom Gerät ab, die Bildrate schon.

| Ansicht | Schnell: Aufrufe | Schnell: Mio. Dreiecke | Hoch: Aufrufe | Hoch: Mio. Dreiecke |
|---|---|---|---|---|
| Marktplatz, 10 Uhr | 492 → 193 | 2,52 → 1,44 | 600 → 251 | 4,91 → 2,75 |
| Marktplatz, 18:30 | 352 → 123 | 2,11 → 1,24 | 400 → 151 | 4,31 → 2,45 |
| Handelsweg, 11 Uhr | 318 → 96 | 1,46 → 0,87 | 666 → 275 | 5,43 → 2,93 |
| Küche, 20:30 | 610 → 244 | 2,42 → 1,16 | 648 → 267 | 4,74 → 2,24 |
| Marktplatz, 23 Uhr | 352 → 121 | 2,11 → 1,19 | 400 → 149 | 4,31 → 2,37 |
| Viehweide, 15 Uhr | 136 → 19 | 1,68 → 0,47 | 138 → 25 | 3,18 → 1,01 |

Weitere Werte, jeweils vorher → nachher:

- **Materialien in der Szene:** Schnell 315 → 91, Hoch 396 → 100
- **CPU-Zeit für das Zeichnen beim Gehen (Hoch):** 7,8 → 3,9 ms pro Bild
- **Modelldateien:** 18,6 → 7,8 MB
- **Geländerauschen:** etwa zehnmal schneller. Neue 40-m-Kacheln entstehen einzeln pro Bild statt fünf auf einmal, das vermeidet einen Ruckler beim Überschreiten einer Kachelgrenze.

## Was geändert wurde

### Leistung

- **Doppelter Szenendurchgang entfernt.** Die Umgebungsverdeckung (SSAO2) war mit erzwungenem Geometriepuffer angelegt. Damit wurde die ganze Szene in jedem Bild zweimal gezeichnet. Jetzt läuft sie über den Prepass im selben Durchgang. Auf Schnell entfällt sie, dort kostete sie viel und hinterließ Flecken auf großen Wänden.
- **Pflanzen gebündelt.** Bisher bekam jede der 25 Kacheln eigene Meshes für Gras, Blüten, Äste, Kiesel, Tannen, Büsche, Ähren und Zäune. Jetzt gibt es je Art ein Mesh mit allen Instanzen. Gras, Blüten, Äste, Kiesel und Ähren erscheinen nur auf der eigenen und den acht Nachbarkacheln, also 40 bis 80 Meter weit. Weiter draußen bleiben Bäume, Büsche und Zäune.
- **Tannen** haben rund 200 statt 600 Dreiecke. Efeu wird in 15- statt 10-cm-Schritten gebaut.
- **Materialien geteilt.** Figuren teilen sich sechs Kleider- und Haarvarianten, vorher hatte jede Figur neun eigene Kopien. Doppelte Modulmaterialien, etwa `M_Wood_Dark` 30-fach, werden beim Laden entfernt.
- **Kleinkram im Bildtakt.** Die Anzeigen oben und unten werden nur noch bei Änderungen ins DOM geschrieben. Der Blickstrahl für E prüft 12-mal pro Sekunde. Fensterfarben erzeugen keine neuen Objekte mehr pro Bild.

### Grafik

- **Nebel in Horizontfarbe.** `horizon()` in `kit.js` berechnet dieselbe Farbe wie der Himmelsshader, tagsüber mit weniger Dunst. Ferne Hügel verschwimmen jetzt im Himmel statt als heller Streifen zu stehen.
- **Licht.** Die Sonne ist morgens und abends wärmer, mittags fast weiß. Das Himmelslicht kommt von oben, Gras und Lehm werfen grünbraunes Licht von unten zurück.
- **Boden.** Das Pixelrauschen ist weg. Die Farbtöne für Wiese, Feld und Weg sind neu, der Rasen hat eine eigene Struktur (Stil 5 in `materials.js`). Der Marktplatz ist festgetreten.
- **Tannen** wachsen in sechs hängenden, gezackten Stufen. Auf Hoch werfen sie Schatten.
- **Wind.** Gras, Blüten und Ähren wiegen sich über ein Material-Plugin (`ego/wind.js`). Die Bewegung kostet keine CPU.
- **Rahmen.** Die Vignette ist leichter, die Abdunklung hinter den Anzeigen schmaler.

### Modelle

- `modelle.mjs` packt die Blender-Module mit EXT_meshopt_compression. Positionen werden nicht quantisiert, so bleiben Knoten, Deckel-Drehpunkte und Anker unverändert. Das Skript prüft das.
- Der Decoder (meshoptimizer, MIT) liegt im Bündel. Babylon lädt nichts von seinem CDN, der Ortsbesuch funktioniert weiter offline.
- `npm run blender` packt nach dem Export automatisch, einzeln geht es mit `npm run modelle`.

### Geprüft

- `npm test` mit Wirtschaft, Grundrissen, Treppen, Beute und Geldbilanz
- Bilder aus sechs Blickwinkeln in beiden Stufen, vor und nach dem Packen verglichen
- Truhe öffnen: Deckel, Beute und Hervorhebung
- Figuren mit Skelett und Animation

## Bedienung

**Tasche (I) → Grafik** wechselt zwischen Automatisch, Hoch und Schnell. Die Wahl gilt für diesen Browser, der Ort lädt danach neu. Automatisch wählt Schnell auf Handys, Tablets und Rechnern mit höchstens vier Kernen. Für Tests geht auch `Aventurien.html?ort=tannhag&grafik=hoch`.

## Empfehlungen für das Hauptspiel

1. **Quellcode ins Repo.** Von „Dundochs Sohn“ liegen nur `Odun-Babylon.js` und `Gasse/Dorf.js` als Bündel vor. Ohne Quellen lässt sich nichts gezielt verbessern oder prüfen.
2. **Klänge als Audiodateien.** `Klang/*.js` enthält 25 MB MP3 als Base64-Text. Als `.mp3`- oder `.ogg`-Dateien, per `fetch` geladen, sind es rund 25 Prozent weniger Download und weniger Speicher. Das Laden nach Bedarf, wie es jetzt schon passiert, bleibt.
3. **Module vereinheitlichen.** `Gasse/assets/modules` ist eine ältere Fassung der Module (40 Dateien, rund 16 MB). Dazu kommen `Dorfbrunnen.glb` mit 6,2 MB und `Marktplatz.glb` mit 1,8 MB. Mit `modelle.mjs` und dem Decoder im Hauptspiel schrumpfen sie ähnlich.
4. **Babylon nur einmal laden.** Hauptspiel, Webergasse, Karte und Ortsbesuch bringen je eine eigene Kopie von Babylon 9.40 mit. Ein gemeinsames Modul spart Download, braucht aber einen Webserver statt `file://`.
5. **ZIP als Release.** `Aventurien-Wirtschaft.zip` liegt im Git, jede neue Fassung vergrößert die Historie dauerhaft. Als Anhang eines GitHub-Releases bleibt das Repo schlank.

## Machbarkeit der nächsten Handbuch-Stufen

| Baustein | Machbar? | Empfehlung |
|---|---|---|
| Physik mit cannon-es | Bedingt | cannon-es wird seit 2022 nicht mehr gepflegt. Babylon bringt seit Version 6 Havok mit, kostenlos (MIT) und deutlich schneller. |
| Zerstörbare Requisiten | Ja | Kisten, Fässer, Zäune, Türen und Möbel mit vorgebrochenen Teilen. Bruchstücke nur auf dem eigenen Gerät simulieren. |
| Statik, Dacheinsturz, Wiederaufbau | Schwer | Gebäude über Zustände führen (heil, beschädigt, Ruine) statt über freie Physik. Sonst brechen Wege, Kollision und Speicherstand. |
| Feuer und Löschen | Ja | Ausbreitung in einem Zellraster je Bauteil, Partikel nur in der Nähe. NSC-Eimerkette vereinfacht. |
| Wetter und Jahreszeiten | Ja | Passt zu Himmel und Nebel. Klima nach Region: kein Schnee in Al'Anfa. Kalender mit zwölf Monaten zu 30 Tagen plus den fünf Namenlosen Tagen, die im Handbuch fehlen. |
| DSA-4.1-Regelkern | Ja | Reine Logik, gut testbar. DSA 5 erst später, eure Runde spielt 4.1. |
| 3D-Würfel | Ja | Ergebnis vorher auswürfeln, Würfel sichtbar darauf landen lassen. Das ist im Mehrspieler fair. |
| Klettern, Ringen, Reiten in AAA-Qualität | Schwer | Per Blender-Skript wirken Animationen steif. Freie CC0-Bibliotheken wie Quaternius' Universal Animation Library (120+ bzw. 130+ Clips) auf das vorhandene Skelett übertragen. |
| Helden-Software-Import | Ja | Yurrgold liegt bereits in der Helden-Software Online. Rück-Export lieber als Änderungsliste (AP, Geld, Ausrüstung) statt verlustfrei ins Original. |
| Koop-Mehrspieler | Ja, klein | Colyseus für 2 bis 6 Spieler: Positionen, Proben, Chat, Meistermodus. Physik und Zerstörung nicht übers Netz abgleichen, nur Ergebnisse. |
| Quests aus Weltereignissen | Ja | Die Wirtschaft kennt bereits Überfälle, Lieferungen und Engpässe, daraus lassen sich Aufträge ableiten. |
| AAA-Grafik wie Witcher 3 | Nein | Lieber durchgehend stilisiert als halb fotorealistisch. Der jetzige Stil trägt. |

## Zusammenarbeit mit ChatGPT

- Dieser Zweig ändert `ego/kit.js`, `terrain.js`, `main.js`, `materials.js`, `cast.js`, `world.html` und die Module. Am besten zuerst diesen Zweig übernehmen, dann die nächste Stufe beginnen. Sonst gibt es Konflikte in denselben Dateien.
- Kleine Pakete mit je einer Aufgabe, danach `npm test` und ein Rundgang durch Tannhag.
- Neue Pflanzen oder Objekte als Instanzen eines gemeinsamen Meshes anlegen, nicht pro Kachel.
