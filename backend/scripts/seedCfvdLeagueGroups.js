/**
 * backend/scripts/seedCfvdLeagueGroups.js
 * Seeds the official CFVD League Match Group Details (41 Teams across Groups A-E)
 * into MongoDB so the Championship Tree Roadmap displays the real district teams.
 */

const db = require('../config/db');

const CFVD_GROUPS = [
  {
    key: 'GROUP_A',
    name: 'Group A',
    teams: [
      { id: 'CFVD-A1', name: 'Ramco, Rajapalayam', short_name: 'RAM', taluk: 'Rajapalayam' },
      { id: 'CFVD-A2', name: 'AJ Sports, Alankulam', short_name: 'AJS', taluk: 'Alankulam' },
      { id: 'CFVD-A3', name: 'Liberty, Sivakasi', short_name: 'LIB', taluk: 'Sivakasi' },
      { id: 'CFVD-A4', name: 'ISCC, Alankulam', short_name: 'ISC', taluk: 'Alankulam' },
      { id: 'CFVD-A5', name: 'Black Squad, Sivakasi', short_name: 'BSQ', taluk: 'Sivakasi' },
      { id: 'CFVD-A6', name: 'Jasmine, Sattur', short_name: 'JAS', taluk: 'Sattur' },
      { id: 'CFVD-A7', name: 'AAA Engg College, Virudhunagar', short_name: 'AAA', taluk: 'Virudhunagar' },
      { id: 'CFVD-A8', name: 'Raising Star, Virudhunagar', short_name: 'RST', taluk: 'Virudhunagar' }
    ]
  },
  {
    key: 'GROUP_B',
    name: 'Group B',
    teams: [
      { id: 'CFVD-B1', name: 'Bharath, Rajapalayam', short_name: 'BHR', taluk: 'Rajapalayam' },
      { id: 'CFVD-B2', name: 'Drona Star, Alankulam', short_name: 'DRN', taluk: 'Alankulam' },
      { id: 'CFVD-B3', name: 'Sree Academy, Krishnankoil', short_name: 'SAC', taluk: 'Krishnankoil' },
      { id: 'CFVD-B4', name: 'Amateur, Sivakasi', short_name: 'AMT', taluk: 'Sivakasi' },
      { id: 'CFVD-B5', name: 'Miraculous, Sattur', short_name: 'MIR', taluk: 'Sattur' },
      { id: 'CFVD-B6', name: 'TKN, Aruppukottai', short_name: 'TKN', taluk: 'Aruppukottai' },
      { id: 'CFVD-B7', name: 'Sasinagar Strikers, Sivakasi', short_name: 'SNS', taluk: 'Sivakasi' },
      { id: 'CFVD-B8', name: 'GOVT Medical, Virudhunagar', short_name: 'GMV', taluk: 'Virudhunagar' }
    ]
  },
  {
    key: 'GROUP_C',
    name: 'Group C',
    teams: [
      { id: 'CFVD-C1', name: 'Gladiators, Rajapalayam', short_name: 'GLD', taluk: 'Rajapalayam' },
      { id: 'CFVD-C2', name: 'Maveeran, Srivilliputtur', short_name: 'MAV', taluk: 'Srivilliputtur' },
      { id: 'CFVD-C3', name: 'Kalasalingam College, Krishnankoil', short_name: 'KLC', taluk: 'Krishnankoil' },
      { id: 'CFVD-C4', name: 'JC Royals, Sivakasi', short_name: 'JCR', taluk: 'Sivakasi' },
      { id: 'CFVD-C5', name: 'Classic, Sivakasi', short_name: 'CLS', taluk: 'Sivakasi' },
      { id: 'CFVD-C6', name: 'Yazhini, Sattur', short_name: 'YAZ', taluk: 'Sattur' },
      { id: 'CFVD-C7', name: 'War Horses, Virudhunagar', short_name: 'WAR', taluk: 'Virudhunagar' },
      { id: 'CFVD-C8', name: 'Duckout Star, Virudhunagar', short_name: 'DCK', taluk: 'Virudhunagar' }
    ]
  },
  {
    key: 'GROUP_D',
    name: 'Group D',
    teams: [
      { id: 'CFVD-D1', name: 'Tamilthai, Rajapalayam', short_name: 'TMT', taluk: 'Rajapalayam' },
      { id: 'CFVD-D2', name: 'Redrose, Srivilliputtur', short_name: 'RDR', taluk: 'Srivilliputtur' },
      { id: 'CFVD-D3', name: 'Kalasalingam University, Krishnankoil', short_name: 'KLU', taluk: 'Krishnankoil' },
      { id: 'CFVD-D4', name: 'Nature, Sivakasi', short_name: 'NAT', taluk: 'Sivakasi' },
      { id: 'CFVD-D5', name: 'Shooters, Sivakasi', short_name: 'SHT', taluk: 'Sivakasi' },
      { id: 'CFVD-D6', name: 'Ramco Cements, Sattur', short_name: 'RCS', taluk: 'Sattur' },
      { id: 'CFVD-D7', name: 'Gyant Boys, Virudhunagar', short_name: 'GYB', taluk: 'Virudhunagar' },
      { id: 'CFVD-D8', name: 'Mepco Engg College, Sivakasi', short_name: 'MEP', taluk: 'Sivakasi' }
    ]
  },
  {
    key: 'GROUP_E',
    name: 'Group E',
    teams: [
      { id: 'CFVD-E1', name: 'Good Power, Rajapalayam', short_name: 'GPW', taluk: 'Rajapalayam' },
      { id: 'CFVD-E2', name: 'Srivi Town, Srivilliputtur', short_name: 'SRT', taluk: 'Srivilliputtur' },
      { id: 'CFVD-E3', name: 'KKS, Senthattiyapuram', short_name: 'KKS', taluk: 'Senthattiyapuram' },
      { id: 'CFVD-E4', name: 'ANJA College, Sivakasi', short_name: 'ANJ', taluk: 'Sivakasi' },
      { id: 'CFVD-E5', name: 'AGS, Sivakasi', short_name: 'AGS', taluk: 'Sivakasi' },
      { id: 'CFVD-E6', name: '11 Horses, Sattur', short_name: '11H', taluk: 'Sattur' },
      { id: 'CFVD-E7', name: 'Leo Sports, Virudhunagar', short_name: 'LEO', taluk: 'Virudhunagar' },
      { id: 'CFVD-E8', name: 'Poonga, Sattur', short_name: 'PNG', taluk: 'Sattur' },
      { id: 'CFVD-E9', name: 'Miraculous Kings, Rajapalayam', short_name: 'MKG', taluk: 'Rajapalayam' }
    ]
  }
];

