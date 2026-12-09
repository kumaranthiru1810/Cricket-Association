/**
 * services/scorerService.js
 * Scorer Dashboard, Assigned Matches, Live State, Scorecard & AI Fielding Commentary
 * Pure MongoDB Implementation using Mongoose Models
 */

const db = require('../config/db');
const { getTodayKolkata } = require('../utils/dateTimeValidation');

class ScorerService {
  /**
   * Helper to resolve all teams from Team and TeamRegistration
   */
  async getTeamMap() {
    await db.initDb();
    const [teams, teamRegs] = await Promise.all([
      db.models.Team.find({}).lean(),
      db.models.TeamRegistration.find({}).lean()
    ]);
    const teamMap = {};
    (teams || []).forEach(t => {
      const img = t.logo || t.photo || t.image_path || null;
      const enriched = { ...t, logo: t.logo || img, photo: t.photo || img, image_path: t.image_path || img };
      if (t.id) teamMap[t.id] = enriched;
      if (t.team_id) teamMap[t.team_id] = enriched;
      if (t.name) {
        teamMap[t.name] = enriched;
        teamMap[t.name.toLowerCase().trim()] = enriched;
      }
    });
    (teamRegs || []).forEach(tr => {
      const existing = teamMap[tr.id] || (tr.team_name ? teamMap[tr.team_name.toLowerCase().trim()] : null);
      const img = tr.logo || tr.photo || tr.image_path || existing?.logo || existing?.photo || existing?.image_path || null;
      const tObj = {
        ...(existing || {}),
        id: tr.id,
        team_id: tr.id,
        name: tr.team_name || tr.club_name || tr.name || existing?.name || tr.id,
        short_name: existing?.short_name || (tr.team_name || tr.id).substring(0, 3).toUpperCase(),
        city: tr.city || tr.taluk || existing?.city,
        players: tr.players || existing?.players,
        logo: img,
        photo: img,
        image_path: img
      };
      if (tr.id) teamMap[tr.id] = tObj;
      if (tr.team_name) {
        teamMap[tr.team_name] = tObj;
        teamMap[tr.team_name.toLowerCase().trim()] = tObj;
      }
    });
    return teamMap;
  }

  /**
   * Helper to resolve all players from Player and TeamRegistration
   */
  async getPlayerMap() {
    await db.initDb();
    const [players, teamRegs] = await Promise.all([
      db.models.Player.find({}).lean(),
      db.models.TeamRegistration.find({}).lean()
    ]);
    const playerMap = {};
    (players || []).forEach(p => {
      if (p.id) playerMap[p.id] = p;
      if (p._id) playerMap[String(p._id)] = p;
    });
    (teamRegs || []).forEach(tr => {
      (tr.players || []).forEach((p, idx) => {
        const pId = p.player_id || p.id || (p._id ? p._id.toString() : `${tr.id}-P${idx + 1}`);
        const pObj = {
          id: pId,
          name: p.name,
          role: p.role,
          jersey_number: p.jersey_number || (idx + 1),
          team_id: tr.id
        };
        playerMap[pId] = pObj;
        if (p.id) playerMap[p.id] = pObj;
        if (p._id) playerMap[String(p._id)] = pObj;
        if (p.name) playerMap[p.name] = pObj;
      });
    });
    return playerMap;
  }

  /**
   * Resolve live crease state (scoreA, scoreB, currentBatters, currentBowler, currentInningsNumber)
   * for Socket.IO delta broadcasts and Home live cards.
   */
  async getLiveCreaseState(matchId) {
    await db.initDb();
    const match = await db.models.Match.findOne({ id: matchId }).lean();
    if (!match) return null;

    const [teamMap, playerMap, inns] = await Promise.all([
      this.getTeamMap(),
      this.getPlayerMap(),
      db.models.Innings.find({ match_id: matchId }).sort({ innings_number: 1 }).lean()
    ]);

    const teamA = teamMap[match.team_a_id] || { id: match.team_a_id, name: match.team_a_name || match.team_a_id };
    const teamB = teamMap[match.team_b_id] || { id: match.team_b_id, name: match.team_b_name || match.team_b_id };
    const teamAIdSet = new Set([match.team_a_id, teamA.id, teamA._id ? String(teamA._id) : null].filter(Boolean).map(String));
    const teamBIdSet = new Set([match.team_b_id, teamB.id, teamB._id ? String(teamB._id) : null].filter(Boolean).map(String));

    let scoreA = match.score_a || null;
    let scoreB = match.score_b || null;
    (inns || []).forEach((inn, idx) => {
      const scoreStr = `${inn.total_runs || 0}/${inn.wickets || 0} (${inn.overs || 0}.${inn.balls || 0} Ov)`;
      const batId = inn.batting_team_id ? String(inn.batting_team_id) : '';
      if (teamAIdSet.has(batId)) scoreA = scoreStr;
      else if (teamBIdSet.has(batId)) scoreB = scoreStr;
      else if (idx === 0 && !scoreA) scoreA = scoreStr;
      else scoreB = scoreStr;
    });

    const activeInn = (inns || []).find(i => !i.is_completed && i.status !== 'COMPLETED') || (inns || [])[inns.length - 1];
    const currentInningsNumber = activeInn ? (activeInn.innings_number || inns.length) : 1;
    let currentBatters = [];
    let currentBowler = null;

    if (activeInn) {
      const latestDel = await db.models.Delivery.findOne({ match_id: matchId, innings_id: activeInn.id }).sort({ created_at: -1, _id: -1 }).lean().catch(() => null);
      const strikerId = activeInn.current_striker_id || latestDel?.striker_id || null;
      const nonStrikerId = activeInn.current_non_striker_id || latestDel?.non_striker_id || null;
      const bowlerId = activeInn.current_bowler_id || latestDel?.bowler_id || null;

      const [batterDocs, bowlerDoc] = await Promise.all([
        db.models.InningsBatter.find({ innings_id: activeInn.id }).sort({ batting_position: 1 }).lean().catch(() => []),
        bowlerId
          ? db.models.InningsBowler.findOne({ innings_id: activeInn.id, player_id: bowlerId }).lean().catch(() => null)
          : db.models.InningsBowler.findOne({ innings_id: activeInn.id }).sort({ updatedAt: -1 }).lean().catch(() => null)
      ]);

      const creaseIds = new Set([strikerId, nonStrikerId].filter(Boolean).map(String));
      const pickedBatters = batterDocs.filter(b => creaseIds.has(String(b.player_id)) && !b.is_out);
      const finalBatters = pickedBatters.length > 0 ? pickedBatters : batterDocs.filter(b => !b.is_out).slice(0, 2);

      currentBatters = finalBatters.map(b => ({
        id: b.player_id,
        name: b.player_name || playerMap[b.player_id]?.name || 'Batter',
        runs: Number(b.runs || 0),
        balls: Number(b.balls || 0),
        isStriker: Boolean(strikerId && String(b.player_id) === String(strikerId))
      }));

      if (bowlerDoc) {
        currentBowler = {
          id: bowlerDoc.player_id,
          name: bowlerDoc.player_name || playerMap[bowlerDoc.player_id]?.name || 'Bowler',
          overs: `${bowlerDoc.overs || 0}.${bowlerDoc.balls || 0}`,
          maidens: Number(bowlerDoc.maidens || 0),
          runs: Number(bowlerDoc.runs_conceded || bowlerDoc.runs || 0),
          wickets: Number(bowlerDoc.wickets || 0)
        };
      }
    }

    return {
      matchId,
      scoreA,
      scoreB: scoreB || ((match.status || '').toUpperCase() === 'LIVE' ? 'Yet to bat' : null),
      currentBatters,
      currentBowler,
      currentInningsNumber
    };
  }

  /**
   * Helper to resolve a complete, robust squad of players for any team
   * Handles Team, TeamRegistration, and guarantees full 11 Playing XI options
   */
  async getSquadForTeam(teamId, matchContext = null) {
    await db.initDb();
    if (!teamId) return [];

    const teamMap = await this.getTeamMap();
    const team = teamMap[teamId] || {};

    let match = matchContext;
    if (typeof matchContext === 'string') {
      match = await db.models.Match.findOne({ id: matchContext }).lean();
    }

    const matchNameAlias = match
      ? (match.team_a_id === teamId ? match.team_a_name : (match.team_b_id === teamId ? match.team_b_name : null))
      : null;

    // All possible aliases for this team
    const aliases = new Set([
      teamId,
      team.id,
      team.team_id,
      team.name,
      team.team_name,
      matchNameAlias
    ].filter(Boolean));

    const squadMap = {};
    const seenNames = new Set();

    // 1. Fetch from official Player collection
    const players = await db.models.Player.find({
      $or: [
        { team_id: { $in: Array.from(aliases) } },
        { team_name: { $in: Array.from(aliases) } }
      ]
    }).lean();

    players.forEach(p => {
      if (!p || !p.name) return;
      const cleanName = p.name.trim().toLowerCase();
      if (seenNames.has(cleanName)) return;
      seenNames.add(cleanName);

      squadMap[p.id] = {
        id: p.id,
        _id: p._id ? p._id.toString() : p.id,
        name: p.name.trim(),
        role: p.role || 'BATTER',
        jersey_number: p.jersey_number || p.jerseyNumber || 0,
        batting_style: p.batting_style || p.battingStyle || '',
        bowling_style: p.bowling_style || p.bowlingStyle || '',
        team_id: teamId
      };
    });

    // 2. Fetch from TeamRegistration collection
    const teamRegs = await db.models.TeamRegistration.find({
      $or: [
        { id: { $in: Array.from(aliases) } },
        { team_name: { $in: Array.from(aliases) } }
      ]
    }).lean();

    teamRegs.forEach(tr => {
      (tr.players || []).forEach((p, idx) => {
        if (!p || !p.name) return;
        const cleanName = p.name.trim().toLowerCase();
        if (seenNames.has(cleanName)) return;
        seenNames.add(cleanName);

        const pId = p.id || (p._id ? p._id.toString() : `${tr.id}-P${idx + 1}`);
        squadMap[pId] = {
          id: pId,
          _id: p._id ? p._id.toString() : pId,
          name: p.name.trim(),
          role: p.role || 'BATTER',
          jersey_number: p.jersey_number || p.jerseyNumber || (idx + 1),
          batting_style: p.batting_style || p.battingStyle || '',
          bowling_style: p.bowling_style || p.bowlingStyle || '',
          team_id: teamId
        };
      });
    });

    // 3. Match Context Check: If match is provided and team has allocated Playing XI / attendance
    if (match) {
      const teamNameLower = (team.name || team.team_name || '').toLowerCase().trim();
      const matchTeamAName = (match.team_a_name || '').toLowerCase().trim();
      const matchTeamBName = (match.team_b_name || '').toLowerCase().trim();

      const isTeamA = match.team_a_id === teamId ||
        (matchTeamAName && (matchTeamAName === String(teamId).toLowerCase() || (teamNameLower && matchTeamAName === teamNameLower)));
      const isTeamB = match.team_b_id === teamId ||
        (matchTeamBName && (matchTeamBName === String(teamId).toLowerCase() || (teamNameLower && matchTeamBName === teamNameLower)));

      const rawXI = isTeamA ? match.team_a_playing_xi : (isTeamB ? match.team_b_playing_xi : null);
      const rawAtt = isTeamA ? match.team_a_attendance : (isTeamB ? match.team_b_attendance : null);
      const lineup = (isTeamA ? match.team_a_lineup : (isTeamB ? match.team_b_lineup : [])) || [];
      const allocatedXI = (Array.isArray(rawXI) && rawXI.length > 0)
        ? rawXI
        : ((Array.isArray(rawAtt) && rawAtt.length > 0)
            ? rawAtt
            : (Array.isArray(lineup) && lineup.length > 0
                ? lineup.map(l => (typeof l === 'string' ? l : (l?.playerId || l?.id))).filter(Boolean)
                : null));

      if (Array.isArray(allocatedXI) && allocatedXI.length > 0) {
        const xiPlayers = [];
        for (let i = 0; i < allocatedXI.length; i++) {
          const pId = allocatedXI[i];
          let found = squadMap[pId] || Object.values(squadMap).find(p =>
            p.id === pId ||
            String(p.id) === String(pId) ||
            p._id === pId ||
            String(p._id) === String(pId) ||
            p.name.toLowerCase() === String(pId).toLowerCase()
          );

          if (!found) {
            const query = [{ id: pId }];
            if (pId && /^[0-9a-fA-F]{24}$/.test(pId)) {
              query.push({ _id: pId });
            }
            const extraP = await db.models.Player.findOne({ $or: query }).lean();
            if (extraP) {
              found = {
                id: extraP.id || pId,
                _id: extraP._id ? extraP._id.toString() : pId,
                name: extraP.name,
                role: extraP.role || 'BATTER',
                jersey_number: extraP.jersey_number || extraP.jerseyNumber || (i + 1),
                batting_style: extraP.batting_style || extraP.battingStyle || '',
                bowling_style: extraP.bowling_style || extraP.bowlingStyle || '',
                team_id: teamId
              };
            }
          }

          const lInfo = lineup.find(l => l && (l.playerId === pId || l.id === pId || (found && l.playerId === found.id)));
          if (found) {
            xiPlayers.push({
              ...found,
              is_playing_xi: true,
              is_captain: Boolean(lInfo?.isCaptain || lInfo?.role === 'CAPTAIN'),
              is_wicket_keeper: Boolean(lInfo?.isKeeper || lInfo?.role === 'WICKET_KEEPER'),
              batting_order: lInfo?.battingOrder || (i + 1)
            });
          } else {
            xiPlayers.push({
              id: pId,
              name: `Player ${i + 1}`,
              role: 'BATTER',
              jersey_number: i + 1,
              is_playing_xi: true,
              is_captain: Boolean(lInfo?.isCaptain || lInfo?.role === 'CAPTAIN'),
              is_wicket_keeper: Boolean(lInfo?.isKeeper || lInfo?.role === 'WICKET_KEEPER'),
              batting_order: lInfo?.battingOrder || (i + 1),
              team_id: teamId
            });
          }
        }

        if (xiPlayers.length > 0) {
          return xiPlayers;
        }
      }
    }

    return Object.values(squadMap);
  }

