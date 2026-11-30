/**
 * backend/services/tournamentRoadmapService.js
 *
 * Read-only aggregation service for the CFVD 3D Tree-Based Championship Roadmap.
 * Reuses existing Tournament, Team, Match, Innings models and tournamentEngine
 * without modifying any existing tournament or scoring logic.
 */

const db = require('../config/db');
const tournamentEngine = require('./tournamentEngine');

function buildTeamLookup(teamDocs = [], regDocs = []) {
  const map = {};
  teamDocs.forEach((t) => {
    const id = t.id || t.team_id;
    if (!id) return;
    map[id] = {
      id,
      name: t.name || t.team_name || id,
      short_name: t.short_name || '',
      logo_url: t.logo_url || t.team_logo || '',
      captain_name: t.captain_name || t.captain || ''
    };
  });
  regDocs.forEach((r) => {
    const id = r.id;
    if (!id) return;
    const prev = map[id] || {};
    map[id] = {
      id,
      name: prev.name || r.team_name || id,
      short_name: prev.short_name || r.short_name || '',
      logo_url: prev.logo_url || r.logo_url || '',
      captain_name: prev.captain_name || r.captain_name || ''
    };
  });
  return map;
}

function formatMatchNode(m, teamMap) {
  if (!m) return null;
  const teamAInfo = teamMap[m.team_a_id] || {};
  const teamBInfo = teamMap[m.team_b_id] || {};
  const winnerInfo = m.winner_id ? (teamMap[m.winner_id] || {}) : null;
  return {
    id: m.id,
    stage: m.stage || '',
    group_key: m.group_key || m.group_id || null,
    group_name: m.group_name || null,
    round_number: m.round_number || 1,
    bracket_type: m.bracket_type || 'LEAGUE',
    status: m.status || 'SCHEDULED',
    match_date: m.match_date || '',
    match_time: m.match_time || '',
    venue: m.venue || 'CFVD Ground',
    score_a: m.score_a || '',
    score_b: m.score_b || '',
    result_summary: m.result_summary || '',
    winner_id: m.winner_id || null,
    winner_name: winnerInfo ? (winnerInfo.name || m.winner_id) : null,
    teamA: {
      id: m.team_a_id || null,
      name: m.team_a_name || teamAInfo.name || 'TBD',
      logo_url: teamAInfo.logo_url || '',
      captain_name: teamAInfo.captain_name || ''
    },
    teamB: {
      id: m.team_b_id || null,
      name: m.team_b_name || teamBInfo.name || 'TBD',
      logo_url: teamBInfo.logo_url || '',
      captain_name: teamBInfo.captain_name || ''
    }
  };
}

function scoreMatchPriority(t) {
  const typeScore = t.tournament_type === 'GROUP_SUPER_LEAGUE' ? 4
    : t.tournament_type === 'GROUP_KNOCKOUT' ? 3
    : (t.tournament_type === 'LEAGUE_PLAYOFFS' || t.tournament_type === 'LEAGUE_KNOCKOUT') ? 2
    : 1;
  const statusScore = t.status === 'ACTIVE' ? 3 : t.status === 'COMPLETED' ? 2 : 1;
  return typeScore * 10 + statusScore;
}

