import type { TownKind } from '../../src/world/places';

type Tags = Record<string, string>;

/** Urutan kunci menentukan yang dipakai kalau sebuah tempat punya beberapa. */
const KIND_OF: ReadonlyArray<[key: string, kinds: Record<string, TownKind>]> = [
  ['historic', { monument: 'monument', memorial: 'monument' }],
  [
    'tourism',
    {
      hotel: 'hotel',
      hostel: 'hotel',
      guest_house: 'hotel',
      motel: 'hotel',
      apartment: 'hotel',
      museum: 'museum',
      gallery: 'museum',
      attraction: 'monument',
      artwork: 'monument',
    },
  ],
  [
    'amenity',
    {
      restaurant: 'food',
      fast_food: 'food',
      food_court: 'food',
      ice_cream: 'food',
      bar: 'food',
      pub: 'food',
      nightclub: 'food',
      karaoke_box: 'food',
      cafe: 'cafe',
      bank: 'bank',
      marketplace: 'market',
      hospital: 'health',
      clinic: 'health',
      doctors: 'health',
      dentist: 'health',
      pharmacy: 'health',
      school: 'school',
      kindergarten: 'school',
      college: 'school',
      university: 'school',
      prep_school: 'school',
      language_school: 'school',
      library: 'museum',
      arts_centre: 'museum',
      theatre: 'museum',
      cinema: 'museum',
      events_venue: 'museum',
      townhall: 'government',
      police: 'government',
      fire_station: 'government',
      courthouse: 'government',
      post_office: 'government',
      community_centre: 'government',
      social_facility: 'government',
      studio: 'office',
      grave_yard: 'cemetery',
    },
  ],
  ['shop', { mall: 'mall', department_store: 'mall', convenience: 'minimart', coffee: 'cafe' }],
  ['leisure', { park: 'park', garden: 'park', sports_centre: 'park', stadium: 'park', ice_rink: 'park' }],
  ['landuse', { cemetery: 'cemetery' }],
  ['office', { government: 'government', diplomatic: 'government' }],
  ['healthcare', { hospital: 'health', clinic: 'health', pharmacy: 'health' }],
  [
    'building',
    {
      hotel: 'hotel',
      hospital: 'health',
      school: 'school',
      mosque: 'mosque',
      church: 'church',
      temple: 'temple',
      office: 'office',
      commercial: 'office',
      government: 'government',
      government_office: 'government',
    },
  ],
];

/** Untuk gedung yang tandanya umum atau salah, tapi namanya sudah jelas. */
const BY_NAME: ReadonlyArray<[RegExp, TownKind]> = [
  [/^stasiun /i, 'station'],
  [/^(masjid|mushol)/i, 'mosque'],
  [/^(gereja|greja) /i, 'church'],
  [/^(vihara|kelenteng|klenteng) /i, 'temple'],
  [/^(warkop|kedai kopi) /i, 'cafe'],
  [/^(depot|rm|warung|kedai|restoran|rumah makan|wisata kuliner) /i, 'food'],
  [/klinik|clinic/i, 'health'],
];

const FAITH: Record<string, TownKind> = { muslim: 'mosque', christian: 'church' };
/** Pompa bensin dan bengkel di game punya daftar sendiri, jadi yang di OSM tidak ditunjukkan dua kali. */
const OWN_LIST = /^(fuel|car_repair|motorcycle_repair|tyres)$/;
const NOT_A_PLACE = ['highway', 'waterway', 'natural', 'route', 'public_transport', 'barrier'];

/** `null` untuk yang bukan tempat tujuan. */
export function kindOf(name: string, tags: Tags): TownKind | null {
  if (tags.railway === 'station') return 'station';
  if (NOT_A_PLACE.some((key) => tags[key]) || OWN_LIST.test(tags.amenity ?? tags.shop ?? '')) return null;
  if (tags.railway) return null;
  const named = BY_NAME.find(([pattern]) => pattern.test(name));
  if (named) return named[1];
  if (tags.amenity === 'place_of_worship') return FAITH[tags.religion ?? ''] ?? 'temple';
  for (const [key, kinds] of KIND_OF) {
    const kind = kinds[tags[key] ?? ''];
    if (kind) return kind;
  }
  if (tags.shop) return 'shop';
  if (tags.office) return 'office';
  return tags.building ? 'office' : null;
}