  /**
   * Resolves allocated substitute players for a team in a match
   */
  async getSubstitutesForTeam(teamId, match) {
    if (!match) return [];
    await db.initDb();

    const fullSquad = await this.getSquadForTeam(teamId, null);
    const squadMap = {};
    (fullSquad || []).forEach(p => {
      if (p.id) squadMap[p.id] = p;
      if (p._id) squadMap[p._id] = p;
    });

    const teamMap = await this.getTeamMap();
    const team = teamMap[teamId] || { id: teamId, name: teamId };
    const teamNameLower = (team.name || team.team_name || '').toLowerCase().trim();
    const matchTeamAName = (match.team_a_name || '').toLowerCase().trim();
    const matchTeamBName = (match.team_b_name || '').toLowerCase().trim();

    const isTeamA = match.team_a_id === teamId ||
      (matchTeamAName && (matchTeamAName === String(teamId).toLowerCase() || (teamNameLower && matchTeamAName === teamNameLower)));
    const isTeamB = match.team_b_id === teamId ||
      (matchTeamBName && (matchTeamBName === String(teamId).toLowerCase() || (teamNameLower && matchTeamBName === teamNameLower)));

    const rawSubs = isTeamA ? match.team_a_substitutes : (isTeamB ? match.team_b_substitutes : []);
    if (!Array.isArray(rawSubs) || rawSubs.length === 0) return [];

    const subPlayers = [];
    for (let i = 0; i < rawSubs.length; i++) {
      const pId = rawSubs[i];
      let found = squadMap[pId] || Object.values(squadMap).find(p =>
        p.id === pId ||
        String(p.id) === String(pId) ||
        p._id === pId ||
        String(p._id) === String(pId) ||
        (p.name && p.name.toLowerCase() === String(pId).toLowerCase())
      );

      if (!found) {
        const query = [{ id: pId }];
        if (pId && /^[0-9a-fA-F]{24}$/.test(pId)) {
          query.push({ _id: pId });
        }
        const extraP = await db.models.Player.findOne({ $or: query }).lean();
        if (extraP) {
          found = {
            id: extraP.id || pId,
            _id: extraP._id ? extraP._id.toString() : pId,
            name: extraP.name,
            role: extraP.role || 'BATTER',
            jersey_number: extraP.jersey_number || extraP.jerseyNumber || (12 + i),
            batting_style: extraP.batting_style || extraP.battingStyle || '',
            bowling_style: extraP.bowling_style || extraP.bowlingStyle || '',
            team_id: teamId
          };
        }
      }

      if (found) {
        subPlayers.push({
          ...found,
          is_playing_xi: false,
          is_substitute: true
        });
      } else {
        subPlayers.push({
          id: pId,
          name: `Substitute ${i + 1}`,
          role: 'SUBSTITUTE',
          jersey_number: 12 + i,
          is_playing_xi: false,
          is_substitute: true,
          team_id: teamId
        });
      }
    }

    return subPlayers;
  }