async function runSeed() {
  await db.initDb();

  const allTeamIds = [];
  const groupsSnapshot = [];

  for (const grp of CFVD_GROUPS) {
    const grpTeamIds = [];
    for (const tm of grp.teams) {
      await db.models.Team.updateOne(
        { id: tm.id },
        {
          $set: {
            id: tm.id,
            name: tm.name,
            team_name: tm.name,
            short_name: tm.short_name,
            taluk: tm.taluk,
            district: 'Virudhunagar',
            status: 'APPROVED'
          }
        },
        { upsert: true }
      );
      allTeamIds.push(tm.id);
      grpTeamIds.push(tm.id);
    }
    groupsSnapshot.push({
      key: grp.key,
      name: grp.name,
      teams: grpTeamIds
    });
  }

  await db.models.Tournament.updateOne(
    { id: 'T-2026-CFVD-LEAGUE' },
    {
      $set: {
        id: 'T-2026-CFVD-LEAGUE',
        name: 'CFVD District League 2026',
        short_name: 'CFVD League 2026',
        tournament_type: 'GROUP_SUPER_LEAGUE',
        format: 'T20',
        season: '2026',
        status: 'ACTIVE',
        start_date: '2026-05-01',
        end_date: '2026-06-30',
        venue: 'CFVD District Grounds',
        teams: allTeamIds,
        format_config: {
          group_count: 5,
          qualifiers_per_group: 2,
          groups_snapshot: groupsSnapshot,
          super_league_enabled: true,
          knockout_stages: ['SEMI_FINAL', 'FINAL']
        }
      }
    },
    { upsert: true }
  );

  console.log(`Seeded ${allTeamIds.length} CFVD teams across ${groupsSnapshot.length} groups into T-2026-CFVD-LEAGUE.`);
  process.exit(0);
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
