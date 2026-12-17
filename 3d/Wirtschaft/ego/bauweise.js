import catalog from './bauweisen.json'

// Bauweise eines Ortes aus dem Katalog: erst der Ort selbst, dann seine Region. Nur spielbare
// Stile bringen einen eigenen Grundriss mit, alle anderen bauen vorerst Fachwerk.
// Zum Ansehen: ?bauweise=bornland auf der Kartenseite zwingt einen Stil für jeden Ort.
export function buildingStyle(site, forced) {
  const key = (forced && catalog.stile[forced] && forced) ||
    catalog.orte[site.id] ||
    catalog.regionen[site.region?.id] ||
    'mittelreich'
  const entry = catalog.stile[key] ?? catalog.stile.mittelreich
  const game = entry.spiel ?? {}
  const plan = entry.spielbar && game.grundriss ? game.grundriss : 'fachwerk'
  return {
    key,
    name: entry.name,
    plan,
    birch: game.birken ?? 0,
    ivy: game.efeu ?? true,
    climate: game.klima ?? {},
  }
}