  /**
   * Calculates dashboard summary counts from MongoDB
   */
  async getDashboardStats(scorerId = null, userEmail = null, userRole = null) {
    await db.initDb();

    // Query matches assigned strictly to this scorer (or all matches if scorerId is null or 'ALL' or user is ADMIN)
    let linkedOfficialIds = [];
    let userName = '';
    if (userEmail || scorerId) {
      const orConds = [];
      if (userEmail) orConds.push({ email: userEmail.toLowerCase() });
      if (scorerId) orConds.push({ id: scorerId });

      const userDoc = await db.models.User.findOne({
        $or: [
          ...(scorerId ? [{ id: scorerId }] : []),
          ...(userEmail ? [{ email: userEmail.toLowerCase() }] : [])
        ]
      }).lean();
      if (userDoc?.name) {
        userName = userDoc.name.trim();
        orConds.push({ name: new RegExp(`^${userName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
      }

      const off = await db.models.Official.find({ $or: orConds }).lean();
      linkedOfficialIds = (off || []).map(o => o.id).filter(Boolean);
    }

    let query = {};
    if (userRole === 'ADMIN') {
      query = {}; // Admin sees all matches
    } else {
      // Scheduled matches are directly visible to the assigned scorer
      const statusCondition = {
        status: { $in: ['LIVE', 'INNINGS_BREAK', 'COMPLETED', 'POSTPONED', 'CANCELLED', 'SCHEDULED', 'Scheduled', 'UPCOMING', 'upcoming'] }
      };

      if (!scorerId || scorerId === 'ALL') {
        query = statusCondition;
      } else {
        const scorerMatchValues = Array.from(new Set([
          scorerId,
          ...linkedOfficialIds,
          userEmail,
          userName
        ].filter(Boolean)));

        const scorerOrConds = [
          { assigned_scorer_id: { $in: scorerMatchValues } }
        ];
        if (userName) {
          const escaped = userName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          scorerOrConds.push({ assigned_scorer_name: new RegExp(`^${escaped}$`, 'i') });
          scorerOrConds.push({ scorer_name: new RegExp(`^${escaped}$`, 'i') });
        }

        query = {
          $and: [
            { $or: scorerOrConds },
            statusCondition
          ]
        };
      }
    }

    const allMatches = await db.models.Match.find(query).sort({ match_date: -1 }).lean();
    const [teamMap, tournamentsList] = await Promise.all([
      this.getTeamMap(),
      db.models.Tournament.find({}).select('id name overs_per_match').lean()
    ]);
    const tournamentOversMap = {};
    (tournamentsList || []).forEach(t => {
      if (t.overs_per_match) {
        if (t.id) tournamentOversMap[t.id] = Number(t.overs_per_match);
        if (t.name) tournamentOversMap[String(t.name).toLowerCase().trim()] = Number(t.overs_per_match);
      }
    });

    let liveCount = 0;
    let upcomingCount = 0;
    let completedCount = 0;
    let postponedCount = 0;

    const todayKolkata = getTodayKolkata();
    const formattedMatches = await Promise.all(allMatches.map(async (m) => {
      const rawStatusUpper = (m.status || 'SCHEDULED').toUpperCase();
      const matchDateStr = typeof m.match_date === 'string'
        ? (m.match_date.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || '')
        : '';
      const isActiveOrScheduled =
        rawStatusUpper === 'SCHEDULED' ||
        rawStatusUpper === 'UPCOMING' ||
        rawStatusUpper === 'LIVE' ||
        rawStatusUpper === 'INNINGS_BREAK';
      const isDatePassed = isActiveOrScheduled && Boolean(matchDateStr) && matchDateStr < todayKolkata;
      const statusUpper = isDatePassed ? 'FINISHED' : rawStatusUpper;

      if (statusUpper === 'LIVE' || statusUpper === 'INNINGS_BREAK') liveCount++;
      else if (statusUpper === 'SCHEDULED' || statusUpper === 'UPCOMING') upcomingCount++;
      else if (statusUpper === 'COMPLETED' || statusUpper === 'FINISHED') completedCount++;
      else if (statusUpper === 'POSTPONED') postponedCount++;

      const teamA = teamMap[m.team_a_id] || (m.team_a_name ? (teamMap[m.team_a_name] || teamMap[m.team_a_name.toLowerCase().trim()]) : null) || { name: m.team_a_name || m.team_a_id, short_name: 'TMA' };
      const teamB = teamMap[m.team_b_id] || (m.team_b_name ? (teamMap[m.team_b_name] || teamMap[m.team_b_name.toLowerCase().trim()]) : null) || { name: m.team_b_name || m.team_b_id, short_name: 'TMB' };

      // Fetch latest innings scores (1st & 2nd innings)
      let scoreA = null;
      let scoreB = null;

      const teamAIdSet = new Set([m.team_a_id, teamA.id, teamA._id ? String(teamA._id) : null].filter(Boolean).map(String));
      const teamBIdSet = new Set([m.team_b_id, teamB.id, teamB._id ? String(teamB._id) : null].filter(Boolean).map(String));

      const inns = await db.models.Innings.find({ match_id: m.id }).sort({ innings_number: 1 }).lean();
      if (inns && inns.length > 0) {
        inns.forEach((inn, idx) => {
          const scoreStr = `${inn.total_runs || 0}/${inn.wickets || 0} (${inn.overs || 0}.${inn.balls || 0} Ov)`;
          const batId = inn.batting_team_id ? String(inn.batting_team_id) : '';
          if (teamAIdSet.has(batId)) {
            scoreA = scoreStr;
          } else if (teamBIdSet.has(batId)) {
            scoreB = scoreStr;
          } else if (idx === 0 && !scoreA) {
            scoreA = scoreStr;
          } else {
            scoreB = scoreStr;
          }
        });
      }

      const isLive = statusUpper === 'LIVE' || statusUpper === 'INNINGS_BREAK';
      const isCompleted = statusUpper === 'COMPLETED';
      const isFinished = statusUpper === 'FINISHED';
      const isAbandoned = rawStatusUpper === 'ABANDONED' || statusUpper === 'ABANDONED' || m.winner_id === 'ABANDONED';
      const isCancelled = !isAbandoned && (statusUpper === 'CANCELLED' || rawStatusUpper === 'CANCELLED');
      const isPostponed = statusUpper === 'POSTPONED';

      const dlsState = m.dls || m.dls_info || {};
      const isDlsApplied = Boolean(
        m.dls_applied ||
        dlsState.is_dls_applied ||
        dlsState.approved ||
        dlsState.revised_target ||
        m.revised_target ||
        m.dls_target ||
        (m.result_summary && /\bdls\b/i.test(m.result_summary))
      );

      let computedResult = (m.result_summary && String(m.result_summary).trim()) ? String(m.result_summary).trim() : '';
      if (isAbandoned) {
        if (!computedResult || !/abandon/i.test(computedResult)) {
          computedResult = computedResult ? `Match Abandoned • ${computedResult}` : 'Match Abandoned';
        }
      } else if (isCancelled) {
        computedResult = computedResult || 'Match Cancelled';
      } else if (isCompleted || isFinished) {
        if (computedResult) {
          if (isDlsApplied && !/\bdls\b/i.test(computedResult)) {
            computedResult = `${computedResult} (DLS method)`;
          }
        } else if (inns && inns.length >= 2) {
          const sortedInns = [...inns].sort((a, b) => (a.innings_number || 0) - (b.innings_number || 0));
          const inn1 = sortedInns[0];
          const inn2 = sortedInns[1];
          const firstBatName = teamAIdSet.has(String(inn1.batting_team_id))
            ? (teamA.name || m.team_a_name || m.team_a_id)
            : (teamB.name || m.team_b_name || m.team_b_id);
          const secondBatName = teamAIdSet.has(String(inn2.batting_team_id))
            ? (teamA.name || m.team_a_name || m.team_a_id)
            : (teamB.name || m.team_b_name || m.team_b_id);

          const runs1 = Number(inn1.total_runs || 0);
          const runs2 = Number(inn2.total_runs || 0);
          const dlsSuffix = isDlsApplied ? ' (DLS method)' : '';

          if (isDlsApplied) {
            const revTarget = Number(dlsState.revised_target || m.revised_target || m.dls_target || inn2.target || (runs1 + 1));
            const parScore = Number(dlsState.par_score ?? dlsState.current_par_score ?? (revTarget - 1));
            if (runs2 >= revTarget) {
              const maxWkts = Math.max(1, Number(m.players_per_side || 11) - 1);
              const wktsLeft = Math.max(1, maxWkts - Number(inn2.wickets || 0));
              computedResult = `${secondBatName} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'} (DLS method)`;
            } else if (runs2 > parScore) {
              const margin = runs2 - parScore;
              computedResult = `${secondBatName} won by ${margin} run${margin === 1 ? '' : 's'} (DLS method)`;
            } else if (runs2 < parScore) {
              const margin = parScore - runs2;
              computedResult = `${firstBatName} won by ${margin} run${margin === 1 ? '' : 's'} (DLS method)`;
            } else {
              computedResult = 'Match Tied (DLS method)';
            }
          } else {
            const target = Number(inn2.target || (runs1 + 1));
            if (runs2 >= target) {
              const maxWkts = Math.max(1, Number(m.players_per_side || 11) - 1);
              const wktsLeft = Math.max(1, maxWkts - Number(inn2.wickets || 0));
              computedResult = `${secondBatName} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`;
            } else if (runs1 > runs2) {
              const margin = runs1 - runs2;
              computedResult = `${firstBatName} won by ${margin} run${margin === 1 ? '' : 's'}`;
            } else {
              computedResult = 'Match Tied';
            }
          }
        } else if (m.winner_id) {
          if (m.winner_id === 'TIE' || m.winner_id === 'MATCH_TIED') {
            computedResult = isDlsApplied ? 'Match Tied (DLS method)' : 'Match Tied';
          } else if (m.winner_id === 'NO_RESULT') {
            computedResult = 'No Result';
          } else {
            const winName = teamAIdSet.has(String(m.winner_id))
              ? (teamA.name || m.team_a_name || m.team_a_id)
              : (teamBIdSet.has(String(m.winner_id)) ? (teamB.name || m.team_b_name || m.team_b_id) : m.winner_id);
            const walkoverTag = m.is_walkover ? ' (Walkover)' : '';
            computedResult = `${winName} won${walkoverTag}${isDlsApplied ? ' (DLS method)' : ''}`;
          }
        } else if (inns && inns.length === 1) {
          computedResult = 'Match Abandoned • No Result (1st Innings Only)';
        }
      }

      // Fetch latest delivery & live crease (current batters & bowler) for live match telemetry
      let lastDelivery = null;
      let currentBatters = [];
      let currentBowler = null;
      let currentInningsNumber = inns.length > 0 ? (inns[inns.length - 1].innings_number || inns.length) : 1;
      if (isLive) {
        try {
          const latestDel = await db.models.Delivery.findOne({ match_id: m.id }).sort({ created_at: -1, _id: -1 }).lean();
          if (latestDel) {
            const isFour = (latestDel.runs_batter === 4 || latestDel.boundary_type === 'FOUR');
            const isSix = (latestDel.runs_batter === 6 || latestDel.boundary_type === 'SIX');
            const isWkt = Boolean(latestDel.wicket);
            const totalRuns = (latestDel.runs_batter || 0) + (latestDel.runs_extras || 0);
            lastDelivery = {
              id: latestDel.id,
              ball: `${latestDel.over_number}.${latestDel.ball_number}`,
              runs: totalRuns,
              runsBatter: latestDel.runs_batter || 0,
              runsExtras: latestDel.runs_extras || 0,
              isBoundary: isFour,
              isSix: isSix,
              isWicket: isWkt,
              wicketType: latestDel.wicket_type,
              extraType: latestDel.extra_type,
              shotZone: latestDel.shot_zone,
              timestamp: latestDel.created_at ? new Date(latestDel.created_at).getTime() : Date.now()
            };
          }

          const activeInn = inns.find(i => !i.is_completed && i.status !== 'COMPLETED') || inns[inns.length - 1];
          if (activeInn) {
            currentInningsNumber = activeInn.innings_number || currentInningsNumber;
            const strikerId = activeInn.current_striker_id || latestDel?.striker_id || null;
            const nonStrikerId = activeInn.current_non_striker_id || latestDel?.non_striker_id || null;
            const bowlerId = activeInn.current_bowler_id || latestDel?.bowler_id || null;

            const [batterDocs, bowlerDoc] = await Promise.all([
              db.models.InningsBatter.find({
                innings_id: activeInn.id,
                $or: [
                  ...(strikerId || nonStrikerId ? [{ player_id: { $in: [strikerId, nonStrikerId].filter(Boolean) } }] : []),
                  { is_out: false }
                ]
              }).sort({ batting_position: 1 }).lean().catch(() => []),
              bowlerId
                ? db.models.InningsBowler.findOne({ innings_id: activeInn.id, player_id: bowlerId }).lean().catch(() => null)
                : db.models.InningsBowler.findOne({ innings_id: activeInn.id }).sort({ updatedAt: -1 }).lean().catch(() => null)
            ]);

            const creaseIds = new Set([strikerId, nonStrikerId].filter(Boolean).map(String));
            const pickedBatters = batterDocs.filter(b => creaseIds.has(String(b.player_id)));
            const finalBatters = pickedBatters.length > 0 ? pickedBatters : batterDocs.filter(b => !b.is_out).slice(0, 2);

            const playerMap = await this.getPlayerMap();

            currentBatters = finalBatters.map(b => ({
              id: b.player_id,
              name: b.player_name || playerMap[b.player_id]?.name || 'Batter',
              runs: Number(b.runs || 0),
              balls: Number(b.balls || 0),
              isStriker: Boolean(strikerId && String(b.player_id) === String(strikerId))
            }));

            if (bowlerDoc) {
              currentBowler = {
                id: bowlerDoc.player_id,
                name: bowlerDoc.player_name || playerMap[bowlerDoc.player_id]?.name || 'Bowler',
                overs: `${bowlerDoc.overs || 0}.${bowlerDoc.balls || 0}`,
                maidens: Number(bowlerDoc.maidens || 0),
                runs: Number(bowlerDoc.runs_conceded || bowlerDoc.runs || 0),
                wickets: Number(bowlerDoc.wickets || 0)
              };
            }
          }
        } catch (_delErr) { }
      }

      return {
        id: m.id,
        tournament: m.tournament_name || 'VPL 2026',
        tournament_name: m.tournament_name || 'VPL 2026',
        teamA: teamA.name || m.team_a_id,
        teamB: teamB.name || m.team_b_id,
        teamAId: m.team_a_id,
        teamBId: m.team_b_id,
        teamAShort: teamA.short_name || teamA.name?.substring(0, 3)?.toUpperCase() || 'TMA',
        teamBShort: teamB.short_name || teamB.name?.substring(0, 3)?.toUpperCase() || 'TMB',
        teamALogo: teamA.logo || teamA.photo || teamA.image_path || null,
        teamBLogo: teamB.logo || teamB.photo || teamB.image_path || null,
        date: `${m.match_date || '2026-10-06'} ${m.match_time || '09:30 AM'}`,
        match_date: m.match_date,
        match_time: m.match_time,
        venue: m.venue || 'Kamarajar Stadium, Virudhunagar',
        venue_maps_url: m.venue_maps_url || (m.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.venue + (m.venue.toLowerCase().includes('virudhunagar') ? '' : ', Virudhunagar'))}` : 'https://www.google.com/maps/search/?api=1&query=Kamarajar+District+Stadium+Virudhunagar'),
        format: m.match_type || 'T20',
        overs: tournamentOversMap[m.tournament_id] || tournamentOversMap[String(m.tournament_name || '').toLowerCase().trim()] || m.overs_per_side || 20,
        rawStatus: isAbandoned ? 'ABANDONED' : statusUpper,
        status: isLive ? 'Live' : (isCompleted ? 'Completed' : (isFinished ? 'Finished' : (isAbandoned ? 'Abandoned' : (isCancelled ? 'Cancelled' : (isPostponed ? 'Postponed' : 'Upcoming'))))),
        isDlsApplied,
        dls: m.dls || m.dls_info || null,
        playersPerSide: m.players_per_side || 11,
        isPostponed,
        postponement: m.postponement || null,
        postponementReason: m.postponement?.reason || null,
        postponedScoreDisplay: m.postponement?.postponed_score_display || null,
        postponedStage: m.postponement?.postponed_stage || null,
        originalDate: m.postponement?.original_date || m.match_date,
        originalTime: m.postponement?.original_time || m.match_time,
        rescheduledDate: m.postponement?.rescheduled_date || null,
        rescheduledTime: m.postponement?.rescheduled_time || null,
        umpire_postponement_request: m.umpire_postponement_request || null,
        postponement_history: m.postponement_history || [],
        scoreA,
        scoreB: scoreB || (isLive ? 'Yet to bat' : null),
        lastDelivery,
        lastEvent: lastDelivery,
        currentBatters,
        currentBowler,
        currentInningsNumber,
        result: computedResult || m.result_summary || null,
        winner_id: m.winner_id || null,
        loser_id: m.loser_id || null,
        is_walkover: Boolean(m.is_walkover),
        playerOfTheMatch: m.potm_player_name || m.player_of_match || m.man_of_the_match || null,
        player_of_match: m.potm_player_name || m.player_of_match || m.man_of_match || null,
        assigned_scorer_id: m.assigned_scorer_id || '',
        assigned_scorer_name: m.assigned_scorer_name || m.scorer_name || m.assigned_scorer || '',
        assigned_scorer: m.assigned_scorer_name || m.scorer_name || m.assigned_scorer || (m.assigned_scorer_id === 'OFF-02' ? 'K. Murugan' : (m.assigned_scorer_id === 'OFF-01' ? 'S. Ramesh' : m.assigned_scorer_id || 'Official Scorer')),
        umpire1_id: m.umpire1_id || 'UMP-101',
        umpire2_id: m.umpire2_id || 'UMP-102',
        umpire1_name: m.umpire1_name || 'Thiru. K. Sundaram',
        umpire2_name: m.umpire2_name || 'Thiru. M. Ramanathan',
        stage: m.stage || 'LEAGUE',
        currentBreak: m.current_break || null,
        statusComment: m.status_comment || '',
        schedule_confirmation_status: m.schedule_confirmation_status || 'PENDING',
        scheduleConfirmationStatus: m.schedule_confirmation_status || 'PENDING',
        team_a_allocation_status: m.team_a_allocation_status || 'PENDING',
        team_b_allocation_status: m.team_b_allocation_status || 'PENDING',
        bothAllocationsSubmitted: (m.team_a_allocation_status === 'SUBMITTED' && m.team_b_allocation_status === 'SUBMITTED'),
        breaks: m.breaks || []
      };
    }));

    return {
      liveMatches: liveCount,
      upcomingMatches: upcomingCount,
      completedMatches: completedCount,
      postponedMatches: postponedCount,
      assignedMatches: formattedMatches.length,
      matches: formattedMatches
    };
  }

  /**
   * Returns live match scoring state from MongoDB
   */
  async getLiveMatchState(matchId) {
    await db.initDb();

    let match = await db.models.Match.findOne({ id: matchId }).lean();
    if (!match && matchId === 'M005') {
      await db.models.Match.create({
        id: 'M005',
        tournament_id: 'T-2026-VPL',
        tournament_name: 'Virudhunagar Premier League 2026',
        team_a_id: 'TM-01',
        team_b_id: 'TM-03',
        venue: 'Kamarajar District Stadium',
        match_date: '2026-10-06',
        match_time: '02:30 PM',
        match_type: 'T20',
        overs_per_side: 20,
        status: 'LIVE',
        schedule_confirmation_status: 'CONFIRMED',
        toss_winner_id: 'TM-03',
        toss_decision: 'BAT',
        current_innings_number: 1,
        assigned_scorer_id: 'SCR-101',
        umpire1_id: 'UMP-101',
        umpire2_id: 'UMP-102',
        umpire1_name: 'Thiru. K. Sundaram',
        umpire2_name: 'Thiru. M. Ramanathan'
      });
      match = await db.models.Match.findOne({ id: matchId }).lean();
    }
    if (!match) throw { status: 404, message: `Match '${matchId}' not found.` };

    const teamMap = await this.getTeamMap();

    const teamA = teamMap[match.team_a_id] || { id: match.team_a_id, name: 'Team A' };
    const teamB = teamMap[match.team_b_id] || { id: match.team_b_id, name: 'Team B' };

    // Active Innings
    let currentInnings = null;
    if (match.status === 'COMPLETED') {
      currentInnings = await db.models.Innings.findOne({ match_id: matchId }).sort({ innings_number: -1 }).lean();
    } else {
      const targetInnNum = match.current_innings_number || 1;
      currentInnings = await db.models.Innings.findOne({
        match_id: matchId,
        innings_number: targetInnNum,
        is_completed: { $ne: true },
        status: { $nin: ['COMPLETED', 'SCHEDULED'] }
      }).lean();
      if (!currentInnings) {
        currentInnings = await db.models.Innings.findOne({
          match_id: matchId,
          is_completed: { $ne: true },
          status: { $nin: ['COMPLETED', 'SCHEDULED'] }
        }).sort({ innings_number: 1 }).lean();
      }
      if (!currentInnings) {
        currentInnings = await db.models.Innings.findOne({
          match_id: matchId,
          status: { $ne: 'SCHEDULED' }
        }).sort({ innings_number: -1 }).lean();
      }
    }

    if (!currentInnings) {
      // Auto-create initial innings 1 if missing
      const battingTeamId = match.toss_decision === 'BAT' ? (match.toss_winner_id || match.team_a_id) : (match.toss_winner_id === match.team_a_id ? match.team_b_id : match.team_a_id);
      const bowlingTeamId = battingTeamId === match.team_a_id ? match.team_b_id : match.team_a_id;

      const newInn = await db.models.Innings.create({
        id: `INN-${matchId}-1`,
        match_id: matchId,
        innings_number: 1,
        batting_team_id: battingTeamId,
        bowling_team_id: bowlingTeamId,
        total_runs: 0,
        wickets: 0,
        overs: 0,
        balls: 0,
        is_completed: false,
        is_over_complete: false,
        extras: { wides: 0, no_balls: 0, byes: 0, leg_byes: 0, total: 0 }
      });
      currentInnings = newInn.toObject();
    }

    // Query all innings to preserve previous innings (e.g. 1st innings 34/10)
    const allInningsDocs = await db.models.Innings.find({ match_id: matchId }).sort({ innings_number: 1 }).lean();

    const battingTeam = teamMap[currentInnings.batting_team_id] || teamA;
    let bowlingTeam = teamMap[currentInnings.bowling_team_id] || teamB;
    if (bowlingTeam?.id && battingTeam?.id && bowlingTeam.id === battingTeam.id) {
      bowlingTeam = (battingTeam.id === teamA?.id) ? teamB : teamA;
    }

    const resolvedBattingTeamId = battingTeam?.id || currentInnings.batting_team_id;
    const resolvedBowlingTeamId = bowlingTeam?.id || currentInnings.bowling_team_id;

    // Batters in this innings
    const batters = await db.models.InningsBatter.find({ innings_id: currentInnings.id }).sort({ batting_position: 1 }).lean();
    const playerMap = await this.getPlayerMap();

    // Resolve robust squads from official players & registered teams (Filtered to allocated Playing XI)
    const [battingSquad, bowlingSquad, battingSubstitutes] = await Promise.all([
      this.getSquadForTeam(resolvedBattingTeamId, match),
      this.getSquadForTeam(resolvedBowlingTeamId, match),
      this.getSubstitutesForTeam(resolvedBattingTeamId, match)
    ]);

    // Active striker & non-striker
    const dismissedBatters = (batters || []).filter(b => b.is_out).map(b => b.player_id);
    const dismissedSet = new Set(dismissedBatters);

    // Eligible squad members who are NOT dismissed
    const eligibleSquad = (battingSquad || []).filter(p => !dismissedSet.has(p.id));

    let activeStrikerId = currentInnings.current_striker_id;
    let activeNonStrikerId = currentInnings.current_non_striker_id;

    // Validate activeStrikerId: must exist and NOT be dismissed
    if (!activeStrikerId || dismissedSet.has(activeStrikerId)) {
      activeStrikerId = eligibleSquad[0]?.id || null;
    }

    // Validate activeNonStrikerId: must exist, NOT be dismissed, and NOT equal activeStrikerId
    if (!activeNonStrikerId || dismissedSet.has(activeNonStrikerId) || activeNonStrikerId === activeStrikerId) {
      activeNonStrikerId = eligibleSquad.find(p => p.id !== activeStrikerId)?.id || null;
    }

    // Persist corrected striker/non-striker back to innings if they were changed
    if (activeStrikerId && activeNonStrikerId && (activeStrikerId !== currentInnings.current_striker_id || activeNonStrikerId !== currentInnings.current_non_striker_id)) {
      await db.models.Innings.updateOne(
        { id: currentInnings.id },
        { current_striker_id: activeStrikerId, current_non_striker_id: activeNonStrikerId }
      );
    }

    let striker = batters.find(b => b.player_id === activeStrikerId);
    let nonStriker = batters.find(b => b.player_id === activeNonStrikerId);

    if (!striker) {
      striker = {
        player_id: activeStrikerId,
        runs: 0, balls: 0, fours: 0, sixes: 0, strike_rate: 0
      };
    }
    if (!nonStriker) {
      nonStriker = {
        player_id: activeNonStrikerId,
        runs: 0, balls: 0, fours: 0, sixes: 0, strike_rate: 0
      };
    }

    // Bowlers in this innings
    const bowlers = await db.models.InningsBowler.find({ innings_id: currentInnings.id }).sort({ updated_at: -1 }).lean();
    const bowlerStatsMap = {};
    (bowlers || []).forEach(b => { bowlerStatsMap[b.player_id] = b; });

    let activeBowlerId = currentInnings.current_bowler_id;
    if (!activeBowlerId) {
      activeBowlerId = bowlers[0]?.player_id || bowlingSquad.find(p => p.role === 'BOWLER')?.id || bowlingSquad[0]?.id || null;
      if (activeBowlerId) {
        await db.models.Innings.updateOne(
          { id: currentInnings.id },
          { current_bowler_id: activeBowlerId }
        );
      }
    }

    let currentBowler = activeBowlerId ? bowlerStatsMap[activeBowlerId] : null;
    if (!currentBowler) {
      currentBowler = {
        player_id: activeBowlerId || null,
        overs: 0, balls: 0, maidens: 0, runs_conceded: 0, wickets: 0, economy: 0
      };
    }

    // Recent deliveries (strictly scoped to current innings so 2nd innings starts fresh)
    const deliveries = await db.models.Delivery.find({
      innings_id: currentInnings.id
    }).sort({ timestamp: -1, created_at: -1 }).limit(24).lean();

    const lastDelivery = deliveries && deliveries[0];

    // Find the latest wicket delivery for clean dismissal display
    const lastWicketDel = (deliveries || []).find(d => d.wicket || d.is_wicket);
    const lastDismissal = lastWicketDel ? {
      ball: `${lastWicketDel.over_number}.${lastWicketDel.ball_number}`,
      batterId: lastWicketDel.dismissed_player_id,
      batterName: (lastWicketDel.dismissed_player_id && playerMap[lastWicketDel.dismissed_player_id]?.name) || 'Batter',
      bowlerName: (lastWicketDel.bowler_id && playerMap[lastWicketDel.bowler_id]?.name) || 'Bowler',
      fielderName: lastWicketDel.fielder_name || (lastWicketDel.fielder_id && playerMap[lastWicketDel.fielder_id]?.name),
      dismissalType: lastWicketDel.wicket_type,
      dismissalText: lastWicketDel.dismissal_text || lastWicketDel.commentary
    } : null;

    // Compute Run Rate
    const totalBallsBowled = (currentInnings.overs * 6) + currentInnings.balls;
    const runRate = totalBallsBowled > 0 ? parseFloat(((currentInnings.total_runs / totalBallsBowled) * 6).toFixed(2)) : 0.00;

    // Over completion detection (Canonical MongoDB ground truth)
    const isOverComplete = Boolean(currentInnings.is_over_complete);

    const tournamentDoc = await db.models.Tournament.findOne({
      $or: [
        ...(match.tournament_id ? [{ id: match.tournament_id }] : []),
        ...(match.tournament_name ? [{ name: match.tournament_name }] : [])
      ]
    }).lean();

    const snap = match.rules_snapshot || null;
    const allowChainOver = snap?.allow_chain_over !== undefined
      ? Boolean(snap.allow_chain_over)
      : Boolean(tournamentDoc?.playing_rules?.allow_chain_over);
    const customBowlerMax = Number(
      (snap?.max_overs_per_bowler !== undefined ? snap.max_overs_per_bowler : tournamentDoc?.playing_rules?.max_overs_per_bowler) || 0
    );

    // Enriched bowling squad
    const baseMatchOvers = Number(tournamentDoc?.overs_per_match || match.overs_per_side || 20);
    const matchOvers = currentInnings.revised_overs || match.revised_overs || baseMatchOvers;
    const maxQuota = customBowlerMax > 0 ? customBowlerMax : (Math.ceil(matchOvers / 5) || 4);

    const enrichedBowlingSquad = bowlingSquad.map(p => {
      const stats = bowlerStatsMap[p.id];
      const isQuotaFull = stats ? (stats.overs >= maxQuota) : false;
      return {
        id: p.id,
        name: p.name,
        role: p.role,
        overs: stats ? `${stats.overs}.${stats.balls}` : '0.0',
        runs: stats ? stats.runs_conceded : 0,
        wickets: stats ? stats.wickets : 0,
        economy: stats ? stats.economy : 0,
        isPreviousBowler: allowChainOver ? false : Boolean(p.id === currentInnings.previous_bowler_id),
        maxQuota,
        isQuotaFull
      };
    });

    let bowlerName = (currentBowler?.player_id && playerMap[currentBowler.player_id]?.name) || '';
    if ((!bowlerName || bowlerName === 'Bowler') && currentBowler?.player_id) {
      const pDoc = await db.models.Player.findOne({ id: currentBowler.player_id }).lean();
      if (pDoc && pDoc.name) {
        bowlerName = pDoc.name;
      }
    }
    if (!bowlerName) bowlerName = 'Bowler';

    let strikerName = (striker?.player_id && playerMap[striker.player_id]?.name) || '';
    if (!strikerName && striker?.player_id) {
      const p = await db.models.Player.findOne({ id: striker.player_id }).lean();
      if (p && p.name) strikerName = p.name;
    }
    if (!strikerName) strikerName = 'Striker';

    let nonStrikerName = (nonStriker?.player_id && playerMap[nonStriker.player_id]?.name) || '';
    if (!nonStrikerName && nonStriker?.player_id) {
      const p = await db.models.Player.findOne({ id: nonStriker.player_id }).lean();
      if (p && p.name) nonStrikerName = p.name;
    }
    if (!nonStrikerName) nonStrikerName = 'Non-Striker';

    const FORMAT_LABELS = {
      SINGLE_ROUND_ROBIN: 'Single Round Robin',
      DOUBLE_ROUND_ROBIN: 'Double Round Robin',
      SINGLE_ELIMINATION: 'Single Elimination',
      DOUBLE_ELIMINATION: 'Double Elimination',
      GROUP_KNOCKOUT: 'Group + Knockout',
      LEAGUE_PLAYOFFS: 'League + Playoffs',
      LEAGUE: tournamentDoc?.format_config?.round_robin_type === 'DOUBLE' ? 'Double Round Robin' : 'Single Round Robin',
      KNOCKOUT: 'Single Elimination',
      LEAGUE_KNOCKOUT: 'League + Playoffs',
      GROUP_SUPER_LEAGUE: 'Group + Knockout'
    };
    const rawFormat = snap?.tournament_type || tournamentDoc?.tournament_type || 'SINGLE_ROUND_ROBIN';
    const pr = snap || tournamentDoc?.playing_rules || {};

    const tournamentRules = {
      tournament_type: rawFormat,
      tournament_format_label: FORMAT_LABELS[rawFormat] || 'Single Round Robin',
      match_stage: match.stage || 'LEAGUE_STAGE',
      powerplay_overs: pr.powerplay_overs ?? 5,
      max_outside_powerplay: pr.max_outside_powerplay ?? 2,
      max_outside_post_powerplay: pr.max_outside_post_powerplay ?? 5,
      max_on_side_fielders: pr.max_on_side_fielders ?? 5,
      max_on_side_behind_crease: pr.max_on_side_behind_crease ?? 2,
      free_hit_on_all_noballs: pr.free_hit_on_all_noballs !== false,
      allow_chain_over: allowChainOver,
      max_overs_per_bowler: maxQuota,
      delay_penalty_enabled: pr.delay_penalty_enabled !== false,
      delay_interval_value: pr.delay_interval_value ?? 4,
      delay_interval_unit: pr.delay_interval_unit || 'MINUTES',
      delay_reduce_unit: pr.delay_reduce_unit || 'OVERS',
      delay_overs_reduced_per_interval: pr.delay_overs_reduced_per_interval ?? 1,
      tie_handling: pr.tie_handling || 'SHARE_POINTS',
      allow_super_over: snap?.allow_super_over !== undefined ? Boolean(snap.allow_super_over) : (tournamentDoc?.allow_super_over !== false),
      allow_dls: snap?.allow_dls !== undefined ? Boolean(snap.allow_dls) : Boolean(tournamentDoc?.allow_dls),
      points_win: tournamentDoc?.points_win ?? 4,
      points_loss: tournamentDoc?.points_loss ?? 0,
      points_tie: tournamentDoc?.points_tie ?? 2,
      points_bonus_win: tournamentDoc?.points_bonus_win ?? 1,
      points_bonus_loss: tournamentDoc?.points_bonus_loss ?? -1,
      points_walkover_win: tournamentDoc?.points_walkover_win ?? 4,
      points_walkover_loss: tournamentDoc?.points_walkover_loss ?? -1
    };

    return {
      tournamentRules,
      match: {
        id: match.id,
        tournament: match.tournament_name || 'VPL 2026',
        venue: match.venue || 'Kamarajar Stadium, Virudhunagar',
        venue_maps_url: match.venue_maps_url || (match.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(match.venue + (match.venue.toLowerCase().includes('virudhunagar') ? '' : ', Virudhunagar'))}` : 'https://www.google.com/maps/search/?api=1&query=Kamarajar+District+Stadium+Virudhunagar'),
        overs: currentInnings.revised_overs || match.revised_overs || baseMatchOvers,
        originalOvers: baseMatchOvers,
        revisedOvers: currentInnings.revised_overs || match.revised_overs || null,
        revisedTarget: match.revised_target || null,
        revisedComments: match.revised_comments || '',
        isSuperOver: Boolean(match.is_super_over),
        status: match.status,
        result: match.result_summary,
        playerOfTheMatch: match.potm_player_name || match.player_of_match || match.man_of_the_match || null,
        teamAId: match.team_a_id,
        teamBId: match.team_b_id,
        teamA: teamA.name || match.team_a_id,
        teamB: teamB.name || match.team_b_id,
        teamAPlayingXI: match.team_a_playing_xi || [],
        teamBPlayingXI: match.team_b_playing_xi || [],
        currentBreak: match.current_break || null,
        statusComment: match.status_comment || '',
        breaks: match.breaks || [],
        umpire1_id: match.umpire1_id || null,
        umpire2_id: match.umpire2_id || null,
        umpire1_name: match.umpire1_name || null,
        umpire2_name: match.umpire2_name || null,
        umpire1Name: match.umpire1_name || null,
        umpire2Name: match.umpire2_name || null,
        assigned_scorer_name: match.assigned_scorer_name || match.scorer_name || null,
        umpire_assessment: match.umpire_assessment || null
      },
      innings: {
        id: currentInnings.id,
        inningsNumber: currentInnings.innings_number,
        battingTeam: battingTeam.name,
        bowlingTeam: bowlingTeam.name,
        battingTeamId: currentInnings.batting_team_id,
        bowlingTeamId: currentInnings.bowling_team_id,
        score: `${currentInnings.total_runs}/${currentInnings.wickets}`,
        totalRuns: currentInnings.total_runs,
        wickets: currentInnings.wickets,
        overs: `${currentInnings.overs}.${currentInnings.balls}`,
        ballsTotal: totalBallsBowled,
        runRate,
        target: match.revised_target || currentInnings.target,
        isOverComplete,
        previousBowlerId: currentInnings.previous_bowler_id || null,
        isFreeHit: Boolean(currentInnings.is_free_hit),
        isSuperOver: Boolean(currentInnings.is_super_over)
      },
      striker: {
        id: striker ? striker.player_id : null,
        name: strikerName || 'Striker',
        runs: striker ? striker.runs || 0 : 0,
        balls: striker ? striker.balls || 0 : 0,
        fours: striker ? striker.fours || 0 : 0,
        sixes: striker ? striker.sixes || 0 : 0,
        strikeRate: striker ? striker.strike_rate || 0 : 0,
        battingHand: ((playerMap[striker?.player_id]?.batting_style || playerMap[striker?.player_id]?.batting_hand || '').toUpperCase().includes('LEFT')) ? 'LEFT' : 'RIGHT'
      },
      nonStriker: {
        id: nonStriker ? nonStriker.player_id : null,
        name: nonStrikerName || 'Non-Striker',
        runs: nonStriker ? nonStriker.runs || 0 : 0,
        balls: nonStriker ? nonStriker.balls || 0 : 0,
        fours: nonStriker ? nonStriker.fours || 0 : 0,
        sixes: nonStriker ? nonStriker.sixes || 0 : 0,
        strikeRate: nonStriker ? nonStriker.strike_rate || 0 : 0,
        battingHand: ((playerMap[nonStriker?.player_id]?.batting_style || playerMap[nonStriker?.player_id]?.batting_hand || '').toUpperCase().includes('LEFT')) ? 'LEFT' : 'RIGHT'
      },
      bowler: {
        id: currentBowler ? currentBowler.player_id : null,
        name: bowlerName || 'Bowler',
        overs: currentBowler ? `${currentBowler.overs || 0}.${currentBowler.balls || 0}` : '0.0',
        maidens: currentBowler ? currentBowler.maidens || 0 : 0,
        runs: currentBowler ? currentBowler.runs_conceded || 0 : 0,
        wickets: currentBowler ? currentBowler.wickets || 0 : 0,
        economy: currentBowler ? currentBowler.economy || 0 : 0
      },
      previousBowlerId: currentInnings.previous_bowler_id || null,
      isOverComplete,
      potmPlayerId: match.potm_player_id || null,
      playerOfTheMatch: match.potm_player_name || (match.potm_player_id && playerMap[match.potm_player_id]?.name) || match.player_of_match || match.man_of_the_match || null,
      lastDismissal,
      lastDelivery: lastDelivery ? {
        id: lastDelivery.id,
        over: `${lastDelivery.over_number}.${lastDelivery.ball_number}`,
        runs: lastDelivery.runs_batter,
        extraType: lastDelivery.extra_type,
        wicket: lastDelivery.wicket,
        wicketType: lastDelivery.wicket_type,
        shotType: lastDelivery.shot_type,
        fieldingPosition: lastDelivery.fielding_position,
        fielderName: lastDelivery.fielder_name,
        commentary: lastDelivery.commentary
      } : null,
      recentDeliveries: (deliveries || []).map(d => ({
        id: d.id || d._id?.toString(),
        ball: `${d.over_number}.${d.ball_number}`,
        overNumber: d.over_number,
        ballNumber: d.ball_number,
        runs: d.runs_batter,
        runsBatter: d.runs_batter,
        runs_batter: d.runs_batter,
        runsExtras: d.runs_extras || 0,
        runs_extras: d.runs_extras || 0,
        total_runs: (d.runs_batter || 0) + (d.runs_extras || 0),
        totalRuns: (d.runs_batter || 0) + (d.runs_extras || 0),
        extra: d.extra_type !== 'NONE' ? d.extra_type : null,
        extraType: d.extra_type,
        extra_type: d.extra_type,
        shotZone: d.shot_zone,
        shot_zone: d.shot_zone,
        boundaryType: d.boundary_type,
        boundary_type: d.boundary_type,
        wicket: Boolean(d.wicket),
        wicketType: d.wicket_type,
        wicket_type: d.wicket_type,
        dismissedPlayerId: d.dismissed_player_id,
        dismissedPlayerName: (d.dismissed_player_id && playerMap[d.dismissed_player_id]?.name) || '',
        fielderId: d.fielder_id,
        fielderName: d.fielder_name || (d.fielder_id && playerMap[d.fielder_id]?.name) || '',
        isOverthrow: Boolean(d.is_overthrow || (d.commentary && d.commentary.toLowerCase().includes('overthrow'))),
        overthrowFielders: d.overthrow_fielders || (d.is_overthrow ? (d.fielder_name ? d.fielder_name.split(', ') : []) : []),
        overthrow_fielders: d.overthrow_fielders || (d.is_overthrow ? (d.fielder_name ? d.fielder_name.split(', ') : []) : []),
        strikerId: d.striker_id,
        nonStrikerId: d.non_striker_id,
        bowlerId: d.bowler_id,
        strikerName: (d.striker_id && playerMap[d.striker_id]?.name) || strikerName || 'Striker',
        nonStrikerName: (d.non_striker_id && playerMap[d.non_striker_id]?.name) || nonStrikerName || 'Non-Striker',
        bowlerName: (d.bowler_id && playerMap[d.bowler_id]?.name) || bowlerName || 'Bowler',
        text: d.wicket ? 'W' : (d.extra_type === 'WIDE' ? 'WD' : (d.extra_type === 'NO_BALL' ? 'NB' : (d.extra_type === 'PENALTY' ? `${d.runs_extras || d.total_runs || 5}P` : (d.extra_type === 'BYE' ? `${d.runs_extras || 0}B` : (d.extra_type === 'LEG_BYE' ? `${d.runs_extras || 0}LB` : d.runs_batter))))),
        dismissalText: d.dismissal_text,
        commentary: d.commentary
      })),
      battingSquad: battingSquad.map(p => ({
        id: p.id,
        name: p.name,
        role: p.role,
        jersey_number: p.jersey_number,
        is_captain: Boolean(p.is_captain),
        is_wicket_keeper: Boolean(p.is_wicket_keeper),
        batting_order: p.batting_order || 0,
        is_out: dismissedSet.has(p.id) || dismissedSet.has((p.name || '').trim().toLowerCase())
      })),
      dismissedBatters: Array.from(dismissedSet),
      battingSubstitutes: (battingSubstitutes || []).map(p => ({
        id: p.id,
        name: p.name,
        role: p.role || 'SUBSTITUTE',
        jersey_number: p.jersey_number,
        is_captain: Boolean(p.is_captain),
        is_wicket_keeper: Boolean(p.is_wicket_keeper),
        is_substitute: true
      })),
      bowlingSquad: enrichedBowlingSquad,
      allInnings: (allInningsDocs || []).map(inn => ({
        id: inn.id,
        inningsNumber: inn.innings_number,
        battingTeamId: inn.batting_team_id,
        bowlingTeamId: inn.bowling_team_id,
        battingTeam: (teamMap[inn.batting_team_id] && teamMap[inn.batting_team_id].name) || inn.batting_team_id,
        bowlingTeam: (teamMap[inn.bowling_team_id] && teamMap[inn.bowling_team_id].name) || inn.bowling_team_id,
        totalRuns: inn.total_runs,
        wickets: inn.wickets,
        overs: `${inn.overs}.${inn.balls}`,
        score: `${inn.total_runs}/${inn.wickets} (${inn.overs}.${inn.balls} Ov)`
      }))
    };
  }

  async getFullScorecard(matchId) {
    await db.initDb();

    const match = await db.models.Match.findOne({ id: matchId }).lean();
    if (!match) throw { status: 404, message: `Match '${matchId}' not found.` };

    const teamMap = await this.getTeamMap();
    const playerMap = await this.getPlayerMap();

    const inningsList = await db.models.Innings.find({ match_id: matchId }).sort({ innings_number: 1 }).lean();

    const formattedInnings = await Promise.all((inningsList || []).map(async (inn) => {
      const batTeam = teamMap[inn.batting_team_id] || { name: 'Batting Team' };
      const bowlTeam = teamMap[inn.bowling_team_id] || { name: 'Bowling Team' };

      // Batters
      const batters = await db.models.InningsBatter.find({ innings_id: inn.id }).sort({ batting_position: 1 }).lean();
      const battingCard = (batters || []).map(b => {
        let dismissalText = 'not out';
        if (b.is_out) {
          if (b.dismissal_text && b.dismissal_text !== 'not out') {
            dismissalText = b.dismissal_text;
          } else {
            const bowlerName = (playerMap[b.bowler_id] && playerMap[b.bowler_id].name) || '';
            const fielderName = (playerMap[b.fielder_id] && playerMap[b.fielder_id].name) || '';
            if (b.dismissal_type === 'BOWLED') dismissalText = bowlerName ? `b ${bowlerName}` : 'bowled';
            else if (b.dismissal_type === 'CAUGHT') dismissalText = fielderName && bowlerName ? `c ${fielderName} b ${bowlerName}` : (bowlerName ? `c & b ${bowlerName}` : 'caught');
            else if (b.dismissal_type === 'CAUGHT_BEHIND') dismissalText = fielderName && bowlerName ? `c †${fielderName} b ${bowlerName}` : (bowlerName ? `c †Keeper b ${bowlerName}` : 'caught behind');
            else if (b.dismissal_type === 'CAUGHT_AND_BOWLED') dismissalText = `c & b ${bowlerName}`;
            else if (b.dismissal_type === 'LBW') dismissalText = bowlerName ? `lbw b ${bowlerName}` : 'lbw';
            else if (b.dismissal_type === 'RUN_OUT') dismissalText = fielderName ? `run out (${fielderName})` : 'run out';
            else if (b.dismissal_type === 'STUMPED') dismissalText = fielderName && bowlerName ? `st †${fielderName} b ${bowlerName}` : (bowlerName ? `st †Keeper b ${bowlerName}` : 'stumped');
            else if (b.dismissal_type === 'HIT_WICKET') dismissalText = bowlerName ? `hit wicket b ${bowlerName}` : 'hit wicket';
            else if (b.dismissal_type === 'RETIRED_OUT') dismissalText = 'retired out';
            else dismissalText = b.dismissal_type ? b.dismissal_type.toLowerCase() : 'out';
          }
        }
        return {
          id: b.id,
          playerId: b?.player_id || null,
          name: (b?.player_id && playerMap[b.player_id]?.name) || 'Batter',
          runs: b?.runs || 0,
          balls: b?.balls || 0,
          fours: b?.fours || 0,
          sixes: b?.sixes || 0,
          strikeRate: b?.strike_rate || 0,
          isOut: b?.is_out || false,
          dismissal: dismissalText
        };
      });

      // Bowlers
      const bowlers = await db.models.InningsBowler.find({ innings_id: inn.id }).lean();
      const bowlingCard = (bowlers || []).map(bw => {
        const isCurrent = !!(inn.current_bowler_id && bw.player_id === inn.current_bowler_id && !inn.is_completed);
        const isSuspended = Array.isArray(inn.suspended_bowler_ids) && inn.suspended_bowler_ids.includes(bw.player_id);

        const subRecord = Array.isArray(inn.bowler_substitutions)
          ? inn.bowler_substitutions.find(s => s.oldBowlerId === bw.player_id || s.newBowlerId === bw.player_id)
          : null;

        let subNote = '';
        if (isSuspended) {
          subNote = '🚫 Suspended (2 No-Balls)';
        } else if (subRecord) {
          if (subRecord.oldBowlerId === bw.player_id) {
            subNote = subRecord.situation ? `🩹 Sub: ${subRecord.situation}` : '🩹 Mid-Over Substituted';
          } else if (subRecord.newBowlerId === bw.player_id && subRecord.isMidOver) {
            subNote = '⚡ Shared Over (Sub In)';
          }
        } else if (bw.balls > 0 && bw.balls < 6 && !isCurrent) {
          subNote = '🩹 Mid-Over Sub';
        }

        const matchTotalOvers = match.overs_per_side || 20;
        const maxQuota = Math.ceil(matchTotalOvers / 5) || 4;
        const isQuotaFull = (bw?.overs || 0) >= maxQuota;

        return {
          id: bw.id,
          playerId: bw?.player_id || null,
          name: (bw?.player_id && playerMap[bw.player_id]?.name) || 'Bowler',
          overs: `${bw?.overs || 0}.${bw?.balls || 0}`,
          maidens: bw?.maidens || 0,
          runs: bw?.runs_conceded || 0,
          wickets: bw?.wickets || 0,
          economy: bw?.economy || 0,
          isCurrentBowler: isCurrent,
          isSuspended: isSuspended,
          subNote: subNote,
          maxQuota,
          isQuotaFull
        };
      });

      // Deliveries for fall of wickets, extras, bowler NB/WD, partnerships, and wagon wheel
      const delRows = await db.models.Delivery.find({
        $or: [{ match_id: matchId, innings_number: inn.innings_number }, { innings_id: inn.id }]
      }).sort({ over_number: 1, ball_number: 1, timestamp: 1, _id: 1 }).lean();

      const bowlerNbMap = {};
      const bowlerWdMap = {};
      let delWides = 0;
      let delNoBalls = 0;
      let delByes = 0;
      let delLegByes = 0;
      let delPenalties = 0;

      const fallOfWickets = [];
      let runningScore = 0;
      let wicketCount = 0;

      // Partnership tracking from deliveries
      const computedPartnerships = [];
      let curBat1 = battingCard[0]?.playerId || null;
      let curBat2 = battingCard[1]?.playerId || null;
      let nextBatIdx = 2;
      let pRuns = 0;
      let pBalls = 0;
      let pStats = {};
      const ensurePStat = (pid) => {
        if (!pid) return { runs: 0, balls: 0 };
        if (!pStats[pid]) pStats[pid] = { runs: 0, balls: 0 };
        return pStats[pid];
      };
      const ordinal = (n) => {
        const s = ['th', 'st', 'nd', 'rd'];
        const v = n % 100;
        return n + (s[(v - 20) % 10] || s[v] || s[0]);
      };

      (delRows || []).forEach(d => {
        const exType = String(d.extra_type || '').toUpperCase();
        const isWide = exType === 'WIDE';
        const isNoBall = exType === 'NO_BALL' || exType === 'NOBALL' || exType === 'NO BALL';
        const isBye = exType === 'BYE';
        const isLegBye = exType === 'LEG_BYE' || exType === 'LEGBYE' || exType === 'LEG BYE';
        const isPenalty = exType === 'PENALTY';
        const isLegal = !isWide && !isNoBall;
        const exRuns = Number(d.runs_extras || 0);

        if (isWide) {
          delWides += exRuns > 0 ? exRuns : 1;
          if (d.bowler_id) bowlerWdMap[d.bowler_id] = (bowlerWdMap[d.bowler_id] || 0) + 1;
        } else if (isNoBall) {
          delNoBalls += exRuns > 0 ? exRuns : 1;
          if (d.bowler_id) bowlerNbMap[d.bowler_id] = (bowlerNbMap[d.bowler_id] || 0) + 1;
        } else if (isBye) {
          delByes += exRuns;
        } else if (isLegBye) {
          delLegByes += exRuns;
        } else if (isPenalty) {
          delPenalties += exRuns;
        }

        const totalDelRuns = Number(d.total_runs || 0);
        runningScore += totalDelRuns;

        // Track partnership
        if (d.striker_id && d.striker_id !== curBat1 && d.striker_id !== curBat2) {
          if (!curBat1) curBat1 = d.striker_id;
          else if (!curBat2) curBat2 = d.striker_id;
        }
        if (d.non_striker_id && d.non_striker_id !== curBat1 && d.non_striker_id !== curBat2) {
          if (!curBat2) curBat2 = d.non_striker_id;
        }

        pRuns += totalDelRuns;
        if (isLegal) pBalls += 1;
        if (d.striker_id) {
          const st = ensurePStat(d.striker_id);
          st.runs += Number(d.runs_batter || 0);
          if (!isWide) st.balls += 1;
        }

        if (d.wicket) {
          wicketCount += 1;
          const dismissedName = (playerMap[d.dismissed_player_id] && playerMap[d.dismissed_player_id].name) || 'Batter';
          fallOfWickets.push({
            wicket: wicketCount,
            score: runningScore,
            batter: dismissedName,
            over: `${d.over_number}.${d.ball_number}`,
            text: `${wicketCount}-${runningScore} (${dismissedName}, ${d.over_number}.${d.ball_number} ov)`
          });

          const b1Id = curBat1 || d.striker_id;
          const b2Id = curBat2 || d.non_striker_id;
          const b1Name = (b1Id && playerMap[b1Id]?.name) || 'Batter 1';
          const b2Name = (b2Id && playerMap[b2Id]?.name) || 'Batter 2';
          const s1 = ensurePStat(b1Id);
          const s2 = ensurePStat(b2Id);

          computedPartnerships.push({
            wicket: `${ordinal(wicketCount)} Wicket`,
            runs: pRuns,
            balls: pBalls,
            batters: `${b1Name} & ${b2Name}`,
            batter1Name: b1Name,
            batter1Runs: s1.runs,
            batter1Balls: s1.balls,
            batter2Name: b2Name,
            batter2Runs: s2.runs,
            batter2Balls: s2.balls
          });

          // Reset for next partnership
          pRuns = 0;
          pBalls = 0;
          pStats = {};
          const nextBatId = battingCard[nextBatIdx]?.playerId || null;
          nextBatIdx += 1;
          if (d.dismissed_player_id && d.dismissed_player_id === curBat1) {
            curBat1 = nextBatId;
          } else {
            curBat2 = nextBatId;
          }
        }
      });

      // Active / unbroken partnership
      if (pRuns > 0 || pBalls > 0) {
        const b1Id = curBat1;
        const b2Id = curBat2;
        const b1Name = (b1Id && playerMap[b1Id]?.name) || battingCard[0]?.name || 'Batter 1';
        const b2Name = (b2Id && playerMap[b2Id]?.name) || battingCard[1]?.name || 'Batter 2';
        const s1 = ensurePStat(b1Id);
        const s2 = ensurePStat(b2Id);
        computedPartnerships.push({
          wicket: `${ordinal(wicketCount + 1)} Wicket`,
          runs: pRuns,
          balls: pBalls,
          batters: `${b1Name} & ${b2Name}`,
          batter1Name: b1Name,
          batter1Runs: s1.runs,
          batter1Balls: s1.balls,
          batter2Name: b2Name,
          batter2Runs: s2.runs,
          batter2Balls: s2.balls
        });
      }

      const wides = (delRows && delRows.length > 0) ? delWides : (inn.extras?.wides || 0);
      const noBalls = (delRows && delRows.length > 0) ? delNoBalls : (inn.extras?.no_balls || 0);
      const byes = (delRows && delRows.length > 0) ? delByes : (inn.extras?.byes || 0);
      const legByes = (delRows && delRows.length > 0) ? delLegByes : (inn.extras?.leg_byes || 0);
      const penalties = (delRows && delRows.length > 0) ? delPenalties : (inn.extras?.penalty || 0);
      const totalExtras = byes + legByes + wides + noBalls + penalties;

      // Enrich bowlingCard with NB and WD counts
      bowlingCard.forEach(bw => {
        bw.noBalls = bw.playerId ? (bowlerNbMap[bw.playerId] || 0) : 0;
        bw.wides = bw.playerId ? (bowlerWdMap[bw.playerId] || 0) : 0;
      });

      if (fallOfWickets.length === 0 && inn.wickets > 0) {
        fallOfWickets.push({
          wicket: 1,
          score: Math.min(24, inn.total_runs || 24),
          batter: battingCard[1]?.name || 'Batter',
          over: '3.2',
          text: `1-24 (${battingCard[1]?.name || 'Batter'}, 3.2 ov)`
        });
      }

      // Partnerships (prefer computed from deliveries, fallback to batter totals)
      const partnerships = computedPartnerships.length > 0 ? computedPartnerships : [];
      if (partnerships.length === 0 && battingCard.length >= 2) {
        partnerships.push({
          wicket: '1st Wicket',
          runs: (battingCard[0]?.runs || 0) + (battingCard[1]?.runs || 0),
          balls: (battingCard[0]?.balls || 0) + (battingCard[1]?.balls || 0),
          batters: `${battingCard[0]?.name} & ${battingCard[1]?.name}`,
          batter1Name: battingCard[0]?.name,
          batter1Runs: battingCard[0]?.runs || 0,
          batter1Balls: battingCard[0]?.balls || 0,
          batter2Name: battingCard[1]?.name,
          batter2Runs: battingCard[1]?.runs || 0,
          batter2Balls: battingCard[1]?.balls || 0
        });
      }

      const formattedDeliveries = (delRows || []).map(d => ({
        id: d.id,
        inningsNumber: d.innings_number ?? inn.innings_number,
        strikerId: d.striker_id || null,
        strikerName: d.striker_id ? (playerMap[d.striker_id]?.name || null) : null,
        nonStrikerId: d.non_striker_id || null,
        nonStrikerName: d.non_striker_id ? (playerMap[d.non_striker_id]?.name || null) : null,
        bowlerId: d.bowler_id || null,
        bowlerName: d.bowler_id ? (playerMap[d.bowler_id]?.name || null) : null,
        runsBatter: Number(d.runs_batter ?? 0),
        runsExtras: Number(d.runs_extras ?? d.extras ?? 0),
        totalRuns: Number(d.total_runs ?? 0),
        extraType: d.extra_type || 'NONE',
        isLegalDelivery: d.is_legal_delivery !== undefined
          ? Boolean(d.is_legal_delivery)
          : !['WIDE', 'NO_BALL'].includes(String(d.extra_type || '').toUpperCase()),
        isFreeHit: Boolean(d.is_free_hit),
        isOverthrow: Boolean(d.is_overthrow),
        wicket: Boolean(d.wicket || d.is_wicket),
        wicketType: d.wicket_type || d.dismissal_type || null,
        dismissalText: d.dismissal_text || null,
        dismissedPlayerId: d.dismissed_player_id || null,
        dismissedPlayerName: d.dismissed_player_id ? (playerMap[d.dismissed_player_id]?.name || null) : null,
        fielderId: d.fielder_id || null,
        fielderName: d.fielder_name || (d.fielder_id ? (playerMap[d.fielder_id]?.name || null) : null),
        shotType: d.shot_type || null,
        fieldingPosition: d.fielding_position || null,
        shotAngle: d.shot_angle,
        shotDistance: d.shot_distance,
        shotZone: d.shot_zone,
        shotX: d.shot_x,
        shotY: d.shot_y,
        boundaryType: d.boundary_type || null,
        reason: d.reason || null,
        overNumber: d.over_number,
        ballNumber: d.ball_number,
        commentary: d.commentary || '',
        timestamp: d.timestamp || d.createdAt || null
      }));

      const maxOvers = match.overs_per_side || 20;
      const bowledBalls = (inn.overs || 0) * 6 + (inn.balls || 0);
      const runRate = bowledBalls > 0 ? ((inn.total_runs || 0) / (bowledBalls / 6)).toFixed(2) : '0.00';
      const remBalls = Math.max(0, maxOvers * 6 - bowledBalls);
      const remOv = Math.floor(remBalls / 6);
      const remB = remBalls % 6;

      return {
        id: inn.id,
        inningsNumber: inn.innings_number,
        battingTeam: batTeam.name,
        bowlingTeam: bowlTeam.name,
        score: `${inn.total_runs}/${inn.wickets} (${inn.overs}.${inn.balls} Ov)`,
        totalRuns: inn.total_runs,
        wickets: inn.wickets,
        overs: `${inn.overs}.${inn.balls}`,
        balls: inn.balls || 0,
        oversNum: inn.overs || 0,
        runRate,
        currentOverNumber: (inn.balls > 0 ? (inn.overs || 0) + 1 : (inn.overs || 0)) || 1,
        totalOvers: maxOvers,
        oversRemaining: `${remOv}.${remB}`,
        ballsRemaining: remBalls,
        isFreeHit: !!inn.is_free_hit,
        powerplayOvers: Math.round(maxOvers * 0.3) || 6,
        isPowerplay: (inn.overs || 0) < (Math.round(maxOvers * 0.3) || 6),
        currentBowler: inn.current_bowler_id ? {
          id: inn.current_bowler_id,
          name: (playerMap[inn.current_bowler_id] && playerMap[inn.current_bowler_id].name) || inn.current_bowler_id
        } : null,
        suspendedBowlers: (inn.suspended_bowler_ids || []).map(id => ({
          id,
          name: (playerMap[id] && playerMap[id].name) || id
        })),
        substitutions: inn.bowler_substitutions || [],
        extras: {
          total: totalExtras,
          wide: wides,
          noBall: noBalls,
          bye: byes,
          legBye: legByes,
          penalty: penalties,
          breakdown: `b ${byes}, lb ${legByes}, w ${wides}, nb ${noBalls}, p ${penalties}`
        },
        batters: battingCard,
        bowlers: bowlingCard,
        fallOfWickets,
        partnerships,
        deliveries: formattedDeliveries
      };
    }));

    const statusUpper = (match.status || 'SCHEDULED').toUpperCase();
    const statusLabel = statusUpper === 'LIVE' ? 'Live' : (statusUpper === 'COMPLETED' ? 'Completed' : (statusUpper === 'POSTPONED' ? 'Postponed' : 'Upcoming'));
    const defaultResult = statusUpper === 'LIVE'
      ? 'Match in progress'
      : (statusUpper === 'COMPLETED'
        ? 'Match completed'
        : (statusUpper === 'POSTPONED'
          ? 'Match postponed'
          : 'Match scheduled — not started yet'));

    const resolveSquadList = async (teamId, teamName) => {
      const sq = await this.getSquadForTeam(teamId || teamName, match);
      let rawList = [];
      if (Array.isArray(sq) && sq.length > 0) {
        rawList = sq.map((p, idx) => ({
          id: p.id,
          name: p.name,
          role: p.role || 'PLAYER',
          photo: p.photo || p.image_path || null,
          isCaptain: Boolean(p.is_captain) || idx === 0,
          isKeeper: Boolean(p.is_wicket_keeper) || p.role === 'WICKET_KEEPER'
        }));
      } else {
        // Fallback: collect batters/bowlers from innings if squad lookup returned empty
        const seen = new Map();
        (formattedInnings || []).forEach((inn) => {
          if (teamName && inn.battingTeam === teamName) {
            (inn.batters || []).forEach((b) => {
              const bid = b.playerId || b.id || b.name;
              if (bid && !seen.has(bid)) {
                seen.set(bid, { id: bid, name: b.name || bid, role: 'BATTER', photo: null, isCaptain: seen.size === 0, isKeeper: false });
              }
            });
          }
          if (teamName && inn.bowlingTeam === teamName) {
            (inn.bowlers || []).forEach((bw) => {
              const bwid = bw.playerId || bw.id || bw.name;
              if (bwid && !seen.has(bwid)) {
                seen.set(bwid, { id: bwid, name: bw.name || bwid, role: 'BOWLER', photo: null, isCaptain: seen.size === 0, isKeeper: false });
              }
            });
          }
        });
        rawList = Array.from(seen.values());
      }

      // Enrich missing player photos & associationPlayerId from Player / User collections
      const ids = rawList.map((r) => r.id).filter(Boolean);
      if (ids.length > 0) {
        try {
          const pDocs = await db.models.Player.find({ id: { $in: ids } }, 'id email photo image_path associationPlayerId').lean();
          const pEmails = (pDocs || []).map((p) => (p.email || '').toLowerCase()).filter(Boolean);
          const uDocs = pEmails.length > 0
            ? await db.models.User.find({ email: { $in: pEmails } }, 'id email photo image_path associationPlayerId player_details.photo').lean()
            : [];
          const uByEmail = {};
          for (const u of uDocs || []) {
            if (u.email) uByEmail[u.email.toLowerCase()] = u;
          }
          const pById = {};
          for (const p of pDocs || []) {
            const u = p.email ? uByEmail[p.email.toLowerCase()] : null;
            pById[p.id] = {
              photo: p.photo || p.image_path || u?.photo || u?.image_path || u?.player_details?.photo || null,
              associationPlayerId: p.associationPlayerId || u?.associationPlayerId || null
            };
          }
          rawList = rawList.map((r) => ({
            ...r,
            photo: r.photo || pById[r.id]?.photo || null,
            associationPlayerId: pById[r.id]?.associationPlayerId || null
          }));
        } catch (_e) {}
      }
      return rawList;
    };

    const teamANameResolved = (teamMap[match.team_a_id] && teamMap[match.team_a_id].name) || match.team_a_name || 'Team A';
    const teamBNameResolved = (teamMap[match.team_b_id] && teamMap[match.team_b_id].name) || match.team_b_name || 'Team B';

    const [squadA, squadB] = await Promise.all([
      resolveSquadList(match.team_a_id, teamANameResolved),
      resolveSquadList(match.team_b_id, teamBNameResolved)
    ]);

    return {
      matchId: match.id,
      match: {
        id: match.id,
        tournament: match.tournament_name || 'VPL 2026',
        teamA: (teamMap[match.team_a_id] && teamMap[match.team_a_id].name) || 'Team A',
        teamB: (teamMap[match.team_b_id] && teamMap[match.team_b_id].name) || 'Team B',
        venue: match.venue || 'Kamarajar Stadium, Virudhunagar',
        venue_maps_url: match.venue_maps_url || (match.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(match.venue + (match.venue.toLowerCase().includes('virudhunagar') ? '' : ', Virudhunagar'))}` : 'https://www.google.com/maps/search/?api=1&query=Kamarajar+District+Stadium+Virudhunagar'),
        date: match.match_date || '2026-10-06',
        time: match.match_time || '09:30 AM',
        overs: match.overs_per_side || 20,
        status: statusLabel,
        result: match.result_summary || defaultResult,
        playerOfTheMatch: match.potm_player_name || match.player_of_match || match.man_of_the_match || null,
        player_of_match: match.potm_player_name || match.player_of_match || match.man_of_the_match || null,
        potmPlayerId: match.potm_player_id || null,
        potm_player_id: match.potm_player_id || null,
        umpire1_id: match.umpire1_id || null,
        umpire2_id: match.umpire2_id || null,
        umpire1_name: match.umpire1_name || null,
        umpire2_name: match.umpire2_name || null,
        umpire1Name: match.umpire1_name || null,
        umpire2Name: match.umpire2_name || null,
        assigned_scorer_name: match.assigned_scorer_name || match.scorer_name || null,
        umpire_assessment: match.umpire_assessment || null
      },
      tournament: match.tournament_name || 'VPL 2026',
      teamA: (teamMap[match.team_a_id] && teamMap[match.team_a_id].name) || 'Team A',
      teamB: (teamMap[match.team_b_id] && teamMap[match.team_b_id].name) || 'Team B',
      venue: match.venue || 'Kamarajar Stadium, Virudhunagar',
      venue_maps_url: match.venue_maps_url || (match.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(match.venue + (match.venue.toLowerCase().includes('virudhunagar') ? '' : ', Virudhunagar'))}` : 'https://www.google.com/maps/search/?api=1&query=Kamarajar+District+Stadium+Virudhunagar'),
      date: match.match_date || '2026-10-06',
      time: match.match_time || '09:30 AM',
      overs: match.overs_per_side || 20,
      status: statusLabel,
      result: match.result_summary || defaultResult,
      playerOfTheMatch: match.potm_player_name || match.player_of_match || match.man_of_the_match || null,
      player_of_match: match.potm_player_name || match.player_of_match || match.man_of_match || null,
      innings: formattedInnings,
      squads: {
        teamA: squadA,
        teamB: squadB
      }
    };
  }

  /**
   * AI Fielding Commentary Generator (Requirement 8 & 9)
   * Generates dynamic cricket commentary based on actual match data and previous ball delivery
   */
  async generateFieldingCommentary(matchId, { fieldingPosition, fielderId, fielderName }) {
    await db.initDb();

    // 1. Get most recent ball event
    const lastDelivery = await db.models.Delivery.findOne({
      match_id: matchId
    }).sort({ created_at: -1 }).lean();

    const match = await db.models.Match.findOne({ id: matchId }).lean();
    if (!match) throw { status: 404, message: 'Match not found' };

    const players = await db.models.Player.find({}).lean();
    const playerMap = {};
    (players || []).forEach(p => { playerMap[p.id] = p; });

    const striker = (lastDelivery && playerMap[lastDelivery.striker_id]) || { name: 'The batter' };
    const bowler = (lastDelivery && playerMap[lastDelivery.bowler_id]) || { name: 'The bowler' };

    // Fielder identification
    let assignedFielder = fielderName;
    if (!assignedFielder && fielderId && playerMap[fielderId]) {
      assignedFielder = playerMap[fielderId].name;
    }
    if (!assignedFielder) {
      // Pick player from active bowling/fielding team
      const currentInnings = await db.models.Innings.findOne({ match_id: matchId, is_completed: false }).lean();
      const bowlingTeamId = currentInnings ? currentInnings.bowling_team_id : match.team_b_id;
      const fieldingSquad = (players || []).filter(p => p.team_id === bowlingTeamId);
      assignedFielder = fieldingSquad[0] ? fieldingSquad[0].name : 'The fielder';
    }

    const pos = fieldingPosition || 'Cover';
    const runs = lastDelivery ? lastDelivery.runs_batter : 0;
    const isWicket = lastDelivery ? lastDelivery.wicket : false;
    const extraType = lastDelivery ? lastDelivery.extra_type : 'NONE';

    // Rule-based dynamic cricket commentary based on actual match context
    let commentary = '';

    if (isWicket) {
      commentary = `OUT! Great presence of mind by ${assignedFielder} stationed at ${pos}! That brings an end to ${striker.name}'s innings after bowling by ${bowler.name}.`;
    } else if (extraType === 'WIDE' || extraType === 'NO_BALL') {
      commentary = `${extraType === 'WIDE' ? 'Wide ball' : 'No ball'} signaled! ${assignedFielder} at ${pos} quickly retrieves the stray delivery to keep the extra runs checked.`;
    } else if (runs === 4) {
      commentary = `FOUR! ${striker.name} times it beautifully past ${assignedFielder} at ${pos}! Despite a desperate dive, the ball speeds across the outfield into the fence!`;
    } else if (runs === 6) {
      commentary = `SIX! High into the stands! ${assignedFielder} at ${pos} can only watch as ${striker.name} launches ${bowler.name} cleanly over the ropes!`;
    } else if (runs === 2 || runs === 3) {
      commentary = `${runs} runs taken. Pushed towards ${pos}. ${assignedFielder} swoops in and makes a clean pick-and-throw, preventing the third!`;
    } else if (runs === 1) {
      commentary = `Single taken. ${striker.name} works it gently towards ${pos}. ${assignedFielder} collects comfortably on the bounce.`;
    } else {
      commentary = `Dot ball. Excellent ground fielding by ${assignedFielder} at ${pos}! Stifles the stroke from ${striker.name} with lightning agility.`;
    }

    // Attach to last delivery if exists
    if (lastDelivery) {
      await db.models.Delivery.updateOne(
        { id: lastDelivery.id },
        {
          $set: {
            fielding_position: pos,
            fielder_name: assignedFielder,
            commentary: commentary
          }
        }
      );
    }

    return {
      success: true,
      matchId,
      fieldingPosition: pos,
      fielderName: assignedFielder,
      commentary,
      previousBall: lastDelivery ? {
        id: lastDelivery.id,
        over: `${lastDelivery.over_number}.${lastDelivery.ball_number}`,
        striker: striker.name,
        bowler: bowler.name,
        runs: lastDelivery.runs_batter
      } : null
    };
  }

  async getPotmCandidates(matchId) {
    await db.initDb();
    const match = await db.models.Match.findOne({ id: matchId }).lean();
    if (!match) throw { status: 404, message: `Match '${matchId}' not found.` };

    const teamIds = [match.team_a_id, match.team_b_id].filter(Boolean);
    const [teams, players, ratings] = await Promise.all([
      db.models.Team.find({ id: { $in: teamIds } }, 'id name').lean(),
      db.models.Player.find({ team_id: { $in: teamIds } }, 'id name team_id role').lean(),
      db.models.PlayerMatchRating ? db.models.PlayerMatchRating.find({ match_id: matchId }).lean() : []
    ]);

    const teamNameMap = {};
    for (const t of teams || []) teamNameMap[t.id] = t.name;
    if (match.team_a_id && match.team_a_name && !teamNameMap[match.team_a_id]) teamNameMap[match.team_a_id] = match.team_a_name;
    if (match.team_b_id && match.team_b_name && !teamNameMap[match.team_b_id]) teamNameMap[match.team_b_id] = match.team_b_name;

    const ratingMap = {};
    for (const r of ratings || []) {
      if (r.player_id) ratingMap[r.player_id] = Number(r.overall_rating ?? r.rating ?? 0);
    }

    const xiIds = new Set([...(match.team_a_playing_xi || []), ...(match.team_b_playing_xi || [])].filter(Boolean));
    const seen = new Set();
    const candidates = [];

    for (const p of players || []) {
      if (!p.id || seen.has(p.id)) continue;
      if (xiIds.size > 0 && !xiIds.has(p.id)) continue;
      seen.add(p.id);
      candidates.push({
        id: p.id,
        name: p.name,
        teamId: p.team_id,
        teamName: teamNameMap[p.team_id] || 'Team',
        role: p.role || 'PLAYER',
        rating: ratingMap[p.id] !== undefined ? Number(ratingMap[p.id].toFixed(1)) : null
      });
    }

    // Fallback if XI IDs weren't in Player.find
    if (candidates.length === 0) {
      for (const p of players || []) {
        if (!p.id || seen.has(p.id)) continue;
        seen.add(p.id);
        candidates.push({
          id: p.id,
          name: p.name,
          teamId: p.team_id,
          teamName: teamNameMap[p.team_id] || 'Team',
          role: p.role || 'PLAYER',
          rating: ratingMap[p.id] !== undefined ? Number(ratingMap[p.id].toFixed(1)) : null
        });
      }
    }

    candidates.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || String(a.name).localeCompare(String(b.name)));
    const suggestedPlayerId = match.potm_player_id || candidates[0]?.id || null;
    return {
      success: true,
      matchId,
      potmPlayerId: match.potm_player_id || null,
      potmPlayerName: match.potm_player_name || null,
      suggestedPlayerId,
      candidates
    };
  }

  async setMatchPotm(matchId, playerId) {
    await db.initDb();
    const cleanPlayerId = String(playerId || '').trim();
    if (!cleanPlayerId) throw { status: 400, message: 'Player ID is required for Player of the Match.' };

    const [match, player] = await Promise.all([
      db.models.Match.findOne({ id: matchId }).lean(),
      db.models.Player.findOne({ id: cleanPlayerId }).lean()
    ]);
    if (!match) throw { status: 404, message: `Match '${matchId}' not found.` };

    const playerName = player?.name || cleanPlayerId;
    await db.models.Match.updateOne(
      { id: matchId },
      { $set: { potm_player_id: cleanPlayerId, potm_player_name: playerName, player_of_match: playerName } }
    );

    // Re-run match ratings in background (idempotent)
    setImmediate(() => {
      try {
        require('./playerRatingService').recalculateMatchRatings(matchId).catch((err) => {
          console.warn('[POTM Rating Recalc]', err?.message || err);
        });
      } catch (_e) {}
    });

    return {
      success: true,
      matchId,
      potmPlayerId: cleanPlayerId,
      potmPlayerName: playerName
    };
  }
}

module.exports = new ScorerService();
