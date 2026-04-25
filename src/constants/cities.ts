// World cities list — organized by country code.
// Focused on diaspora-relevant regions but includes all major world cities.

export interface WorldCity {
  name: string;
  country: string; // country code
  flag: string;
  popular?: boolean; // Sudanese diaspora hotspot
}

export const WORLD_CITIES: WorldCity[] = [
  // ── France ────────────────────────────────────────────────────────────────
  { name: 'Paris',          country: 'FR', flag: '🇫🇷', popular: true },
  { name: 'Lyon',           country: 'FR', flag: '🇫🇷' },
  { name: 'Marseille',      country: 'FR', flag: '🇫🇷' },
  { name: 'Toulouse',       country: 'FR', flag: '🇫🇷' },
  { name: 'Bordeaux',       country: 'FR', flag: '🇫🇷' },
  { name: 'Nantes',         country: 'FR', flag: '🇫🇷' },
  { name: 'Strasbourg',     country: 'FR', flag: '🇫🇷' },
  { name: 'Lille',          country: 'FR', flag: '🇫🇷' },
  { name: 'Grenoble',       country: 'FR', flag: '🇫🇷' },
  { name: 'Nice',           country: 'FR', flag: '🇫🇷' },
  { name: 'Rennes',         country: 'FR', flag: '🇫🇷' },
  { name: 'Montpellier',    country: 'FR', flag: '🇫🇷' },

  // ── United Kingdom ────────────────────────────────────────────────────────
  { name: 'London',         country: 'GB', flag: '🇬🇧', popular: true },
  { name: 'Birmingham',     country: 'GB', flag: '🇬🇧', popular: true },
  { name: 'Manchester',     country: 'GB', flag: '🇬🇧', popular: true },
  { name: 'Leeds',          country: 'GB', flag: '🇬🇧' },
  { name: 'Glasgow',        country: 'GB', flag: '🇬🇧' },
  { name: 'Liverpool',      country: 'GB', flag: '🇬🇧' },
  { name: 'Edinburgh',      country: 'GB', flag: '🇬🇧' },
  { name: 'Bristol',        country: 'GB', flag: '🇬🇧' },
  { name: 'Sheffield',      country: 'GB', flag: '🇬🇧' },
  { name: 'Bradford',       country: 'GB', flag: '🇬🇧' },
  { name: 'Coventry',       country: 'GB', flag: '🇬🇧' },
  { name: 'Leicester',      country: 'GB', flag: '🇬🇧' },
  { name: 'Cardiff',        country: 'GB', flag: '🇬🇧' },
  { name: 'Belfast',        country: 'GB', flag: '🇬🇧' },
  { name: 'Nottingham',     country: 'GB', flag: '🇬🇧' },
  { name: 'Southampton',    country: 'GB', flag: '🇬🇧' },
  { name: 'Derby',          country: 'GB', flag: '🇬🇧' },
  { name: 'Newcastle',      country: 'GB', flag: '🇬🇧' },

  // ── Germany ───────────────────────────────────────────────────────────────
  { name: 'Berlin',         country: 'DE', flag: '🇩🇪', popular: true },
  { name: 'Hamburg',        country: 'DE', flag: '🇩🇪', popular: true },
  { name: 'Munich',         country: 'DE', flag: '🇩🇪', popular: true },
  { name: 'Cologne',        country: 'DE', flag: '🇩🇪' },
  { name: 'Frankfurt',      country: 'DE', flag: '🇩🇪' },
  { name: 'Stuttgart',      country: 'DE', flag: '🇩🇪' },
  { name: 'Düsseldorf',     country: 'DE', flag: '🇩🇪' },
  { name: 'Leipzig',        country: 'DE', flag: '🇩🇪' },
  { name: 'Dortmund',       country: 'DE', flag: '🇩🇪' },
  { name: 'Essen',          country: 'DE', flag: '🇩🇪' },
  { name: 'Bremen',         country: 'DE', flag: '🇩🇪' },
  { name: 'Dresden',        country: 'DE', flag: '🇩🇪' },
  { name: 'Hannover',       country: 'DE', flag: '🇩🇪' },
  { name: 'Nuremberg',      country: 'DE', flag: '🇩🇪' },
  { name: 'Bonn',           country: 'DE', flag: '🇩🇪' },
  { name: 'Wiesbaden',      country: 'DE', flag: '🇩🇪' },
  { name: 'Mannheim',       country: 'DE', flag: '🇩🇪' },
  { name: 'Freiburg',       country: 'DE', flag: '🇩🇪' },

  // ── Netherlands ───────────────────────────────────────────────────────────
  { name: 'Amsterdam',      country: 'NL', flag: '🇳🇱', popular: true },
  { name: 'Rotterdam',      country: 'NL', flag: '🇳🇱' },
  { name: 'The Hague',      country: 'NL', flag: '🇳🇱' },
  { name: 'Utrecht',        country: 'NL', flag: '🇳🇱' },
  { name: 'Eindhoven',      country: 'NL', flag: '🇳🇱' },
  { name: 'Tilburg',        country: 'NL', flag: '🇳🇱' },
  { name: 'Groningen',      country: 'NL', flag: '🇳🇱' },
  { name: 'Breda',          country: 'NL', flag: '🇳🇱' },

  // ── Sweden ────────────────────────────────────────────────────────────────
  { name: 'Stockholm',      country: 'SE', flag: '🇸🇪', popular: true },
  { name: 'Gothenburg',     country: 'SE', flag: '🇸🇪', popular: true },
  { name: 'Malmö',          country: 'SE', flag: '🇸🇪', popular: true },
  { name: 'Uppsala',        country: 'SE', flag: '🇸🇪' },
  { name: 'Örebro',         country: 'SE', flag: '🇸🇪' },
  { name: 'Linköping',      country: 'SE', flag: '🇸🇪' },
  { name: 'Helsingborg',    country: 'SE', flag: '🇸🇪' },
  { name: 'Jönköping',      country: 'SE', flag: '🇸🇪' },
  { name: 'Norrköping',     country: 'SE', flag: '🇸🇪' },
  { name: 'Västerås',       country: 'SE', flag: '🇸🇪' },
  { name: 'Södertälje',     country: 'SE', flag: '🇸🇪' },

  // ── Norway ────────────────────────────────────────────────────────────────
  { name: 'Oslo',           country: 'NO', flag: '🇳🇴', popular: true },
  { name: 'Bergen',         country: 'NO', flag: '🇳🇴' },
  { name: 'Trondheim',      country: 'NO', flag: '🇳🇴' },
  { name: 'Stavanger',      country: 'NO', flag: '🇳🇴' },
  { name: 'Drammen',        country: 'NO', flag: '🇳🇴' },
  { name: 'Fredrikstad',    country: 'NO', flag: '🇳🇴' },

  // ── Denmark ───────────────────────────────────────────────────────────────
  { name: 'Copenhagen',     country: 'DK', flag: '🇩🇰', popular: true },
  { name: 'Aarhus',         country: 'DK', flag: '🇩🇰' },
  { name: 'Odense',         country: 'DK', flag: '🇩🇰' },
  { name: 'Aalborg',        country: 'DK', flag: '🇩🇰' },
  { name: 'Esbjerg',        country: 'DK', flag: '🇩🇰' },

  // ── Belgium ───────────────────────────────────────────────────────────────
  { name: 'Brussels',       country: 'BE', flag: '🇧🇪', popular: true },
  { name: 'Antwerp',        country: 'BE', flag: '🇧🇪' },
  { name: 'Ghent',          country: 'BE', flag: '🇧🇪' },
  { name: 'Charleroi',      country: 'BE', flag: '🇧🇪' },
  { name: 'Liège',          country: 'BE', flag: '🇧🇪' },
  { name: 'Bruges',         country: 'BE', flag: '🇧🇪' },

  // ── Switzerland ───────────────────────────────────────────────────────────
  { name: 'Zürich',         country: 'CH', flag: '🇨🇭' },
  { name: 'Geneva',         country: 'CH', flag: '🇨🇭' },
  { name: 'Basel',          country: 'CH', flag: '🇨🇭' },
  { name: 'Bern',           country: 'CH', flag: '🇨🇭' },
  { name: 'Lausanne',       country: 'CH', flag: '🇨🇭' },

  // ── Austria ───────────────────────────────────────────────────────────────
  { name: 'Vienna',         country: 'AT', flag: '🇦🇹' },
  { name: 'Graz',           country: 'AT', flag: '🇦🇹' },
  { name: 'Linz',           country: 'AT', flag: '🇦🇹' },
  { name: 'Salzburg',       country: 'AT', flag: '🇦🇹' },

  // ── Italy ─────────────────────────────────────────────────────────────────
  { name: 'Rome',           country: 'IT', flag: '🇮🇹' },
  { name: 'Milan',          country: 'IT', flag: '🇮🇹' },
  { name: 'Naples',         country: 'IT', flag: '🇮🇹' },
  { name: 'Turin',          country: 'IT', flag: '🇮🇹' },
  { name: 'Florence',       country: 'IT', flag: '🇮🇹' },
  { name: 'Bologna',        country: 'IT', flag: '🇮🇹' },
  { name: 'Palermo',        country: 'IT', flag: '🇮🇹' },
  { name: 'Venice',         country: 'IT', flag: '🇮🇹' },
  { name: 'Genoa',          country: 'IT', flag: '🇮🇹' },

  // ── Spain ─────────────────────────────────────────────────────────────────
  { name: 'Madrid',         country: 'ES', flag: '🇪🇸' },
  { name: 'Barcelona',      country: 'ES', flag: '🇪🇸' },
  { name: 'Valencia',       country: 'ES', flag: '🇪🇸' },
  { name: 'Seville',        country: 'ES', flag: '🇪🇸' },
  { name: 'Bilbao',         country: 'ES', flag: '🇪🇸' },
  { name: 'Zaragoza',       country: 'ES', flag: '🇪🇸' },
  { name: 'Málaga',         country: 'ES', flag: '🇪🇸' },
  { name: 'Alicante',       country: 'ES', flag: '🇪🇸' },

  // ── Portugal ──────────────────────────────────────────────────────────────
  { name: 'Lisbon',         country: 'PT', flag: '🇵🇹' },
  { name: 'Porto',          country: 'PT', flag: '🇵🇹' },
  { name: 'Braga',          country: 'PT', flag: '🇵🇹' },
  { name: 'Coimbra',        country: 'PT', flag: '🇵🇹' },

  // ── Finland ───────────────────────────────────────────────────────────────
  { name: 'Helsinki',       country: 'FI', flag: '🇫🇮' },
  { name: 'Tampere',        country: 'FI', flag: '🇫🇮' },
  { name: 'Turku',          country: 'FI', flag: '🇫🇮' },
  { name: 'Oulu',           country: 'FI', flag: '🇫🇮' },

  // ── Ireland ───────────────────────────────────────────────────────────────
  { name: 'Dublin',         country: 'IE', flag: '🇮🇪' },
  { name: 'Cork',           country: 'IE', flag: '🇮🇪' },
  { name: 'Galway',         country: 'IE', flag: '🇮🇪' },

  // ── Poland ────────────────────────────────────────────────────────────────
  { name: 'Warsaw',         country: 'PL', flag: '🇵🇱' },
  { name: 'Kraków',         country: 'PL', flag: '🇵🇱' },
  { name: 'Gdańsk',         country: 'PL', flag: '🇵🇱' },
  { name: 'Wrocław',        country: 'PL', flag: '🇵🇱' },
  { name: 'Poznań',         country: 'PL', flag: '🇵🇱' },

  // ── Greece ────────────────────────────────────────────────────────────────
  { name: 'Athens',         country: 'GR', flag: '🇬🇷' },
  { name: 'Thessaloniki',   country: 'GR', flag: '🇬🇷' },

  // ── Czech Republic ────────────────────────────────────────────────────────
  { name: 'Prague',         country: 'CZ', flag: '🇨🇿' },
  { name: 'Brno',           country: 'CZ', flag: '🇨🇿' },

  // ── Luxembourg ────────────────────────────────────────────────────────────
  { name: 'Luxembourg City', country: 'LU', flag: '🇱🇺' },

  // ── Other Europe ──────────────────────────────────────────────────────────
  { name: 'Budapest',       country: 'HU', flag: '🇭🇺' },
  { name: 'Bucharest',      country: 'RO', flag: '🇷🇴' },
  { name: 'Sofia',          country: 'BG', flag: '🇧🇬' },
  { name: 'Zagreb',         country: 'HR', flag: '🇭🇷' },
  { name: 'Belgrade',       country: 'RS', flag: '🇷🇸' },
  { name: 'Ljubljana',      country: 'SI', flag: '🇸🇮' },
  { name: 'Tallinn',        country: 'EE', flag: '🇪🇪' },
  { name: 'Riga',           country: 'LV', flag: '🇱🇻' },
  { name: 'Vilnius',        country: 'LT', flag: '🇱🇹' },
  { name: 'Reykjavik',      country: 'IS', flag: '🇮🇸' },

  // ── United States ─────────────────────────────────────────────────────────
  { name: 'New York',       country: 'US', flag: '🇺🇸', popular: true },
  { name: 'Los Angeles',    country: 'US', flag: '🇺🇸' },
  { name: 'Chicago',        country: 'US', flag: '🇺🇸' },
  { name: 'Houston',        country: 'US', flag: '🇺🇸', popular: true },
  { name: 'Dallas',         country: 'US', flag: '🇺🇸', popular: true },
  { name: 'Minneapolis',    country: 'US', flag: '🇺🇸', popular: true },
  { name: 'Columbus',       country: 'US', flag: '🇺🇸', popular: true },
  { name: 'Washington DC',  country: 'US', flag: '🇺🇸', popular: true },
  { name: 'Phoenix',        country: 'US', flag: '🇺🇸' },
  { name: 'Philadelphia',   country: 'US', flag: '🇺🇸' },
  { name: 'San Antonio',    country: 'US', flag: '🇺🇸' },
  { name: 'San Diego',      country: 'US', flag: '🇺🇸' },
  { name: 'San Jose',       country: 'US', flag: '🇺🇸' },
  { name: 'Austin',         country: 'US', flag: '🇺🇸' },
  { name: 'Jacksonville',   country: 'US', flag: '🇺🇸' },
  { name: 'San Francisco',  country: 'US', flag: '🇺🇸' },
  { name: 'Columbus',       country: 'US', flag: '🇺🇸' },
  { name: 'Indianapolis',   country: 'US', flag: '🇺🇸' },
  { name: 'Seattle',        country: 'US', flag: '🇺🇸' },
  { name: 'Denver',         country: 'US', flag: '🇺🇸' },
  { name: 'Nashville',      country: 'US', flag: '🇺🇸' },
  { name: 'Oklahoma City',  country: 'US', flag: '🇺🇸' },
  { name: 'Boston',         country: 'US', flag: '🇺🇸' },
  { name: 'Las Vegas',      country: 'US', flag: '🇺🇸' },
  { name: 'Portland',       country: 'US', flag: '🇺🇸' },
  { name: 'Atlanta',        country: 'US', flag: '🇺🇸' },
  { name: 'Detroit',        country: 'US', flag: '🇺🇸' },
  { name: 'Memphis',        country: 'US', flag: '🇺🇸' },
  { name: 'Baltimore',      country: 'US', flag: '🇺🇸' },
  { name: 'Miami',          country: 'US', flag: '🇺🇸' },
  { name: 'Tampa',          country: 'US', flag: '🇺🇸' },
  { name: 'Charlotte',      country: 'US', flag: '🇺🇸' },
  { name: 'Kansas City',    country: 'US', flag: '🇺🇸' },
  { name: 'Sacramento',     country: 'US', flag: '🇺🇸' },
  { name: 'Raleigh',        country: 'US', flag: '🇺🇸' },
  { name: 'St. Louis',      country: 'US', flag: '🇺🇸' },
  { name: 'Pittsburgh',     country: 'US', flag: '🇺🇸' },
  { name: 'Cleveland',      country: 'US', flag: '🇺🇸' },

  // ── Canada ────────────────────────────────────────────────────────────────
  { name: 'Toronto',        country: 'CA', flag: '🇨🇦', popular: true },
  { name: 'Ottawa',         country: 'CA', flag: '🇨🇦', popular: true },
  { name: 'Montreal',       country: 'CA', flag: '🇨🇦', popular: true },
  { name: 'Vancouver',      country: 'CA', flag: '🇨🇦' },
  { name: 'Calgary',        country: 'CA', flag: '🇨🇦' },
  { name: 'Edmonton',       country: 'CA', flag: '🇨🇦' },
  { name: 'Winnipeg',       country: 'CA', flag: '🇨🇦' },
  { name: 'Quebec City',    country: 'CA', flag: '🇨🇦' },
  { name: 'Hamilton',       country: 'CA', flag: '🇨🇦' },
  { name: 'Kitchener',      country: 'CA', flag: '🇨🇦' },
  { name: 'London',         country: 'CA', flag: '🇨🇦' },
  { name: 'Halifax',        country: 'CA', flag: '🇨🇦' },
  { name: 'Victoria',       country: 'CA', flag: '🇨🇦' },

  // ── Sudan & East Africa ───────────────────────────────────────────────────
  { name: 'Khartoum',       country: 'SD', flag: '🇸🇩', popular: true },
  { name: 'Omdurman',       country: 'SD', flag: '🇸🇩' },
  { name: 'Port Sudan',     country: 'SD', flag: '🇸🇩' },
  { name: 'Wad Madani',     country: 'SD', flag: '🇸🇩' },
  { name: 'Kassala',        country: 'SD', flag: '🇸🇩' },
  { name: 'El Obeid',       country: 'SD', flag: '🇸🇩' },
  { name: 'Nairobi',        country: 'KE', flag: '🇰🇪' },
  { name: 'Mombasa',        country: 'KE', flag: '🇰🇪' },
  { name: 'Addis Ababa',    country: 'ET', flag: '🇪🇹' },
  { name: 'Kampala',        country: 'UG', flag: '🇺🇬' },
  { name: 'Dar es Salaam',  country: 'TZ', flag: '🇹🇿' },

  // ── Egypt ─────────────────────────────────────────────────────────────────
  { name: 'Cairo',          country: 'EG', flag: '🇪🇬', popular: true },
  { name: 'Alexandria',     country: 'EG', flag: '🇪🇬' },
  { name: 'Giza',           country: 'EG', flag: '🇪🇬' },

  // ── Middle East ───────────────────────────────────────────────────────────
  { name: 'Dubai',          country: 'AE', flag: '🇦🇪', popular: true },
  { name: 'Abu Dhabi',      country: 'AE', flag: '🇦🇪' },
  { name: 'Sharjah',        country: 'AE', flag: '🇦🇪' },
  { name: 'Riyadh',         country: 'SA', flag: '🇸🇦' },
  { name: 'Jeddah',         country: 'SA', flag: '🇸🇦' },
  { name: 'Mecca',          country: 'SA', flag: '🇸🇦' },
  { name: 'Medina',         country: 'SA', flag: '🇸🇦' },
  { name: 'Doha',           country: 'QA', flag: '🇶🇦' },
  { name: 'Kuwait City',    country: 'KW', flag: '🇰🇼' },
  { name: 'Manama',         country: 'BH', flag: '🇧🇭' },
  { name: 'Muscat',         country: 'OM', flag: '🇴🇲' },
  { name: 'Amman',          country: 'JO', flag: '🇯🇴' },
  { name: 'Beirut',         country: 'LB', flag: '🇱🇧' },
  { name: 'Baghdad',        country: 'IQ', flag: '🇮🇶' },
  { name: 'Istanbul',       country: 'TR', flag: '🇹🇷' },
  { name: 'Ankara',         country: 'TR', flag: '🇹🇷' },
  { name: 'Izmir',          country: 'TR', flag: '🇹🇷' },

  // ── Australia & New Zealand ───────────────────────────────────────────────
  { name: 'Sydney',         country: 'AU', flag: '🇦🇺' },
  { name: 'Melbourne',      country: 'AU', flag: '🇦🇺' },
  { name: 'Brisbane',       country: 'AU', flag: '🇦🇺' },
  { name: 'Perth',          country: 'AU', flag: '🇦🇺' },
  { name: 'Adelaide',       country: 'AU', flag: '🇦🇺' },
  { name: 'Auckland',       country: 'NZ', flag: '🇳🇿' },
  { name: 'Wellington',     country: 'NZ', flag: '🇳🇿' },

  // ── North Africa ──────────────────────────────────────────────────────────
  { name: 'Tripoli',        country: 'LY', flag: '🇱🇾' },
  { name: 'Tunis',          country: 'TN', flag: '🇹🇳' },
  { name: 'Algiers',        country: 'DZ', flag: '🇩🇿' },
  { name: 'Casablanca',     country: 'MA', flag: '🇲🇦' },
  { name: 'Rabat',          country: 'MA', flag: '🇲🇦' },

  // ── West Africa ───────────────────────────────────────────────────────────
  { name: 'Lagos',          country: 'NG', flag: '🇳🇬' },
  { name: 'Abuja',          country: 'NG', flag: '🇳🇬' },
  { name: 'Accra',          country: 'GH', flag: '🇬🇭' },
  { name: 'Dakar',          country: 'SN', flag: '🇸🇳' },

  // ── Southern Africa ───────────────────────────────────────────────────────
  { name: 'Johannesburg',   country: 'ZA', flag: '🇿🇦' },
  { name: 'Cape Town',      country: 'ZA', flag: '🇿🇦' },
  { name: 'Durban',         country: 'ZA', flag: '🇿🇦' },

  // ── South & Southeast Asia ────────────────────────────────────────────────
  { name: 'Mumbai',         country: 'IN', flag: '🇮🇳' },
  { name: 'Delhi',          country: 'IN', flag: '🇮🇳' },
  { name: 'Bangalore',      country: 'IN', flag: '🇮🇳' },
  { name: 'Karachi',        country: 'PK', flag: '🇵🇰' },
  { name: 'Lahore',         country: 'PK', flag: '🇵🇰' },
  { name: 'Islamabad',      country: 'PK', flag: '🇵🇰' },
  { name: 'Kuala Lumpur',   country: 'MY', flag: '🇲🇾' },
  { name: 'Singapore',      country: 'SG', flag: '🇸🇬' },
  { name: 'Jakarta',        country: 'ID', flag: '🇮🇩' },
  { name: 'Bangkok',        country: 'TH', flag: '🇹🇭' },
  { name: 'Dhaka',          country: 'BD', flag: '🇧🇩' },

  // ── East Asia ─────────────────────────────────────────────────────────────
  { name: 'Tokyo',          country: 'JP', flag: '🇯🇵' },
  { name: 'Seoul',          country: 'KR', flag: '🇰🇷' },
  { name: 'Beijing',        country: 'CN', flag: '🇨🇳' },
  { name: 'Shanghai',       country: 'CN', flag: '🇨🇳' },
  { name: 'Hong Kong',      country: 'HK', flag: '🇭🇰' },
];

// De-duplicated city names (some cities share names across countries)
// Popular cities for quick-access row
export const POPULAR_CITIES = WORLD_CITIES.filter(c => c.popular);

/** Return cities filtered by search term (case-insensitive, partial match) */
export function searchCities(term: string, limit = 40): WorldCity[] {
  if (!term.trim()) return POPULAR_CITIES.slice(0, limit);
  const lower = term.toLowerCase();
  return WORLD_CITIES.filter(c => c.name.toLowerCase().includes(lower)).slice(0, limit);
}
