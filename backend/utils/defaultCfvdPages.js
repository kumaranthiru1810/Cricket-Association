/**
 * backend/utils/defaultCfvdPages.js
 * Default dynamic content for CFVD nav pages: About, Our Story, Office Bearers, Apex Council
 */

const DEFAULT_CFVD_PAGES = {
  about: {
    kicker: 'CFVD • OFFICIAL DISTRICT BODY',
    title: 'About CFVD',
    subtitle:
      'Cricket Federation of Virudhunagar District — governing, developing, and promoting competitive cricket across all taluks.',
    overviewTitle: 'Who We Are',
    overviewText:
      'The Cricket Federation of Virudhunagar District (CFVD) is the official district-level cricket governing body affiliated with the Tamil Nadu Cricket Association (TNCA). We oversee district leagues, inter-club tournaments, age-category championships (U-14, U-16, U-19, U-23, Senior Men & Women), and certified match officiating across Virudhunagar district.',
    imageUrl: '',
    cards: [
      {
        badge: 'MISSION',
        title: 'Grassroots to State Level',
        body: 'Identify, nurture, and provide structured competitive pathways for cricketers across Virudhunagar, Sivakasi, Rajapalayam, Srivilliputhur, Sattur, Aruppukottai, Kariapatti, Tiruchuli, and Vembakottai.',
        imageUrl: ''
      },
      {
        badge: 'GOVERNANCE',
        title: 'Transparent Digital Operations',
        body: 'Unified digital player registration, verified club affiliation, live ball-by-ball scoring, and fair-play MCC Laws enforcement by accredited umpires and scorers.',
        imageUrl: ''
      },
      {
        badge: 'VISION',
        title: 'Excellence & Sportsmanship',
        body: 'Build world-class turf facilities, coaching academies, and competitive league calendars that elevate district talent to TNCA and national representation.',
        imageUrl: ''
      }
    ]
  },
  ourStory: {
    kicker: 'CFVD • HERITAGE & JOURNEY',
    title: 'Our Story',
    subtitle:
      'From passionate local club tournaments to a fully digitized, TNCA-affiliated district cricket federation.',
    overviewTitle: 'Our Journey',
    overviewText:
      'Virudhunagar District has long been home to passionate cricketers, historic school rivalries, and dedicated club administrators. CFVD was formed with a clear purpose: to ensure every talented player—whether from a major town or a rural taluk—receives fair selection, quality turf exposure, and recognized official match records.',
    imageUrl: '',
    milestones: [
      {
        era: 'FOUNDATION',
        title: 'Uniting District Cricket Clubs',
        description:
          'Established to bring together clubs, colleges, and rural taluk teams across Virudhunagar District under a single transparent cricketing framework.',
        imageUrl: ''
      },
      {
        era: 'AFFILIATION & GROWTH',
        title: 'TNCA League & Age-Group Pathways',
        description:
          'Expanded structured district divisions and annual U-14, U-16, U-19, U-23, and Senior selection trials, giving young players direct pathways to state-level cricket.',
        imageUrl: ''
      },
      {
        era: 'INFRASTRUCTURE',
        title: 'Turf Wickets & Modern Grounds',
        description:
          'Partnered with educational institutions, industrial turf grounds, and the District Sports Complex to host multi-day and limited-overs championships.',
        imageUrl: ''
      },
      {
        era: 'DIGITAL ERA',
        title: 'CFVD Live Scoring & Portal',
        description:
          'Launched the integrated CFVD web and mobile platform for online player/team registration, live match centre scorecards, and real-time district player statistics.',
        imageUrl: ''
      }
    ]
  },
  officeBearers: {
    kicker: 'CFVD / OFFICE BEARERS',
    title: 'OFFICE BEARERS',
    subtitle:
      'Elected administrators and tournament coordinators guiding district cricket operations across Virudhunagar.',
    members: [
      {
        name: 'P. Mohanraj',
        designation: 'SECRETARY',
        photoUrl: ''
      },
      {
        name: 'D. Saravanamuthu',
        designation: 'ASSISTANT SECRETARY & TOURNAMENT COORDINATOR',
        photoUrl: ''
      },
      {
        name: 'R. Sankar',
        designation: 'JOINT SECRETARY & MEDIA COORDINATOR',
        photoUrl: ''
      },
      {
        name: 'S. Kabirthasan',
        designation: 'UMPIRE & SCORER COORDINATOR',
        photoUrl: ''
      },
      {
        name: 'M. Suresh',
        designation: 'REGISTRATION COORDINATOR',
        photoUrl: ''
      },
      {
        name: 'M. Manikannan',
        designation: 'MEDIA COORDINATOR',
        photoUrl: ''
      }
    ]
  },
  apexCouncil: {
    kicker: 'CFVD • GOVERNING BODY',
    title: 'Apex Council',
    subtitle:
      'The principal decision-making council responsible for cricket governance, ethics, and strategic growth in Virudhunagar District.',
    overviewTitle: 'Mandate of the Apex Council',
    overviewText:
      'The CFVD Apex Council serves as the supreme executive committee overseeing the administration, constitutional compliance, and long-term development of cricket within the district. It meets periodically to approve seasonal calendars, ratify committee appointments, and safeguard the integrity of the game.',
    imageUrl: '',
    members: [],
    pillars: [
      {
        tag: 'EXECUTIVE',
        title: 'District Policy & Governance',
        body: 'Formulates annual tournament rules, player eligibility guidelines, disciplinary codes, and affiliation standards in alignment with TNCA.'
      },
      {
        tag: 'SELECTION',
        title: 'Selection & Talent Committees',
        body: 'Appoints independent district selection panels for U-14, U-16, U-19, U-23, and Senior squads based on verified match performance.'
      },
      {
        tag: 'OFFICIATING',
        title: 'Umpires & Scorers Board',
        body: 'Monitors accreditation, panel grading, and match-day assignments for certified district umpires and official digital scorers.'
      },
      {
        tag: 'FINANCE & AUDIT',
        title: 'Transparency & Compliance',
        body: 'Ensures accountable budgeting, venue maintenance grants, and transparent reporting across all affiliated clubs and taluk units.'
      }
    ]
  }
};