async function getTournamentRoadmap(requestedTournamentId = null) {
  await db.initDb();

  const allTournaments = await db.models.Tournament.find({})
    .select('id name short_name tournament_type format season status start_date end_date venue teams format_config winner_id winner_name runner_up_id runner_up_name logo_url')
    .lean();

  const sortedTournaments = [...(allTournaments || [])].sort((a, b) => {
    const pDiff = scoreMatchPriority(b) - scoreMatchPriority(a);
    if (pDiff !== 0) return pDiff;
    return String(b.start_date || '').localeCompare(String(a.start_date || ''));
  });

  const tournamentList = sortedTournaments.map((t) => ({
    id: t.id,
    name: t.name,
    short_name: t.short_name || t.name,
    season: t.season || '2026',
    status: t.status || 'ACTIVE',
    tournament_type: t.tournament_type || 'LEAGUE'
  }));

  if (sortedTournaments.length === 0) {
    return {
      success: true,
      tournaments: [],
      tournament: null,
      groupStage: [],
      superLeague: [],
      semiFinals: [],
      grandFinal: null,
      trophy: { unlocked: false, title: 'CFVD DISTRICT CHAMPION 2026' }
    };
  }

  const tournament = (requestedTournamentId && sortedTournaments.find((t) => t.id === requestedTournamentId))
    || sortedTournaments[0];

  const [allMatches, approvedTeams, approvedRegs] = await Promise.all([
    db.models.Match.find({
      $or: [{ tournament_id: tournament.id }, { tournament_name: tournament.name }]
    }).sort({ fixture_seq: 1, round_number: 1, match_date: 1 }).lean(),
    db.models.Team.find({}).select('id team_id name team_name short_name logo_url team_logo captain_name captain status').lean(),
    db.models.TeamRegistration.find({ status: 'APPROVED' }).select('id team_name short_name logo_url captain_name').lean()
  ]);

  const teamMap = buildTeamLookup(approvedTeams, approvedRegs);

  const completedMatches = (allMatches || []).filter((m) => m.status === 'COMPLETED');
  const completedIds = completedMatches.map((m) => m.id);
  const inningsList = completedIds.length > 0
    ? await db.models.Innings.find({
        match_id: { $in: completedIds },
        $or: [{ is_completed: true }, { status: 'COMPLETED' }]
      }).lean()
    : [];

  const inningsByMatch = {};
  inningsList.forEach((inn) => {
    if (!inningsByMatch[inn.match_id]) inningsByMatch[inn.match_id] = [];
    inningsByMatch[inn.match_id].push(inn);
  });

  // ── STAGE 1: GROUP STAGE (Up to 6 groups, supports 40 & 48 team configs) ──
  const fmtCfg = tournament.format_config || {};
  let groupsSnapshot = Array.isArray(fmtCfg.groups_snapshot) ? fmtCfg.groups_snapshot : [];
  if (groupsSnapshot.length === 0 && Array.isArray(tournament.teams) && tournament.teams.length > 0) {
    const alloc = tournamentEngine.allocateGroups(tournament.teams, {
      ...fmtCfg,
      group_count: fmtCfg.group_count || (tournament.teams.length >= 40 ? 6 : Math.min(6, Math.max(2, Math.ceil(tournament.teams.length / 8))))
    });
    groupsSnapshot = alloc.groups || [];
  }

  // Fallback: if tournament has matches with group_key/stage GROUP_* or teams/registrations
  if (groupsSnapshot.length === 0) {
    const discovered = {};
    (allMatches || []).forEach((m) => {
      const gKey = m.group_key || (String(m.stage || '').startsWith('GROUP_') ? m.stage : null);
      if (!gKey) return;
      if (!discovered[gKey]) discovered[gKey] = new Set();
      if (m.team_a_id) discovered[gKey].add(m.team_a_id);
      if (m.team_b_id) discovered[gKey].add(m.team_b_id);
    });
    const keys = Object.keys(discovered).sort();
    if (keys.length > 0) {
      groupsSnapshot = keys.map((k) => ({
        key: k,
        name: k.replace('_', ' '),
        teams: Array.from(discovered[k])
      }));
    } else {
      const matchTeamIds = new Set(Array.isArray(tournament.teams) ? tournament.teams : []);
      (allMatches || []).forEach((m) => {
        if (m.team_a_id) matchTeamIds.add(m.team_a_id);
        if (m.team_b_id) matchTeamIds.add(m.team_b_id);
      });
      const fallbackTeams = Array.from(matchTeamIds);
      if (fallbackTeams.length > 0) {
        const alloc = tournamentEngine.allocateGroups(fallbackTeams, {
          ...fmtCfg,
          group_count: fmtCfg.group_count || (fallbackTeams.length >= 16 ? 4 : Math.min(2, Math.max(1, Math.floor(fallbackTeams.length / 4))))
        });
        groupsSnapshot = alloc.groups && alloc.groups.length > 0
          ? alloc.groups
          : [{ key: 'GROUP_A', name: 'Group A', teams: fallbackTeams }];
      }
    }
  }

  const groupsTableMap = {};
  const stage1Groups = groupsSnapshot.slice(0, 6).map((grp, idx) => {
    const gKey = grp.key || `GROUP_${String.fromCharCode(65 + idx)}`;
    const gName = grp.name || `Group ${String.fromCharCode(65 + idx)}`;
    const grpTeams = (grp.teams || []).map((tid) => ({
      id: tid,
      name: (teamMap[tid] && teamMap[tid].name) || tid
    }));
    const grpAllMatches = (allMatches || []).filter(
      (m) => m.group_key === gKey || m.group_id === gKey || m.stage === gKey
    );
    const grpCompleted = grpAllMatches.filter((m) => m.status === 'COMPLETED');
    const standings = tournamentEngine.computeStandings(grpTeams, grpCompleted, inningsByMatch, tournament, {
      manualTieResolution: fmtCfg.manual_groups_tie_resolution || {}
    });
    groupsTableMap[gKey] = standings;
    const qualifiersCount = Number(fmtCfg.qualifiers_per_group || 2);
    const hasPlayed = grpCompleted.length > 0;

    return {
      key: gKey,
      name: gName,
      teams: standings.map((row, rIdx) => {
        const info = teamMap[row.team_id] || {};
        return {
          team_id: row.team_id,
          team_name: row.team_name || info.name || row.team_id,
          logo_url: info.logo_url || '',
          captain_name: info.captain_name || '',
          played: row.played || 0,
          won: row.won || 0,
          lost: row.lost || 0,
          points: row.points || 0,
          nrr: Number(row.nrr || 0),
          qualified: hasPlayed && rIdx < qualifiersCount
        };
      }),
      matches: grpAllMatches.map((m) => formatMatchNode(m, teamMap))
    };
  });

  // ── STAGE 2: SUPER LEAGUE (4 Branches: Super Group A, B, C, D) ──
  const superLabels = ['SUPER_GROUP_A', 'SUPER_GROUP_B', 'SUPER_GROUP_C', 'SUPER_GROUP_D'];
  const superSourceMap = stage1Groups.length === 5
    ? [
        ['GROUP_A', 'GROUP_B'],
        ['GROUP_B', 'GROUP_C'],
        ['GROUP_C', 'GROUP_D'],
        ['GROUP_D', 'GROUP_E']
      ]
    : [
        ['GROUP_A', 'GROUP_B'],
        ['GROUP_B', 'GROUP_C'],
        ['GROUP_D', 'GROUP_E'],
        ['GROUP_E', 'GROUP_F']
      ];

  const stage2SuperLeague = superLabels.map((sKey, sIdx) => {
    const sName = `Super Group ${String.fromCharCode(65 + sIdx)}`;
    const sMatches = (allMatches || []).filter((m) => {
      const st = String(m.stage || '').toUpperCase();
      const gk = String(m.group_key || '').toUpperCase();
      return st === sKey || gk === sKey || st === `SUPER_${String.fromCharCode(65 + sIdx)}`;
    });

    const teamIdsSet = new Set();
    sMatches.forEach((m) => {
      if (m.team_a_id) teamIdsSet.add(m.team_a_id);
      if (m.team_b_id) teamIdsSet.add(m.team_b_id);
    });

    const sCompleted = sMatches.filter((m) => m.status === 'COMPLETED');
    const sTeams = Array.from(teamIdsSet).map((tid) => ({
      id: tid,
      name: (teamMap[tid] && teamMap[tid].name) || tid
    }));
    const sStandings = sTeams.length > 0
      ? tournamentEngine.computeStandings(sTeams, sCompleted, inningsByMatch, tournament)
      : [];

    const allDone = sMatches.length > 0 && sMatches.every((m) => m.status === 'COMPLETED');
    const topRow = allDone && sStandings.length > 0 ? sStandings[0] : null;
    const winnerTeam = topRow ? {
      id: topRow.team_id,
      name: topRow.team_name || (teamMap[topRow.team_id]?.name) || topRow.team_id,
      logo_url: teamMap[topRow.team_id]?.logo_url || ''
    } : null;

    return {
      key: sKey,
      name: sName,
      sourceGroups: superSourceMap[sIdx],
      standings: sStandings.map((row, rIdx) => {
        const info = teamMap[row.team_id] || {};
        return {
          team_id: row.team_id,
          team_name: row.team_name || info.name || row.team_id,
          logo_url: info.logo_url || '',
          played: row.played || 0,
          won: row.won || 0,
          lost: row.lost || 0,
          points: row.points || 0,
          nrr: Number(row.nrr || 0),
          isWinner: Boolean(allDone && rIdx === 0)
        };
      }),
      matches: sMatches.map((m) => formatMatchNode(m, teamMap)),
      winner: winnerTeam
    };
  });

  // ── STAGE 3: SEMI-FINALS (2 Knockout Match Cards) ──
  const sfMatches = (allMatches || []).filter((m) => {
    const st = String(m.stage || '').toUpperCase();
    const bt = String(m.bracket_type || '').toUpperCase();
    return st.includes('SEMI') || bt === 'PLAYOFF_Q1' || bt === 'PLAYOFF_Q2' || st === 'KO-SF';
  });

  const semiFinals = [0, 1].map((idx) => {
    const m = sfMatches[idx];
    if (m) {
      return {
        label: `SEMI-FINAL ${idx + 1}`,
        ...formatMatchNode(m, teamMap)
      };
    }
    const leftBranch = stage2SuperLeague[idx * 2];
    const rightBranch = stage2SuperLeague[idx * 2 + 1];
    return {
      id: null,
      label: `SEMI-FINAL ${idx + 1}`,
      status: 'UPCOMING',
      match_date: '',
      match_time: '',
      venue: tournament.venue || 'CFVD Stadium',
      score_a: '',
      score_b: '',
      result_summary: 'Awaiting Super League Winners',
      winner_id: null,
      winner_name: null,
      teamA: leftBranch?.winner || { id: null, name: `${leftBranch?.name || 'Super Group'} Winner`, logo_url: '' },
      teamB: rightBranch?.winner || { id: null, name: `${rightBranch?.name || 'Super Group'} Winner`, logo_url: '' }
    };
  });

  // ── STAGE 4: GRAND FINAL ──
  const finalMatch = (allMatches || []).find((m) => {
    const st = String(m.stage || '').toUpperCase();
    const bt = String(m.bracket_type || '').toUpperCase();
    return st === 'FINAL' || st === 'GRAND_FINAL' || bt === 'GRAND_FINAL';
  });

  const grandFinal = finalMatch
    ? {
        label: 'GRAND FINAL',
        ...formatMatchNode(finalMatch, teamMap)
      }
    : {
        id: null,
        label: 'GRAND FINAL',
        status: 'UPCOMING',
        match_date: tournament.end_date || '',
        match_time: '',
        venue: tournament.venue || 'Kamarajar District Stadium',
        score_a: '',
        score_b: '',
        result_summary: 'Awaiting Semi-Final Winners',
        winner_id: null,
        winner_name: null,
        teamA: semiFinals[0]?.winner_id
          ? { id: semiFinals[0].winner_id, name: semiFinals[0].winner_name, logo_url: teamMap[semiFinals[0].winner_id]?.logo_url || '', captain_name: teamMap[semiFinals[0].winner_id]?.captain_name || '' }
          : { id: null, name: 'Semi-Final 1 Winner', logo_url: '', captain_name: '' },
        teamB: semiFinals[1]?.winner_id
          ? { id: semiFinals[1].winner_id, name: semiFinals[1].winner_name, logo_url: teamMap[semiFinals[1].winner_id]?.logo_url || '', captain_name: teamMap[semiFinals[1].winner_id]?.captain_name || '' }
          : { id: null, name: 'Semi-Final 2 Winner', logo_url: '', captain_name: '' }
      };

  // ── STAGE 5: CHAMPION TROPHY (Only unlocked when official final is COMPLETED) ──
  const isFinalCompleted = Boolean(finalMatch && finalMatch.status === 'COMPLETED' && (finalMatch.winner_id || tournament.winner_id));
  const champId = isFinalCompleted ? (finalMatch.winner_id || tournament.winner_id) : null;
  const champInfo = champId ? (teamMap[champId] || {}) : {};
  const runnerId = isFinalCompleted
    ? (finalMatch.team_a_id === champId ? finalMatch.team_b_id : finalMatch.team_a_id)
    : null;
  const runnerInfo = runnerId ? (teamMap[runnerId] || {}) : {};
  const winningScore = isFinalCompleted
    ? (finalMatch.team_a_id === champId ? finalMatch.score_a : finalMatch.score_b) || ''
    : '';

  const trophy = {
    unlocked: isFinalCompleted,
    title: `CFVD DISTRICT CHAMPION ${tournament.season || '2026'}`,
    champion: isFinalCompleted
      ? {
          id: champId,
          name: champInfo.name || tournament.winner_name || 'Champion',
          logo_url: champInfo.logo_url || '',
          captain_name: champInfo.captain_name || '',
          winning_score: winningScore
        }
      : null,
    runnerUp: isFinalCompleted
      ? {
          id: runnerId,
          name: runnerInfo.name || tournament.runner_up_name || 'Runner-Up',
          logo_url: runnerInfo.logo_url || ''
        }
      : null,
    finalResult: isFinalCompleted ? (finalMatch.result_summary || 'Official Champion Crowned') : 'Awaiting Grand Final Completion'
  };

  return {
    success: true,
    tournaments: tournamentList,
    tournament: {
      id: tournament.id,
      name: tournament.name,
      short_name: tournament.short_name || tournament.name,
      season: tournament.season || '2026',
      status: tournament.status || 'ACTIVE',
      tournament_type: tournament.tournament_type || 'LEAGUE',
      venue: tournament.venue || 'CFVD Stadium'
    },
    groupStage: stage1Groups,
    superLeague: stage2SuperLeague,
    semiFinals,
    grandFinal,
    trophy
  };
}

module.exports = { getTournamentRoadmap };
