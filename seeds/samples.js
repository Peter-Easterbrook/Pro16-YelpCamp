// Fictional campgrounds in real regions, for local testing. None of them
// exists, and none may be presented as a real business.
// [title, location, [lng, lat], price, facilities, pitches, [from, to] months, addedBy, picture, description]
const photo = (n) => ['we9o2kqjnibhm9nutyhw', 'ru8vudvgojed8owncnii', 'zpthwqntmmuptd9uflo8'][n];

module.exports.campgrounds = [
  ['Camping Seewiese', 'Salzkammergut, Österreich', [13.45, 47.8], 34, ['swim', 'power', 'dogs', 'kids'], ['tent', 'caravan', 'motorhome'], [5, 9], 'owner', 'seewiese', 'Ruhiger Platz direkt am See mit schattigen Stellplätzen, warmen Duschen und kleinem Laden. Morgens gibt es frische Semmeln, abends Sonnenuntergang vom Steg.'],
  ['Fjordblick Camp', 'Vestland, Norwegen', [6.9, 60.9], 29, ['power', 'cabin', 'wifi'], ['tent', 'caravan', 'motorhome'], [5, 9], 'camper', 'fjordblick', 'Terrassen über dem Fjord, einfache Hütten und eine Küche für alle. Bei Wind lohnt sich ein Platz hinter dem Bootshaus.'],
  ['Pinienbucht', 'Sardinien, Italien', [9.6, 40.3], 38, ['swim', 'power', 'wifi', 'kids'], ['tent', 'caravan', 'motorhome'], [4, 10], 'owner', 'pinienbucht', 'Schattige Plätze unter Pinien, fünf Minuten zu Fuß zur Bucht. Kleine Bar, Spielplatz und Duschen am Strand.'],
  ['Red Mesa Camp', 'Utah, USA', [-109.8, 38.4], 31, ['power', 'dogs'], ['tent', 'motorhome'], [3, 11], 'camper', 'redmesa', 'Wide pitches between red rocks and one of the darkest night skies around. Bring enough water: the next shop is half an hour away.'],
  ['Valle Andino', 'Patagonien, Argentinien', [-71.4, -41.2], 22, ['dogs', 'cabin'], ['tent'], [11, 3], 'camper', 'valle', 'Einfacher Platz am Gletscherbach, guter Start für Wanderungen. Abends wird es auch im Sommer kalt.'],
  ['Kauri Bay', 'Northland, Neuseeland', [174.0, -35.3], 27, ['swim', 'power', 'kids'], ['tent', 'caravan', 'motorhome'], [1, 12], 'owner', 'kauri', 'A sheltered bay with old kauri trees, kayaks to borrow and a shared barbecue area.'],
  ['Shirakaba Camp', 'Hokkaido, Japan', [142.9, 43.4], 30, ['cabin', 'wifi'], ['tent'], [5, 10], 'camper', 'shirakaba', 'Stiller Platz im Birkenwald mit kleinen Holzhütten. Ein Badehaus liegt im nächsten Dorf.'],
  ['Savannenruh', 'Kunene, Namibia', [14.2, -19.6], 42, ['power', 'cabin'], ['tent', 'motorhome'], [1, 12], 'owner', 'savanne', 'Acht große Plätze mit eigenem Schattendach und Feuerstelle. Vom Wasserloch aus sieht man abends oft Tiere.'],
  ['Lavendelhof', 'Provence, Frankreich', [5.4, 43.9], 33, ['swim', 'power', 'dogs'], ['tent', 'caravan', 'motorhome'], [4, 10], 'owner', 0, 'Kleiner Platz auf einem Bauernhof mit Pool, umgeben von Lavendelfeldern. Hofladen mit Obst und Käse.'],
  ['Loch View Pitches', 'Highlands, Schottland', [-4.9, 57.3], 25, ['dogs', 'wifi'], ['tent', 'motorhome'], [4, 10], 'camper', 1, 'Grassy pitches above the loch with a warm drying room for wet days. Midges are busy in July.'],
  ['Waldlichtung am Bach', 'Schwarzwald, Deutschland', [8.2, 48.1], 24, ['dogs', 'kids', 'power'], ['tent', 'caravan'], [4, 10], 'owner', 2, 'Familienplatz am Waldrand. Der Bach ist flach genug zum Spielen, im Backhaus gibt es am Samstag Brot.'],
  ['Alpe Sorgente', 'Trentino, Italien', [11.4, 46.2], 36, ['power', 'wifi', 'kids'], ['tent', 'caravan', 'motorhome'], [5, 9], 'owner', 0, 'Terrassenplatz auf 1200 Metern mit Blick auf die Berge. Wanderbus hält am Eingang.'],
  ['Dehesa Tranquila', 'Extremadura, Spanien', [-6.1, 39.6], 19.5, ['swim', 'dogs'], ['tent', 'caravan', 'motorhome'], [3, 11], 'camper', 1, 'Plätze unter Korkeichen mit Naturbecken. Im Hochsommer wird es sehr heiß, Frühling ist die beste Zeit.'],
  ['Skärgård Camping', 'Bohuslän, Schweden', [11.3, 58.4], 32, ['swim', 'power', 'kids', 'cabin'], ['tent', 'caravan', 'motorhome'], [5, 9], 'owner', 2, 'Rote Hütten und glatte Felsen direkt am Meer. Kajaks und Fahrräder kann man vor Ort leihen.'],
  ['Jezero Camp', 'Oberkrain, Slowenien', [14.1, 46.3], 28, ['swim', 'power', 'wifi', 'dogs'], ['tent', 'caravan', 'motorhome'], [4, 10], 'camper', 0, 'Lebhafter Platz am See mit vielen Wanderwegen vor der Tür. Am Wochenende früh reservieren.'],
  ['Maple Ridge', 'Ontario, Kanada', [-78.6, 45.5], 35, ['swim', 'kids', 'dogs'], ['tent', 'motorhome'], [5, 10], 'owner', 1, 'Lakeside pitches with fire rings and canoe hire. The maples are at their best in early October.'],
  ['Bosque Nuboso', 'Puntarenas, Costa Rica', [-84.8, 10.3], 21, ['cabin', 'wifi'], ['tent'], [12, 4], 'camper', 2, 'Zelten im Nebelwald, auf Wunsch mit überdachter Plattform. Morgens hört man die Brüllaffen.'],
  ['Atlas Oasis', 'Ouarzazate, Marokko', [-6.9, 30.9], 16, ['swim', 'power', 'cabin'], ['tent', 'motorhome'], [9, 5], 'owner', 0, 'Plätze unter Dattelpalmen mit kleinem Pool. Abendessen aus der Tajine auf Bestellung.'],
  ['Red Gum Bend', 'Victoria, Australien', [144.7, -36.1], 26, ['swim', 'dogs', 'power'], ['tent', 'caravan', 'motorhome'], [1, 12], 'camper', 1, 'Shady river bend with sandy banks and plenty of cockatoos. Check the fire rules before you light anything.'],
  // As saved before the optional details existed, and without any review
  ['Old Timber Flat', 'Fresno, California', [-119.79, 36.74], 18, undefined, undefined, undefined, undefined, 2, 'A simple forest site without extras.'],
];

module.exports.reviews = [
  [5, 'Direkt am Wasser und trotzdem ruhig. Die Duschen waren immer sauber, die Kinder wollten gar nicht mehr weg.'],
  [4, 'Lovely pitches and friendly staff. Bring cash for the shop.'],
  [5, 'Schattige Plätze und sehr nette Leute. Am Wochenende früh anreisen.'],
  [3, 'Schöne Lage, aber die Küche war abends zu voll.'],
  [4, 'Quiet nights and good paths right from the gate. We would come back.'],
];

module.exports.image = (picture) => {
  if (typeof picture === 'string') return { url: `/images/samples/${picture}.svg` };
  const filename = `YelpCamp/${photo(picture)}`;
  return { url: `https://res.cloudinary.com/onestep-webdev/image/upload/${filename}.jpg`, filename };
};
