/**
 * backend/utils/defaultInfrastructure.js
 * Default TNCA-style Infrastructure & Facilities items for Cricket Federation of Virudhunagar District (CFVD)
 */

const INFRASTRUCTURE_CATEGORIES = [
  'Stadiums & Major Grounds',
  'Training & Academies',
  'Club Houses & Pavilions',
  'Upcoming Complexes'
];

const DEFAULT_INFRASTRUCTURE_ITEMS = [
  {
    id: 'INFRA-DSC-VNR',
    category: 'Stadiums & Major Grounds',
    name: 'District Sports Complex (DSC) Stadium',
    location: 'Collectorate Road, Virudhunagar – 626002',
    capacity: '5,000+ Spectators',
    pitchType: 'Turf Wickets (4 Main + 6 Practice)',
    floodlights: true,
    facilities: ['Turf Wickets', 'Practice Nets', 'Pavilion & Media Box', 'Digital Scorer Box', 'Dressing Rooms', 'Floodlights'],
    description: 'Primary district championship stadium hosting senior division finals, inter-district fixtures, and official TNCA selection trials.',
    imageUrl: '',
    isActive: true
  },
  {
    id: 'INFRA-RAMCO-TURF',
    category: 'Stadiums & Major Grounds',
    name: 'Ramco Cements Turf Ground',
    location: 'Rajapalayam / Virudhunagar District',
    capacity: '2,500+ Spectators',
    pitchType: 'Center Turf Wickets',
    floodlights: false,
    facilities: ['Center Turf', 'Practice Nets', 'Player Pavilion', 'Sightscreens', 'Parking'],
    description: 'Premier turf-wicket venue hosting multi-day league matches, knockout championships, and age-category district tournaments.',
    imageUrl: '',
    isActive: true
  },
  {
    id: 'INFRA-MEPCO-SVK',
    category: 'Stadiums & Major Grounds',
    name: 'Mepco Schlenk Engineering College Ground',
    location: 'Mepco Nagar, Sivakasi',
    capacity: '2,000+ Spectators',
    pitchType: 'Turf & Matting Wickets',
    floodlights: false,
    facilities: ['Collegiate Oval', 'Practice Nets', 'Dressing Rooms', 'First Aid', 'Parking'],
    description: 'Well-maintained collegiate cricket ground supporting university, U-19, and district league fixtures throughout the season.',
    imageUrl: '',
    isActive: true
  },
  {
    id: 'INFRA-PACR-AAA',
    category: 'Training & Academies',
    name: 'CFVD High-Performance & Taluk Coaching Nets',
    location: 'Virudhunagar, Sivakasi & Rajapalayam Hubs',
    capacity: '18+ Practice Pitches',
    pitchType: 'Turf, Astro-Turf & Cement Nets',
    floodlights: true,
    facilities: ['Bowling Machines', 'Video Analysis', 'Fitness & Conditioning', 'Turf Practice Strips', 'Floodlit Nets'],
    description: 'Dedicated district coaching and high-performance training hubs for U-14, U-16, U-19, U-23, and Women’s squads under certified coaches.',
    imageUrl: '',
    isActive: true
  },
  {
    id: 'INFRA-CFVD-CLUBHOUSE',
    category: 'Club Houses & Pavilions',
    name: 'CFVD Secretariat & Match Officials Pavilion',
    location: 'District Sports Complex, Virudhunagar',
    capacity: 'Officials & 100+ Delegates',
    pitchType: 'Administrative & Match Control',
    floodlights: true,
    facilities: ['Umpires & Scorers Lounge', 'Live Match Control Room', 'Conference Hall', 'Player Registration Desk'],
    description: 'Central administrative hub for match-day officiating, digital scoring coordination, umpire briefings, and committee meetings.',
    imageUrl: '',
    isActive: true
  },
  {
    id: 'INFRA-COMPLEX-EXP',
    category: 'Upcoming Complexes',
    name: 'CFVD Multi-Ground Regional Cricket Complex',
    location: 'Virudhunagar District Hub',
    capacity: 'Multi-Ground Complex (2+ Grounds)',
    pitchType: 'Proposed Turf & Day/Night Floodlit Oval',
    floodlights: true,
    facilities: ['Dual Cricket Grounds', 'Player Dormitory', 'Gymnasium', 'Cafeteria', 'Broadcast Tower'],
    description: 'Planned district-owned cricket complex modelled on modern regional hubs to expand men’s, women’s, and junior tournament capacity.',
    imageUrl: '',
    isActive: true
  }
];

function normalizeInfrastructureItem(raw, fallbackId) {
  const facilities = Array.isArray(raw?.facilities)
    ? raw.facilities.map((f) => String(f || '').trim()).filter(Boolean)
    : typeof raw?.facilities === 'string'
      ? raw.facilities.split(',').map((f) => f.trim()).filter(Boolean)
      : [];

  const images = Array.isArray(raw?.images)
    ? raw.images.map((u) => String(u || '').trim()).filter(Boolean)
    : typeof raw?.images === 'string'
      ? raw.images.split(/[\n,]+/).map((u) => u.trim()).filter(Boolean)
      : [];
  const primaryImage = String(raw?.imageUrl || images[0] || '').trim();
  const normalizedImages = images.length > 0 ? images : (primaryImage ? [primaryImage] : []);

  return {
    id: String(raw?.id || fallbackId || `INFRA-${Date.now()}`).trim(),
    category: INFRASTRUCTURE_CATEGORIES.includes(raw?.category)
      ? raw.category
      : String(raw?.category || 'Stadiums & Major Grounds').trim() || 'Stadiums & Major Grounds',
    name: String(raw?.name || '').trim(),
    location: String(raw?.location || 'Virudhunagar District').trim(),
    capacity: String(raw?.capacity || '').trim(),
    pitchType: String(raw?.pitchType || '').trim(),
    floodlights: Boolean(raw?.floodlights),
    facilities,
    description: String(raw?.description || '').trim(),
    imageUrl: primaryImage,
    images: normalizedImages,
    isActive: raw?.isActive !== false
  };
}

function parseInfrastructureRecord(record) {
  if (record?.description) {
    try {
      const parsed = JSON.parse(record.description);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item, idx) => normalizeInfrastructureItem(item, `INFRA-${idx + 1}`))
          .filter((item) => item.name);
      }
      if (Array.isArray(parsed?.items)) {
        return parsed.items
          .map((item, idx) => normalizeInfrastructureItem(item, `INFRA-${idx + 1}`))
          .filter((item) => item.name);
      }
    } catch (_e) {}
  }
  return DEFAULT_INFRASTRUCTURE_ITEMS.map((item) => ({ ...item }));
}

module.exports = {
  INFRASTRUCTURE_CATEGORIES,
  DEFAULT_INFRASTRUCTURE_ITEMS,
  normalizeInfrastructureItem,
  parseInfrastructureRecord
};