function mergeCfvdPages(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    about: {
      ...DEFAULT_CFVD_PAGES.about,
      ...(src.about || {}),
      cards: Array.isArray(src.about?.cards) ? src.about.cards : DEFAULT_CFVD_PAGES.about.cards
    },
    ourStory: {
      ...DEFAULT_CFVD_PAGES.ourStory,
      ...(src.ourStory || {}),
      milestones: Array.isArray(src.ourStory?.milestones)
        ? src.ourStory.milestones
        : DEFAULT_CFVD_PAGES.ourStory.milestones
    },
    officeBearers: {
      ...DEFAULT_CFVD_PAGES.officeBearers,
      ...(src.officeBearers || {}),
      members: Array.isArray(src.officeBearers?.members)
        ? src.officeBearers.members
        : DEFAULT_CFVD_PAGES.officeBearers.members
    },
    apexCouncil: {
      ...DEFAULT_CFVD_PAGES.apexCouncil,
      ...(src.apexCouncil || {}),
      members: Array.isArray(src.apexCouncil?.members)
        ? src.apexCouncil.members
        : DEFAULT_CFVD_PAGES.apexCouncil.members,
      pillars: Array.isArray(src.apexCouncil?.pillars)
        ? src.apexCouncil.pillars
        : DEFAULT_CFVD_PAGES.apexCouncil.pillars
    }
  };
}

function parseCfvdPagesRecord(record) {
  if (record?.description) {
    try {
      const parsed = JSON.parse(record.description);
      return mergeCfvdPages(parsed);
    } catch (_e) {}
  }
  return mergeCfvdPages({});
}

module.exports = {
  DEFAULT_CFVD_PAGES,
  mergeCfvdPages,
  parseCfvdPagesRecord
};
