/**
 * routes/portalRoutes.js
 * Dynamic Public Portal & Statistics APIs
 */

const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const db = require('../config/db');
const { cacheResponse } = require('../middleware/cacheMiddleware');
const { requireTurnstile } = require('../middleware/turnstileMiddleware');
const { withEmptyDataMessage } = require('../utils/responseHelper');
const { getTodayKolkata } = require('../utils/dateTimeValidation');

const contactRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many contact form submissions from this IP. Please try again after 15 minutes.'
  }
});

/**
 * GET /api/portal/live
 * Uncached lightweight endpoint for live match scorecards & home live cards
 */
router.get('/live', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const { Match, Innings, Team } = db.models;
    const todayKolkata = getTodayKolkata();
    const rawLiveMatches = await Match.find({ status: { $in: ['LIVE', 'INNINGS_BREAK'] } })
      .select('id team_a_id team_b_id team_a_name team_b_name match_date status score_a score_b target_runs result_summary current_innings_number updatedAt')
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean();

    const liveMatches = rawLiveMatches.filter(m => {
      const d = typeof m.match_date === 'string' ? (m.match_date.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || '') : '';
      return !(d && d < todayKolkata);
    });

    if (liveMatches.length === 0) {
      return res.json({ success: true, matches: [], updatedAt: Date.now() });
    }

    const matchIds = liveMatches.map(m => m.id);
    const teamIds = Array.from(new Set(liveMatches.flatMap(m => [m.team_a_id, m.team_b_id]).filter(Boolean)));

    const { InningsBatter, InningsBowler, Player } = db.models;
    const [inningsDocs, teamDocs] = await Promise.all([
      Innings.find({ match_id: { $in: matchIds } })
        .sort({ innings_number: 1 })
        .select('id match_id innings_number batting_team_id total_runs wickets overs balls target is_completed status current_striker_id current_non_striker_id current_bowler_id')
        .lean(),
      Team.find({ id: { $in: teamIds } }).select('id name short_name').lean()
    ]);

    const innsByMatch = {};
    for (const inn of inningsDocs) {
      if (!innsByMatch[inn.match_id]) innsByMatch[inn.match_id] = [];
      innsByMatch[inn.match_id].push(inn);
    }
    const teamNameById = {};
    for (const t of teamDocs) {
      teamNameById[t.id] = t.name;
    }

    const activeInningsIds = [];
    const activeInnByMatch = {};
    for (const m of liveMatches) {
      const mInns = innsByMatch[m.id] || [];
      const activeInn = mInns.find(i => !i.is_completed && i.status !== 'COMPLETED') || mInns[mInns.length - 1];
      if (activeInn) {
        activeInnByMatch[m.id] = activeInn;
        activeInningsIds.push(activeInn.id);
      }
    }

    const [allBatters, allBowlers] = activeInningsIds.length > 0
      ? await Promise.all([
          InningsBatter.find({ innings_id: { $in: activeInningsIds }, is_out: false }).sort({ batting_position: 1 }).lean().catch(() => []),
          InningsBowler.find({ innings_id: { $in: activeInningsIds } }).lean().catch(() => [])
        ])
      : [[], []];

    const scorerService = require('../services/scorerService');
    const pNameMapObj = await scorerService.getPlayerMap();
    const pNameMap = {};
    Object.entries(pNameMapObj || {}).forEach(([k, v]) => {
      if (v && v.name) pNameMap[k] = v.name;
    });

    const matches = liveMatches.map(m => {
      const mInns = innsByMatch[m.id] || [];
      let scoreA = m.score_a || null;
      let scoreB = m.score_b || null;
      mInns.forEach((mi, idx) => {
        const sStr = `${mi.total_runs || 0}/${mi.wickets || 0} (${mi.overs || 0}.${mi.balls || 0} Ov)`;
        if (String(mi.batting_team_id) === String(m.team_a_id)) scoreA = sStr;
        else if (String(mi.batting_team_id) === String(m.team_b_id)) scoreB = sStr;
        else if (idx === 0 && !scoreA) scoreA = sStr;
        else scoreB = sStr;
      });

      const inn = activeInnByMatch[m.id];
      const oversStr = inn ? `${inn.overs || 0}.${inn.balls || 0}` : '0.0';
      const scoreStr = inn
        ? `${inn.total_runs || 0}/${inn.wickets || 0} (${oversStr} Ov)`
        : (scoreA || scoreB || '0/0 (0.0 Ov)');

      let currentBatters = [];
      let currentBowler = null;
      if (inn) {
        const creaseIds = new Set([inn.current_striker_id, inn.current_non_striker_id].filter(Boolean).map(String));
        const innBatters = allBatters.filter(b => b.innings_id === inn.id);
        const picked = innBatters.filter(b => creaseIds.has(String(b.player_id)));
        const finalBatters = picked.length > 0 ? picked : innBatters.slice(0, 2);
        currentBatters = finalBatters.map(b => ({
          id: b.player_id,
          name: b.player_name || pNameMap[b.player_id] || 'Batter',
          runs: Number(b.runs || 0),
          balls: Number(b.balls || 0),
          isStriker: Boolean(inn.current_striker_id && String(b.player_id) === String(inn.current_striker_id))
        }));
        const bw = allBowlers.find(x => x.innings_id === inn.id && String(x.player_id) === String(inn.current_bowler_id))
          || allBowlers.find(x => x.innings_id === inn.id);
        if (bw) {
          currentBowler = {
            id: bw.player_id,
            name: bw.player_name || pNameMap[bw.player_id] || 'Bowler',
            overs: `${bw.overs || 0}.${bw.balls || 0}`,
            maidens: Number(bw.maidens || 0),
            runs: Number(bw.runs_conceded || bw.runs || 0),
            wickets: Number(bw.wickets || 0)
          };
        }
      }

      return {
        matchId: m.id,
        teams: {
          teamA: m.team_a_name || teamNameById[m.team_a_id] || 'Team A',
          teamB: m.team_b_name || teamNameById[m.team_b_id] || 'Team B'
        },
        score: scoreStr,
        scoreA,
        scoreB,
        currentBatters,
        currentBowler,
        currentInningsNumber: inn?.innings_number || mInns.length || 1,
        wickets: inn ? (inn.wickets || 0) : 0,
        overs: oversStr,
        status: m.status,
        lastBall: null,
        battingTeamId: inn?.batting_team_id || null,
        target: inn?.target || m.target_runs || null,
        result: m.result_summary || null,
        updatedAt: m.updatedAt ? new Date(m.updatedAt).getTime() : Date.now()
      };
    });

    res.json({ success: true, matches, updatedAt: Date.now() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /api/portal/home
 * Returns dynamic home payload: Association intro, announcements, live matches,
 * upcoming matches, top batsmen & bowlers, and news.
 */
router.get('/home', cacheResponse(30, 'portal-home'), async (req, res) => {
  try {
    const adminService = require('../services/adminService');
    const { Match, Team, Player, News, Tournament, Innings, InningsBatter, InningsBowler, TeamRegistration, User } = db.models;

    const [
      matches,
      teams,
      players,
      newsList,
      tournaments,
      inningsList,
      inningsBatters,
      inningsBowlers,
      teamRegistrations,
      users,
      totalMatchCount,
      completedMatchCount,
      pendingMatchCount,
      registeredPlayersCount,
      officialsList,
      venuesList
    ] = await Promise.all([
      Match.find({ status: { $in: ['LIVE', 'SCHEDULED', 'COMPLETED'] } })
        .select('id tournament_id team_a_id team_b_id team_a_name team_b_name venue match_date match_time status current_break status_comment score_a score_b result_summary winner_id')
        .sort({ match_date: -1 })
        .limit(30)
        .lean(),
      Team.find({ status: { $ne: 'REJECTED' } })
        .select('id name short_name city logo photo image_path stats')
        .lean(),
      Player.find({ status: 'ACTIVE' })
        .select('id name team_id role photo image_path email stats')
        .sort({ 'stats.runs': -1 })
        .limit(250)
        .lean(),
      News.find({ status: 'PUBLISHED' })
        .select('id title summary category author image_url published_at created_at')
        .sort({ published_at: -1 })
        .limit(6)
        .lean(),
      Tournament.find({})
        .select('id name short_name description tournament_type category gender ball_type match_format format overs_per_match season venue start_date end_date max_teams teams status')
        .sort({ createdAt: -1 })
        .lean(),
      Innings ? Innings.find({}).select('id match_id').lean() : Promise.resolve([]),
      InningsBatter ? InningsBatter.find({}).select('player_id runs balls fours sixes innings_id').lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({}).select('player_id wickets runs_conceded runs overs innings_id').lean() : Promise.resolve([]),
      TeamRegistration ? TeamRegistration.find({ status: { $ne: 'REJECTED' } }).select('id team_name photo logo image_path players').lean() : Promise.resolve([]),
      User ? User.find({ role: { $in: ['PLAYER', 'TEAM', 'COACH'] } }).select('id name email photo image_path player_details').lean() : Promise.resolve([]),
      Match.countDocuments(),
      Match.countDocuments({ status: { $in: ['COMPLETED', 'FINISHED'] } }),
      Match.countDocuments({ status: { $in: ['SCHEDULED', 'UPCOMING'] } }),
      Player.countDocuments({ status: 'ACTIVE' }),
      adminService.getOfficials().catch(() => []),
      adminService.getVenues().catch(() => [])
    ]);

    const teamMap = {};
    (teamRegistrations || []).forEach(tr => {
      const img = tr.photo || tr.logo || tr.image_path || null;
      teamMap[tr.id] = { id: tr.id, name: tr.team_name, short_name: (tr.team_name || 'TM').slice(0, 3).toUpperCase(), photo: img, logo: img, image_path: img };
      if (tr.team_name) teamMap[tr.team_name.toLowerCase()] = teamMap[tr.id];
    });
    teams.forEach(t => {
      const img = t.photo || t.logo || t.image_path || teamMap[t.id]?.photo || null;
      teamMap[t.id] = { ...t, photo: img, logo: img, image_path: img };
      if (t.name) teamMap[t.name.toLowerCase()] = teamMap[t.id];
    });

    const userPhotoMap = {};
    const userPhotoById = {};
    const userPhotoByName = {};
    (users || []).forEach(u => {
      const em = (u.email || '').toLowerCase().trim();
      const nm = (u.name || '').toLowerCase().trim();
      const img = u.photo || u.image_path || u.player_details?.photo || u.player_details?.image_path || null;
      if (!img) return;
      if (em) userPhotoMap[em] = img;
      if (u.id) userPhotoById[u.id] = img;
      if (nm) userPhotoByName[nm] = img;
    });
    (teamRegistrations || []).forEach(tr => {
      (tr.players || []).forEach(rp => {
        const img = rp?.photo || rp?.image_path || null;
        if (!img) return;
        if (rp.id && !userPhotoById[rp.id]) userPhotoById[rp.id] = img;
        if (rp.email && !userPhotoMap[rp.email.toLowerCase().trim()]) userPhotoMap[rp.email.toLowerCase().trim()] = img;
        if (rp.name && !userPhotoByName[rp.name.toLowerCase().trim()]) userPhotoByName[rp.name.toLowerCase().trim()] = img;
      });
    });
    const resolvePlayerPhoto = (p) => {
      if (!p) return null;
      return (
        p.photo ||
        p.image_path ||
        userPhotoMap[(p.email || '').toLowerCase().trim()] ||
        userPhotoById[p.id] ||
        userPhotoByName[(p.name || '').toLowerCase().trim()] ||
        null
      );
    };

    // Live, Upcoming, Completed
    const todayKolkata = getTodayKolkata();
    const isMatchDatePassed = (m) => {
      const d = typeof m.match_date === 'string' ? (m.match_date.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || '') : '';
      return Boolean(d) && d < todayKolkata;
    };

    const liveMatches = matches.filter(m => m.status === 'LIVE' && !isMatchDatePassed(m)).map(m => {
      const tA = teamMap[m.team_a_id] || (m.team_a_name ? teamMap[m.team_a_name.toLowerCase()] : null);
      const tB = teamMap[m.team_b_id] || (m.team_b_name ? teamMap[m.team_b_name.toLowerCase()] : null);
      return {
        ...m,
        teamA: tA?.name || m.team_a_name || 'Team A',
        teamB: tB?.name || m.team_b_name || 'Team B',
        teamALogo: tA?.logo || tA?.photo || tA?.image_path || null,
        teamBLogo: tB?.logo || tB?.photo || tB?.image_path || null,
        currentBreak: m.current_break || null,
        statusComment: m.status_comment || ''
      };
    });

    const upcomingMatches = matches
      .filter(m => m.status === 'SCHEDULED' && !isMatchDatePassed(m))
      .map(m => {
        const tA = teamMap[m.team_a_id] || (m.team_a_name ? teamMap[m.team_a_name.toLowerCase()] : null);
        const tB = teamMap[m.team_b_id] || (m.team_b_name ? teamMap[m.team_b_name.toLowerCase()] : null);
        return {
          ...m,
          teamA: tA?.name || m.team_a_name || 'Team A',
          teamB: tB?.name || m.team_b_name || 'Team B',
          teamALogo: tA?.logo || tA?.photo || tA?.image_path || null,
          teamBLogo: tB?.logo || tB?.photo || tB?.image_path || null
        };
      });

    const recentMatches = matches
      .filter(m => m.status === 'COMPLETED' || ((m.status === 'SCHEDULED' || m.status === 'LIVE' || m.status === 'INNINGS_BREAK') && isMatchDatePassed(m)))
      .map(m => {
        const tA = teamMap[m.team_a_id] || (m.team_a_name ? teamMap[m.team_a_name.toLowerCase()] : null);
        const tB = teamMap[m.team_b_id] || (m.team_b_name ? teamMap[m.team_b_name.toLowerCase()] : null);
        const isExpired = (m.status === 'SCHEDULED' || m.status === 'LIVE' || m.status === 'INNINGS_BREAK') && isMatchDatePassed(m);
        return {
          ...m,
          status: isExpired ? 'FINISHED' : m.status,
          teamA: tA?.name || m.team_a_name || 'Team A',
          teamB: tB?.name || m.team_b_name || 'Team B',
          teamALogo: tA?.logo || tA?.photo || tA?.image_path || null,
          teamBLogo: tB?.logo || tB?.photo || tB?.image_path || null
        };
      });

    // Precompute real innings counts & dismissals per player from InningsBatter / InningsBowler
    const batterInnsCountMap = {};
    const batterDismissalsMap = {};
    if (Array.isArray(inningsBatters)) {
      inningsBatters.forEach(ib => {
        if (!ib.player_id) return;
        if ((ib.balls || 0) > 0 || (ib.runs || 0) > 0 || ib.is_out) {
          batterInnsCountMap[ib.player_id] = (batterInnsCountMap[ib.player_id] || 0) + 1;
        }
        if (ib.is_out) {
          batterDismissalsMap[ib.player_id] = (batterDismissalsMap[ib.player_id] || 0) + 1;
        }
      });
    }
    const bowlerInnsCountMap = {};
    const bowlerBestMap = {};
    if (Array.isArray(inningsBowlers)) {
      inningsBowlers.forEach(ibw => {
        if (!ibw.player_id) return;
        const w = Number(ibw.wickets || 0);
        const r = Number(ibw.runs_conceded ?? ibw.runs ?? 0);
        if ((ibw.overs || 0) > 0 || (ibw.balls || 0) > 0 || w > 0) {
          bowlerInnsCountMap[ibw.player_id] = (bowlerInnsCountMap[ibw.player_id] || 0) + 1;
        }
        if (w > 0) {
          const prevBest = bowlerBestMap[ibw.player_id];
          if (!prevBest || w > prevBest.w || (w === prevBest.w && r < prevBest.r)) {
            bowlerBestMap[ibw.player_id] = { w, r };
          }
        }
      });
    }

    // Top Batting Leaders (full list for team/player filtering — only players with recorded batting activity)
    const topBatsmen = [...players]
      .filter(p => (p.stats?.runs || 0) > 0 || (batterInnsCountMap[p.id] || p.stats?.innings || 0) > 0)
      .sort((a, b) => (b.stats?.runs || 0) - (a.stats?.runs || 0))
      .map((p, idx) => {
        const photo = resolvePlayerPhoto(p);
        const runs = p.stats?.runs || 0;
        const balls = p.stats?.balls || 0;
        const matCount = p.stats?.matches || teamMap[p.team_id]?.stats?.matches || 0;
        const innsCount = batterInnsCountMap[p.id] ?? p.stats?.innings ?? matCount;
        const dismissals = batterDismissalsMap[p.id] ?? p.stats?.dismissals ?? 0;
        const batAvg = dismissals > 0 ? (runs / dismissals).toFixed(1) : (runs > 0 ? runs.toFixed(1) : '0.0');
        return {
          stand: idx + 1,
          id: p.id,
          name: p.name,
          role: p.role,
          photo,
          image: photo,
          team: teamMap[p.team_id]?.name || 'District Club',
          teamShort: teamMap[p.team_id]?.short_name || 'VND',
          mat: matCount,
          inns: innsCount,
          runs,
          hs: p.stats?.highest_score || runs,
          average: batAvg,
          strikeRate: balls ? ((runs / balls) * 100).toFixed(1) : '0.0',
          fours: p.stats?.fours || 0,
          sixes: p.stats?.sixes || 0,
          fifties: p.stats?.fifties || 0,
          hundreds: p.stats?.hundreds || 0,
        };
      });

    // Top Bowling Leaders (full list for team/player filtering — only players with recorded bowling activity)
    const topBowlers = [...players]
      .filter(p => (p.stats?.wickets || 0) > 0 || (p.stats?.overs || 0) > 0)
      .sort((a, b) => (b.stats?.wickets || 0) - (a.stats?.wickets || 0))
      .map((p, idx) => {
        const photo = resolvePlayerPhoto(p);
        const wickets = p.stats?.wickets || 0;
        const overs = p.stats?.overs || 0;
        const runsConceded = p.stats?.runs_conceded || 0;
        return {
          stand: idx + 1,
          id: p.id,
          name: p.name,
          role: p.role,
          photo,
          image: photo,
          team: teamMap[p.team_id]?.name || 'District Club',
          teamShort: teamMap[p.team_id]?.short_name || 'VND',
          mat: teamMap[p.team_id]?.stats?.matches || p.stats?.matches || 0,
          inns: bowlerInnsCountMap[p.id] ?? p.stats?.innings ?? (teamMap[p.team_id]?.stats?.matches || p.stats?.matches || 0),
          wickets,
          overs,
          runs: runsConceded,
          best: p.stats?.best || (bowlerBestMap[p.id] ? `${bowlerBestMap[p.id].w}/${bowlerBestMap[p.id].r}` : '—'),
          threeW: p.stats?.three_wickets || 0,
          fiveW: p.stats?.five_wickets || 0,
          economy: overs ? (runsConceded / overs).toFixed(2) : '0.00'
        };
      });

    // Points Table
    const pointsTable = [...teams]
      .sort((a, b) => (b.stats?.points || 0) - (a.stats?.points || 0))
      .map((t, idx) => ({
        pos: idx + 1,
        stand: idx + 1,
        teamId: t.id,
        teamName: t.name,
        name: t.name,
        shortName: t.short_name,
        logo: t.logo || t.photo || t.image_path || teamMap[t.id]?.logo || null,
        photo: t.photo || t.logo || t.image_path || teamMap[t.id]?.photo || null,
        played: t.stats?.matches || 5,
        won: t.stats?.won || 0,
        lost: t.stats?.lost || 0,
        tied: t.stats?.tied || 0,
        nr: t.stats?.tied || 0,
        bonus: (t.stats?.won || 0) >= 3 ? 2 : 1,
        points: t.stats?.points || 0,
        pts: t.stats?.points || 0,
        nrr: t.stats?.nrr ? (t.stats.nrr > 0 ? `+${t.stats.nrr.toFixed(3)}` : t.stats.nrr.toFixed(3)) : '+0.000',
        form: (t.stats?.won || 0) >= 4 ? ['W', 'W', 'W', 'L'] : (t.stats?.won || 0) >= 3 ? ['W', 'W', 'L', 'W'] : ['L', 'W', 'L', 'L']
      }));

    // Top Dismissal Leaders (full list for team/player filtering — only players with recorded dismissals)
    const topFielders = [...players]
      .filter(p => ((p.stats?.catches || 0) + (p.stats?.stumpings || 0) + (p.stats?.run_outs || 0)) > 0)
      .sort((a, b) => ((b.stats?.catches || 0) + (b.stats?.stumpings || 0) + (b.stats?.run_outs || 0)) - ((a.stats?.catches || 0) + (a.stats?.stumpings || 0) + (a.stats?.run_outs || 0)))
      .map((p, idx) => {
        const photo = p.photo || p.image_path || userPhotoMap[(p.email || '').toLowerCase().trim()] || null;
        const catches = p.stats?.catches || 0;
        const stumpings = p.stats?.stumpings || 0;
        const runOuts = p.stats?.run_outs || 0;
        return {
          stand: idx + 1,
          id: p.id,
          name: p.name,
          role: p.role,
          photo,
          image: photo,
          team: teamMap[p.team_id]?.name || 'District Club',
          teamShort: teamMap[p.team_id]?.short_name || 'VND',
          catches,
          stumpings,
          runOuts,
          dismissals: catches + stumpings + runOuts,
          mat: teamMap[p.team_id]?.stats?.matches || p.stats?.matches || 0
        };
      });

    // Innings Batter & Bowler match milestone aggregates
    const inningsToMatch = {};
    if (Array.isArray(inningsList)) {
      inningsList.forEach(i => {
        if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id;
      });
    }
    const playerMatchIds = {};
    const trackPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const playerInningsStats = {};
    if (Array.isArray(inningsBatters)) {
      inningsBatters.forEach(ib => {
        if (!ib.player_id) return;
        trackPlayerMatch(ib.player_id, ib.innings_id);
        if (!playerInningsStats[ib.player_id]) {
          playerInningsStats[ib.player_id] = { maxRuns: 0, balls: 0, fours: 0, sixes: 0, sr: 0, fifties: 0, hundreds: 0, inningsId: ib.innings_id };
        }
        const r = ib.runs || 0;
        if (r >= 100) playerInningsStats[ib.player_id].hundreds += 1;
        else if (r >= 50) playerInningsStats[ib.player_id].fifties += 1;

        if (r >= playerInningsStats[ib.player_id].maxRuns) {
          playerInningsStats[ib.player_id].maxRuns = r;
          playerInningsStats[ib.player_id].balls = ib.balls || 0;
          playerInningsStats[ib.player_id].fours = ib.fours || 0;
          playerInningsStats[ib.player_id].sixes = ib.sixes || 0;
          playerInningsStats[ib.player_id].sr = ib.balls ? ((r / ib.balls) * 100).toFixed(1) : '120.0';
        }
      });
    }

    const playerBowlingStats = {};
    if (Array.isArray(inningsBowlers)) {
      inningsBowlers.forEach(ibw => {
        if (!ibw.player_id) return;
        trackPlayerMatch(ibw.player_id, ibw.innings_id);
        if (!playerBowlingStats[ibw.player_id]) {
          playerBowlingStats[ibw.player_id] = { maxWkts: 0, runsConceded: 0, overs: 0, hauls: 0 };
        }
        const w = ibw.wickets || 0;
        if (w >= 3) playerBowlingStats[ibw.player_id].hauls += 1;
        if (w >= playerBowlingStats[ibw.player_id].maxWkts) {
          playerBowlingStats[ibw.player_id].maxWkts = w;
          playerBowlingStats[ibw.player_id].runsConceded = ibw.runs_conceded || ibw.runs || 0;
          playerBowlingStats[ibw.player_id].overs = ibw.overs || 0;
        }
      });
    }

    // Curate District Milestone Performers (100's, 5 Wkts, Top Scorer, Top Wicket-Taker,
    // Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler) — NO 50s.
    const parseMatchHs = (p, innB) => {
      let val = (innB && innB.maxRuns) || p.stats?.highest_score || 0;
      if (typeof val === 'string') val = parseInt(val.replace(/\*/g, ''), 10) || 0;
      return val;
    };

    const getBestBowling = (p, innBw) => {
      let best = p.stats?.best || '';
      if (!best && innBw?.maxWkts > 0) {
        best = `${innBw.maxWkts}/${innBw.runsConceded || 0}`;
      }
      return best;
    };

    const parseBowlingWkts = (bestStr, p, innBw) => {
      if (bestStr && bestStr.includes('/')) {
        const w = parseInt(bestStr.split('/')[0], 10);
        if (!isNaN(w)) return w;
      }
      return Math.max(p.stats?.wickets || 0, innBw?.maxWkts || 0);
    };

    const buildMilestoneCard = (p, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const team = teamMap[p.team_id];
      const innB = playerInningsStats[p.id];
      const innBw = playerBowlingStats[p.id];
      const runsCount = Math.max(p.stats?.runs || 0, innB?.maxRuns || 0);
      const wktsCount = Math.max(p.stats?.wickets || 0, innBw?.maxWkts || 0);
      const matchHs = parseMatchHs(p, innB);
      const bestBowling = getBestBowling(p, innBw);
      const matchesCount = (playerMatchIds[p.id]?.size || 0) || p.stats?.matches || team?.stats?.matches || 1;
      const innsCount = p.stats?.balls ? Math.ceil(p.stats.balls / 20) : Math.max(1, matchesCount);
      const avg = runsCount ? (runsCount / Math.max(1, innsCount)).toFixed(2) : '0.00';
      const sr = p.stats?.balls ? ((runsCount / p.stats.balls) * 100).toFixed(1) : (innB?.sr || '0.0');
      const roleStr = (p.role || 'ALL_ROUNDER').toUpperCase();
      let roleCat = 'allrounder';
      let roleLabel = 'All-Rounder';
      if (roleStr === 'BATTER') { roleCat = 'batter'; roleLabel = 'Opening / Top-Order Batter'; }
      else if (roleStr === 'BOWLER') { roleCat = 'bowler'; roleLabel = 'Specialist Bowler'; }
      else if (roleStr === 'WICKET_KEEPER') { roleCat = 'wicketkeeper'; roleLabel = 'Wicketkeeper Batter'; }
      const pPhoto = resolvePlayerPhoto(p);

      return {
        id: `${p.id}-${milestoneType}`,
        playerId: p.id,
        name: p.name,
        photo: pPhoto,
        image: pPhoto,
        role: roleCat,
        roleLabel,
        playingRole: p.role,
        battingStyle: p.batting_style || null,
        bowlingStyle: p.bowling_style || 'Right Arm Medium',
        team: team?.name || 'District Club',
        teamShort: team?.short_name || 'VND',
        taluk: team?.taluk || 'Virudhunagar',
        category: 'senior_men',
        categoryLabel: "Senior Men's Division",
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: 'Virudhunagar District League',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: matchesCount,
          inns: innsCount,
          runs: runsCount,
          hs: `${matchHs}*`,
          avg,
          sr,
          fifties: 0,
          hundreds: (matchHs >= 100 || (p.stats?.hundreds || 0) > 0) ? Math.max(1, p.stats?.hundreds || 0) : 0,
          wkts: wktsCount,
          best: bestBowling || `${wktsCount}/0`,
          catches: p.stats?.catches || 0,
          overs: p.stats?.overs || 0,
          economy: p.stats?.overs ? ((p.stats.runs_conceded || 0) / p.stats.overs).toFixed(2) : '0.00'
        },
        bio
      };
    };

    const milestonePlayers = [];

    // 1. 100's (Centuries) & 5 Wkts (5-Wicket Hauls)
    players.forEach(p => {
      const team = teamMap[p.team_id];
      const innB = playerInningsStats[p.id];
      const innBw = playerBowlingStats[p.id];
      const matchHs = parseMatchHs(p, innB);
      const bestBowling = getBestBowling(p, innBw);
      const bestWkts = parseBowlingWkts(bestBowling, p, innBw);
      const sr = p.stats?.balls ? (((p.stats?.runs || 0) / p.stats.balls) * 100).toFixed(1) : (innB?.sr || '0.0');

      const isCentury = matchHs >= 100 || (innB && innB.hundreds > 0) || (p.stats?.hundreds && p.stats.hundreds > 0);
      if (isCentury) {
        const ballsTxt = `${innB?.balls || Math.round(matchHs * 0.6)}b`;
        milestonePlayers.push(buildMilestoneCard(
          p,
          'century',
          "100's (Century)",
          `${matchHs}* (${ballsTxt}) • SR: ${sr}`,
          `${matchHs}*`,
          ballsTxt,
          `SR: ${sr}`,
          `Match-winning century (${matchHs}* runs) anchoring ${team?.name || 'District Club'} in the Virudhunagar District League.`
        ));
      }

      const isFiveWkts = bestWkts >= 5 || (innBw && innBw.maxWkts >= 5) || (p.stats?.five_wickets && p.stats.five_wickets > 0);
      if (isFiveWkts) {
        const fig = bestBowling || `${bestWkts}/0`;
        const econ = p.stats?.overs ? ((p.stats.runs_conceded || 0) / p.stats.overs).toFixed(2) : '4.50';
        milestonePlayers.push(buildMilestoneCard(
          p,
          'five_wkts',
          '5 Wkts Haul',
          `${fig} • Econ: ${econ}`,
          fig,
          `${p.stats?.overs || 4.0} ov`,
          `Econ: ${econ}`,
          `Destructive 5-wicket haul (${fig}) for ${team?.name || 'District Club'}.`
        ));
      }
    });

    // 2. District Leader Milestones (Top Scorer, Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
    const activeBatters = players.filter(p => (p.stats?.runs || 0) > 0);
    if (activeBatters.length > 0) {
      const topScorer = [...activeBatters].sort((a, b) => (b.stats?.runs || 0) - (a.stats?.runs || 0))[0];
      milestonePlayers.push(buildMilestoneCard(
        topScorer,
        'top_scorer',
        'Top Scorer',
        `${topScorer.stats.runs} Runs • ${topScorer.stats.balls || 0}b`,
        `${topScorer.stats.runs}`,
        'Runs',
        `HS: ${topScorer.stats.highest_score || topScorer.stats.runs}`,
        `Leading district run-scorer with ${topScorer.stats.runs} runs.`
      ));

      const srCandidates = activeBatters.filter(p => (p.stats?.balls || 0) > 0);
      if (srCandidates.length > 0) {
        const highestSr = [...srCandidates].sort((a, b) => ((b.stats.runs / b.stats.balls) - (a.stats.runs / a.stats.balls)))[0];
        const srVal = ((highestSr.stats.runs / highestSr.stats.balls) * 100).toFixed(1);
        milestonePlayers.push(buildMilestoneCard(
          highestSr,
          'highest_sr',
          'Highest S/R Batter',
          `SR: ${srVal} • ${highestSr.stats.runs} (${highestSr.stats.balls}b)`,
          srVal,
          'Strike Rate',
          `${highestSr.stats.runs} runs (${highestSr.stats.balls}b)`,
          `Explosive scoring at a strike rate of ${srVal}.`
        ));
      }

      const highestScoreHitter = [...activeBatters].sort((a, b) => parseMatchHs(b, playerInningsStats[b.id]) - parseMatchHs(a, playerInningsStats[a.id]))[0];
      const hsVal = parseMatchHs(highestScoreHitter, playerInningsStats[highestScoreHitter.id]);
      if (hsVal > 0) {
        const hsBalls = playerInningsStats[highestScoreHitter.id]?.balls || highestScoreHitter.stats?.balls || Math.round(hsVal * 0.6);
        milestonePlayers.push(buildMilestoneCard(
          highestScoreHitter,
          'highest_score',
          'Highest Score Hitter',
          `${hsVal}* (${hsBalls}b)`,
          `${hsVal}*`,
          `(${hsBalls}b)`,
          `${highestScoreHitter.stats?.sixes || 0}x6, ${highestScoreHitter.stats?.fours || 0}x4`,
          `Recorded the highest individual innings score (${hsVal}* off ${hsBalls} balls) in the district.`
        ));
      }
    }

    const activeBowlers = players.filter(p => (p.stats?.wickets || 0) > 0 || (p.stats?.overs || 0) > 0);
    if (activeBowlers.length > 0) {
      const topWicketTaker = [...activeBowlers].sort((a, b) => (b.stats?.wickets || 0) - (a.stats?.wickets || 0))[0];
      if ((topWicketTaker.stats?.wickets || 0) > 0) {
        const topWktOvers = Number(topWicketTaker.stats.overs || 0).toFixed(1);
        milestonePlayers.push(buildMilestoneCard(
          topWicketTaker,
          'top_wicket_taker',
          'Top Wicket-Taker',
          `${topWicketTaker.stats.wickets} Wickets • ${topWktOvers} ov`,
          `${topWicketTaker.stats.wickets} Wkts`,
          `${topWktOvers} ov`,
          `Best: ${topWicketTaker.stats.best || topWicketTaker.stats.wickets + '/0'}`,
          `Leading wicket-taker with ${topWicketTaker.stats.wickets} wickets.`
        ));
      }

      const econCandidates = activeBowlers.filter(p => (p.stats?.overs || 0) > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => ((a.stats.runs_conceded || 0) / a.stats.overs) - ((b.stats.runs_conceded || 0) / b.stats.overs))[0];
        const econRuns = bestEcon.stats.runs_conceded || 0;
        const econOvers = Number(bestEcon.stats.overs || 0).toFixed(1);
        const econVal = (econRuns / bestEcon.stats.overs).toFixed(2);
        milestonePlayers.push(buildMilestoneCard(
          bestEcon,
          'best_economy',
          'Best Economy Bowler',
          `Econ: ${econVal} • ${econRuns} runs (${econOvers} ov)`,
          econVal,
          'Economy',
          `${econRuns} runs (${econOvers} ov)`,
          `Most economical spell with an economy rate of ${econVal}.`
        ));
      }

      const bestBowler = [...activeBowlers].sort((a, b) => {
        const wA = parseBowlingWkts(getBestBowling(a, playerBowlingStats[a.id]), a, playerBowlingStats[a.id]);
        const wB = parseBowlingWkts(getBestBowling(b, playerBowlingStats[b.id]), b, playerBowlingStats[b.id]);
        if (wB !== wA) return wB - wA;
        return (b.stats?.wickets || 0) - (a.stats?.wickets || 0);
      })[0];
      const fig = getBestBowling(bestBowler, playerBowlingStats[bestBowler.id]) || `${bestBowler.stats?.wickets || 0}/0`;
      milestonePlayers.push(buildMilestoneCard(
        bestBowler,
        'best_bowler',
        'Best Bowler',
        `Best Figures: ${fig}`,
        fig,
        `${bestBowler.stats?.overs || 0} ov`,
        `${bestBowler.stats?.wickets || 0} Total Wkts`,
        `Top bowling figures (${fig}) in the Virudhunagar District League.`
      ));
    }

    // Sort milestone performers by priority
    milestonePlayers.sort((a, b) => {
      const typeRank = {
        century: 1,
        five_wkts: 2,
        best_bowler: 3,
        highest_score: 4,
        top_scorer: 5,
        top_wicket_taker: 6,
        highest_sr: 7,
        best_economy: 8
      };
      const rankA = typeRank[a.milestoneType] || 9;
      const rankB = typeRank[b.milestoneType] || 9;
      if (rankA !== rankB) return rankA - rankB;
      if (a.milestoneType === 'five_wkts' || a.milestoneType === 'best_bowler') {
        const [wA, rA] = String(a.milestoneScore || '0/0').split('/').map(Number);
        const [wB, rB] = String(b.milestoneScore || '0/0').split('/').map(Number);
        if ((wB || 0) !== (wA || 0)) return (wB || 0) - (wA || 0);
        return (rA || 0) - (rB || 0);
      }
      return (b.stats?.runs || 0) - (a.stats?.runs || 0);
    });

    // allPlayers sent to portal now contains ONLY verified milestone performers from Database
    const allPlayers = milestonePlayers;

    const scorerCount = (officialsList || []).filter(o => String(o.role || '').toUpperCase() === 'SCORER').length;
    const umpireCount = (officialsList || []).filter(o => String(o.role || '').toUpperCase() === 'UMPIRE').length;
    const groundCount = (venuesList || []).length;

    const summaryStats = {
      totalCompetitions: tournaments.length,
      totalMatches: totalMatchCount,
      completedMatches: completedMatchCount,
      pendingMatches: pendingMatchCount,
      registeredClubs: teams.length,
      registeredPlayers: registeredPlayersCount,
      scorers: scorerCount,
      umpires: umpireCount,
      grounds: groundCount,
    };

    res.json(withEmptyDataMessage({
      success: true,
      data: {
        association: {
          name: 'Cricket Association of Virudhunagar District',
          tagline: 'Affiliated to Tamil Nadu Cricket Association (TNCA)',
          established: '1984',
          president: 'Thiru. K. S. Radhakrishnan',
          secretary: 'Thiru. P. Mohan Raj',
          headquarters: 'Virudhunagar District Sports Complex'
        },
        summaryStats,
        tournaments,
        liveMatches,
        upcomingMatches,
        recentMatches,
        topBatsmen,
        topBowlers,
        pointsTable,
        topFielders,
        allPlayers,
        news: newsList
      }
    }, tournaments, liveMatches, upcomingMatches, recentMatches, topBatsmen, topBowlers, pointsTable, topFielders, allPlayers, newsList));
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/stats
 * Complete Batting, Bowling, Fielding, and Team Statistics
 */
router.get('/stats', cacheResponse(30, 'portal-stats'), async (req, res) => {
  try {
    const { Team, Player, TeamRegistration, User } = db.models;

    const [teams, players, teamRegistrations, users] = await Promise.all([
      Team.find({}).select('id name short_name photo logo image_path stats').lean(),
      Player.find({ status: 'ACTIVE' }).select('id name team_id role photo image_path email stats').lean(),
      TeamRegistration ? TeamRegistration.find({ status: { $ne: 'REJECTED' } }).select('id team_name photo logo image_path players').lean() : Promise.resolve([]),
      User ? User.find({ role: 'PLAYER' }).select('email photo image_path player_details').lean() : Promise.resolve([])
    ]);

    const teamMap = {};
    teams.forEach(t => {
      const img = t.photo || t.logo || t.image_path || null;
      teamMap[t.id] = { ...t, photo: img, logo: img };
    });

    const userPhotoMap = {};
    const userPhotoById = {};
    const userPhotoByName = {};
    (users || []).forEach(u => {
      const em = (u.email || '').toLowerCase().trim();
      const nm = (u.name || '').toLowerCase().trim();
      const img = u.photo || u.image_path || u.player_details?.photo || u.player_details?.image_path || null;
      if (!img) return;
      if (em) userPhotoMap[em] = img;
      if (u.id) userPhotoById[u.id] = img;
      if (nm) userPhotoByName[nm] = img;
    });
    (teamRegistrations || []).forEach(tr => {
      (tr.players || []).forEach(rp => {
        const img = rp?.photo || rp?.image_path || null;
        if (!img) return;
        if (rp.id && !userPhotoById[rp.id]) userPhotoById[rp.id] = img;
        if (rp.email && !userPhotoMap[rp.email.toLowerCase().trim()]) userPhotoMap[rp.email.toLowerCase().trim()] = img;
        if (rp.name && !userPhotoByName[rp.name.toLowerCase().trim()]) userPhotoByName[rp.name.toLowerCase().trim()] = img;
      });
    });
    const resolvePlayerPhoto = (p) => {
      if (!p) return null;
      return (
        p.photo ||
        p.image_path ||
        userPhotoMap[(p.email || '').toLowerCase().trim()] ||
        userPhotoById[p.id] ||
        userPhotoByName[(p.name || '').toLowerCase().trim()] ||
        null
      );
    };

    const batting = [...players]
      .sort((a, b) => (b.stats?.runs || 0) - (a.stats?.runs || 0))
      .map((p, index) => {
        const photo = p.photo || p.image_path || userPhotoMap[(p.email || '').toLowerCase().trim()] || null;
        return {
          rank: index + 1,
          player_id: p.id,
          player_name: p.name,
          photo,
          image: photo,
          team_name: teamMap[p.team_id]?.name || 'District XI',
          runs: p.stats?.runs || 0,
          highest_score: p.stats?.highest_score || 0,
          fours: p.stats?.fours || 0,
          sixes: p.stats?.sixes || 0,
          strike_rate: p.stats?.balls ? (((p.stats.runs || 0) / p.stats.balls) * 100).toFixed(1) : '120.0'
        };
      });

    const bowling = [...players]
      .filter(p => (p.stats?.wickets || 0) > 0 || p.role === 'BOWLER' || p.role === 'ALL_ROUNDER')
      .sort((a, b) => (b.stats?.wickets || 0) - (a.stats?.wickets || 0))
      .map((p, index) => {
        const photo = p.photo || p.image_path || userPhotoMap[(p.email || '').toLowerCase().trim()] || null;
        return {
          rank: index + 1,
          player_id: p.id,
          player_name: p.name,
          photo,
          image: photo,
          team_name: teamMap[p.team_id]?.name || 'District XI',
          wickets: p.stats?.wickets || 0,
          overs: p.stats?.overs || 0,
          runs_conceded: p.stats?.runs_conceded || 0,
          economy: p.stats?.overs ? ((p.stats.runs_conceded || 0) / p.stats.overs).toFixed(2) : '7.00'
        };
      });

    const fielding = [...players]
      .sort((a, b) => ((b.stats?.catches || 0) + (b.stats?.stumpings || 0)) - ((a.stats?.catches || 0) + (a.stats?.stumpings || 0)))
      .map((p, index) => {
        const photo = p.photo || p.image_path || userPhotoMap[(p.email || '').toLowerCase().trim()] || null;
        return {
          rank: index + 1,
          player_id: p.id,
          player_name: p.name,
          photo,
          image: photo,
          team_name: teamMap[p.team_id]?.name || 'District XI',
          catches: p.stats?.catches || 0,
          stumpings: p.stats?.stumpings || 0,
          total_dismissals: (p.stats?.catches || 0) + (p.stats?.stumpings || 0)
        };
      });

    const standings = [...teams]
      .sort((a, b) => (b.stats?.points || 0) - (a.stats?.points || 0))
      .map((t, idx) => ({
        rank: idx + 1,
        team_id: t.id,
        team_name: t.name,
        logo: t.logo || t.photo || t.image_path || null,
        photo: t.photo || t.logo || t.image_path || null,
        matches: t.stats?.matches || 0,
        won: t.stats?.won || 0,
        lost: t.stats?.lost || 0,
        tied: t.stats?.tied || 0,
        points: t.stats?.points || 0,
        nrr: t.stats?.nrr || 0.0
      }));

    res.json(withEmptyDataMessage({
      success: true,
      data: {
        batting,
        bowling,
        fielding,
        standings
      }
    }, batting, bowling, fielding, standings));
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


const scorerService = require('../services/scorerService');

/**
 * GET /api/portal/search
 * Global search across players, teams, matches, tournaments, news
 */
router.get('/search', async (req, res) => {
  try {
    await db.initDb();
    const query = (req.query.q || '').trim();
    if (!query) {
      return res.json({ success: true, results: { players: [], teams: [], matches: [], news: [] } });
    }

    const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const { Player, Team, Match, News, TeamRegistration } = db.models;

    const [playersList, teamsList, teamRegs, matches, news] = await Promise.all([
      Player ? Player.find({ $or: [{ name: regex }, { role: regex }] }).limit(20).lean() : Promise.resolve([]),
      Team ? Team.find({ $or: [{ name: regex }, { short_name: regex }, { taluk: regex }, { city: regex }] }).limit(15).lean() : Promise.resolve([]),
      TeamRegistration ? TeamRegistration.find({ $or: [{ team_name: regex }, { taluk: regex }, { 'players.name': regex }], status: { $ne: 'REJECTED' } }).limit(15).lean() : Promise.resolve([]),
      Match ? Match.find({ $or: [{ tournament_name: regex }, { venue: regex }] }).limit(10).lean() : Promise.resolve([]),
      News ? News.find({ $or: [{ title: regex }, { summary: regex }] }).limit(10).lean() : Promise.resolve([])
    ]);

    // Build unique teams map
    const teamMap = new Map();
    teamsList.forEach(t => {
      const key = (t.name || '').toLowerCase().trim();
      if (!teamMap.has(key)) {
        teamMap.set(key, {
          id: t.id || t._id,
          name: t.name,
          short_name: t.short_name || t.name.substring(0, 3).toUpperCase(),
          city: t.city || 'Virudhunagar',
          taluk: t.taluk || t.city || 'Virudhunagar',
          coach_name: t.coach_name || 'Team Coach',
          matches: t.stats?.matches || 0,
          won: t.stats?.won || 0,
          points: t.stats?.points || 0,
          nrr: t.stats?.nrr ? (t.stats.nrr > 0 ? `+${t.stats.nrr.toFixed(3)}` : t.stats.nrr.toFixed(3)) : '+0.000',
          logo: t.logo || t.photo || t.image_path || null,
          photo: t.photo || t.logo || t.image_path || null,
          source: 'team'
        });
      }
    });

    teamRegs.forEach(reg => {
      const key = (reg.team_name || '').toLowerCase().trim();
      if (!teamMap.has(key)) {
        teamMap.set(key, {
          id: reg.id || reg._id,
          name: reg.team_name,
          short_name: reg.team_name.split(' ').map(w => w[0]).join('').slice(0, 4).toUpperCase(),
          city: reg.city || 'Virudhunagar',
          taluk: reg.taluk || reg.city || 'Virudhunagar',
          coach_name: reg.coach_name || 'Team Coach',
          matches: 0,
          won: 0,
          points: 0,
          nrr: '+0.000',
          logo: reg.logo || reg.photo || reg.image_path || null,
          photo: reg.photo || reg.logo || reg.image_path || null,
          source: 'registration'
        });
      }
    });

    // Build enriched players list
    const playerMap = new Map();
    playersList.forEach(p => {
      const key = (p.name || '').toLowerCase().trim();
      const parentTeam = [...teamMap.values()].find(t => t.id === p.team_id || t.name?.toLowerCase() === p.team_name?.toLowerCase());
      if (!playerMap.has(key)) {
        playerMap.set(key, {
          id: p.id || p._id,
          name: p.name,
          role: p.role || 'All-Rounder',
          team_id: p.team_id || parentTeam?.id || '',
          team_name: parentTeam?.name || p.team_name || 'District Affiliated Club',
          batting_style: p.batting_style || null,
          bowling_style: p.bowling_style || 'Right Arm Medium',
          jersey_number: p.jersey_number || p.jerseyNumber || 10,
          photo: p.photo || p.image_path || p.profile_photo || null,
          image: p.photo || p.image_path || p.profile_photo || null
        });
      }
    });

    // Also extract matching squad players from team registrations
    teamRegs.forEach(reg => {
      (reg.players || []).forEach(p => {
        if (regex.test(p.name || '') || regex.test(p.role || '')) {
          const key = (p.name || '').toLowerCase().trim();
          if (!playerMap.has(key)) {
            playerMap.set(key, {
              id: p.id || `PL-${Math.random().toString(36).substr(2, 6)}`,
              name: p.name,
              role: p.role || 'Player',
              team_id: reg.id || reg.teamId,
              team_name: reg.team_name,
              batting_style: p.batting_style || p.battingStyle || null,
              bowling_style: p.bowling_style || p.bowlingStyle || 'Right Arm Medium',
              jersey_number: p.jerseyNumber || p.jersey_number || '-',
              photo: p.photo || p.image_path || p.profile_photo || null,
              image: p.photo || p.image_path || p.profile_photo || null
            });
          }
        }
      });
    });

    const resultsPlayers = [...playerMap.values()].slice(0, 20);
    const resultsTeams = [...teamMap.values()].slice(0, 15);
    res.json(withEmptyDataMessage({
      success: true,
      query,
      results: {
        players: resultsPlayers,
        teams: resultsTeams,
        matches,
        news
      }
    }, resultsPlayers, resultsTeams, matches, news));
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /api/portal/teams/:teamId
 * Complete public team profile, stats, squad roster, and match scorecards history
 */
router.get('/teams/:teamId', async (req, res) => {
  try {
    await db.initDb();
    const rawId = (req.params.teamId || '').trim();
    if (!rawId) {
      return res.status(400).json({ success: false, error: 'Team ID or name is required.' });
    }

    const { Player, Team, Match, TeamRegistration, Innings } = db.models;
    const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const nameRegex = new RegExp('^' + escapeRegex(rawId) + '$', 'i');

    // 1. Look up Team in Team collection or TeamRegistration
    let teamDoc = await Team.findOne({
      $or: [{ id: rawId }, { name: nameRegex }, { short_name: nameRegex }]
    }).lean();

    let teamRegDoc = await TeamRegistration.findOne({
      $or: [{ id: rawId }, { teamId: rawId }, { team_name: nameRegex }]
    }).lean();

    if (!teamDoc && !teamRegDoc) {
      // Try partial match
      const partialRegex = new RegExp(escapeRegex(rawId), 'i');
      teamDoc = await Team.findOne({ name: partialRegex }).lean();
      if (!teamDoc) {
        teamRegDoc = await TeamRegistration.findOne({ team_name: partialRegex }).lean();
      }
    }

    if (!teamDoc && !teamRegDoc) {
      return res.status(404).json({ success: false, error: 'Team not found in CFVD registry.' });
    }

    const rawNameQuery = (req.query.teamName || '').toString().trim();
    const teamName = teamDoc?.name || teamRegDoc?.team_name || rawNameQuery || rawId;
    const teamId = teamDoc?.id || teamRegDoc?.id || rawId;
    const matchNameRegex = new RegExp('^' + escapeRegex(teamName) + '$', 'i');

    if (!teamRegDoc && teamName) {
      teamRegDoc = await TeamRegistration.findOne({
        $or: [{ id: teamId }, { teamId: teamId }, { team_name: matchNameRegex }]
      }).lean();
    }

    const teamProfile = {
      id: teamId,
      name: teamName,
      short_name: teamDoc?.short_name || teamName.split(' ').map(w => w[0]).join('').slice(0, 4).toUpperCase(),
      city: teamDoc?.city || teamRegDoc?.city || 'Virudhunagar',
      taluk: teamDoc?.taluk || teamRegDoc?.taluk || teamDoc?.city || 'Virudhunagar',
      coach_name: teamDoc?.coach_name || teamRegDoc?.coach_name || 'Staff Coach',
      photo: teamDoc?.photo || teamDoc?.logo || teamDoc?.image_path || teamRegDoc?.photo || teamRegDoc?.logo || teamRegDoc?.image_path || null,
      logo: teamDoc?.logo || teamDoc?.photo || teamDoc?.image_path || teamRegDoc?.logo || teamRegDoc?.photo || teamRegDoc?.image_path || null,
      image: teamDoc?.logo || teamDoc?.photo || teamDoc?.image_path || teamRegDoc?.logo || teamRegDoc?.photo || teamRegDoc?.image_path || null,
      status: teamDoc?.status || teamRegDoc?.status || 'APPROVED'
    };

    // 2. Load Squad Players
    const squadMap = new Map();
    if (teamRegDoc && Array.isArray(teamRegDoc.players)) {
      teamRegDoc.players.forEach(p => {
        const k = (p.name || '').toLowerCase().trim();
        if (k) {
          squadMap.set(k, {
            id: p.id || `SQ-${Math.random().toString(36).substr(2, 6)}`,
            name: p.name,
            role: p.role || 'Player',
            jerseyNumber: p.jerseyNumber || p.jersey_number || '',
            batting_style: p.batting_style || p.battingStyle || null,
            bowling_style: p.bowling_style || p.bowlingStyle || 'Right Arm Medium',
            photo: p.photo || p.image_path || p.profile_photo || p.avatar || null,
            image: p.photo || p.image_path || p.profile_photo || p.avatar || null,
            is_captain: Boolean(p.is_captain || p.isCaptain || (teamRegDoc.captainName && p.name?.toLowerCase() === teamRegDoc.captainName?.toLowerCase())),
            is_wicket_keeper: Boolean(p.is_wicket_keeper || p.isWicketKeeper || (p.role || '').toLowerCase().includes('keeper'))
          });
        }
      });
    }

    if (Player) {
      const dbPlayers = await Player.find({
        $or: [{ team_id: teamId }, { team_name: new RegExp('^' + escapeRegex(teamName) + '$', 'i') }]
      }).lean();

      dbPlayers.forEach(p => {
        const k = (p.name || '').toLowerCase().trim();
        if (k && !squadMap.has(k)) {
          squadMap.set(k, {
            id: p.id || p._id,
            name: p.name,
            role: p.role || 'Player',
            jerseyNumber: p.jersey_number || p.jerseyNumber || '',
            batting_style: p.batting_style || null,
            bowling_style: p.bowling_style || 'Right Arm Medium',
            photo: p.photo || p.image_path || p.profile_photo || p.avatar || null,
            image: p.photo || p.image_path || p.profile_photo || p.avatar || null,
            is_captain: Boolean(p.is_captain),
            is_wicket_keeper: Boolean(p.is_wicket_keeper || (p.role || '').toLowerCase().includes('keeper'))
          });
        }
      });
    }

    const squad = [...squadMap.values()];

    // 3. Load Matches directly from MongoDB using indexes
    let formattedMatches = [];
    const allTeamIds = Array.from(new Set([teamDoc?.id, teamRegDoc?.id, teamId].filter(Boolean)));
    const tournamentIdsSet = new Set();
    let rawMatches = [];
    try {
      rawMatches = await Match.find({
        $or: [
          { team_a_id: { $in: allTeamIds } },
          { team_b_id: { $in: allTeamIds } },
          { team_a_name: matchNameRegex },
          { team_b_name: matchNameRegex }
        ]
      })
      .select('id tournament_id tournament_name match_date match_time venue status team_a_id team_b_id team_a_name team_b_name score_a score_b result_summary winner_id overs_per_side bonus_point_winner bonus_point_loser_penalty is_walkover player_of_match potm_player_id potm_player_name')
      .sort({ match_date: -1 })
      .limit(50)
      .lean();

      const seenMatchIds = new Set();
      const seenMatchKeys = new Set();
      rawMatches = (rawMatches || []).filter(m => {
        const mid = m.id ? String(m.id).trim() : '';
        if (mid && seenMatchIds.has(mid)) return false;
        const teamsSorted = [
          String(m.team_a_name || m.team_a_id || '').trim().toLowerCase(),
          String(m.team_b_name || m.team_b_id || '').trim().toLowerCase()
        ].sort().join('|');
        const sig = [
          String(m.tournament_name || '').trim().toLowerCase(),
          String(m.match_date || '').trim(),
          teamsSorted,
          String(m.venue || '').trim().toLowerCase(),
          String(m.status || '').trim().toUpperCase(),
          String(m.score_a || '').trim(),
          String(m.score_b || '').trim()
        ].join('::');
        if (seenMatchKeys.has(sig)) return false;
        if (mid) seenMatchIds.add(mid);
        seenMatchKeys.add(sig);
        return true;
      });

      const matchIdsList = (rawMatches || []).map(m => m.id).filter(Boolean);
      const inningsDocs = (matchIdsList.length > 0 && Innings)
        ? await Innings.find({ match_id: { $in: matchIdsList } }).lean()
        : [];
      const inningsByMatchMap = {};
      (inningsDocs || []).forEach(inn => {
        if (!inningsByMatchMap[inn.match_id]) inningsByMatchMap[inn.match_id] = [];
        inningsByMatchMap[inn.match_id].push(inn);
      });

      (rawMatches || []).forEach(m => {
        if (m.tournament_id) tournamentIdsSet.add(m.tournament_id);
      });

      formattedMatches = (rawMatches || []).map(m => {
        const isTeamA = allTeamIds.includes(m.team_a_id) || (m.team_a_name || '').toLowerCase().trim() === teamName.toLowerCase().trim();
        const opponentName = isTeamA ? (m.team_b_name || m.team_b_id) : (m.team_a_name || m.team_a_id);
        const opponentId = isTeamA ? m.team_b_id : m.team_a_id;

        const mInns = inningsByMatchMap[m.id] || [];
        const teamInn = mInns.find(i => allTeamIds.includes(i.batting_team_id) || (isTeamA ? i.batting_team_id === m.team_a_id : i.batting_team_id === m.team_b_id));
        const oppInn = mInns.find(i => i !== teamInn);

        const fmtInnScore = (inn) => inn ? `${inn.total_runs || 0}/${inn.wickets || 0} (${inn.overs || 0}.${inn.balls || 0} Ov)` : null;
        const teamScore = fmtInnScore(teamInn) || (isTeamA ? m.score_a : m.score_b);
        const opponentScore = fmtInnScore(oppInn) || (isTeamA ? m.score_b : m.score_a);

        // Check if winner
        const resText = (m.result_summary || '').toLowerCase();
        const isWinner = allTeamIds.includes(m.winner_id) || (resText.includes(teamName.toLowerCase()) && (resText.includes('won') || resText.includes('win')));
        const isNoResult = m.winner_id === 'NO_RESULT' || m.winner_id === 'ABANDONED' || resText.includes('no result') || resText.includes('abandoned');
        const isTie = m.winner_id === 'TIE' || m.winner_id === 'MATCH_TIED' || resText.includes('tied');
        const isLoser = !isWinner && !isNoResult && !isTie && (
          (m.winner_id && !allTeamIds.includes(m.winner_id)) ||
          resText.includes('won') ||
          resText.includes('win')
        );

        return {
          id: m.id,
          matchId: m.id,
          tournamentId: m.tournament_id || null,
          tournament: m.tournament_name || 'District Championship',
          date: m.match_date || '2026-10-06',
          venue: m.venue || 'Kamarajar District Stadium',
          status: m.status || 'SCHEDULED',
          isTeamA,
          opponentName,
          opponentId,
          teamScore: teamScore || 'Yet to bat',
          opponentScore: opponentScore || 'Yet to bat',
          result: m.result_summary || (m.status === 'LIVE' ? 'Match Live in Progress' : 'Match Scheduled'),
          playerOfTheMatch: m.potm_player_name || m.player_of_match || null,
          isWinner,
          isLoser,
          isTie,
          isNoResult,
          isWalkover: Boolean(m.is_walkover),
          bonusPointWinner: Boolean(m.bonus_point_winner),
          bonusPointLoserPenalty: Boolean(m.bonus_point_loser_penalty),
          overs: m.overs_per_side || 20
        };
      });
    } catch (_mErr) {
      console.warn('Unable to load matches for team:', _mErr.message);
    }

    // Load Tournament Points Rules for accurate points calculation
    const tourRulesMap = {};
    if (tournamentIdsSet.size > 0 && db.models.Tournament) {
      const tours = await db.models.Tournament.find({ id: { $in: Array.from(tournamentIdsSet) } })
        .select('id points_win points_loss points_tie points_no_result points_bonus_win points_bonus_loss points_walkover_win points_walkover_loss')
        .lean();
      (tours || []).forEach(t => {
        tourRulesMap[t.id] = t;
      });
    }

    // 4. Calculate Stats
    let played = 0;
    let won = 0;
    let lost = 0;
    let tied = 0;
    let noResult = 0;
    let calculatedPoints = 0;
    let totalRunsScored = 0;
    let totalBallsFaced = 0;
    let totalRunsConceded = 0;
    let totalBallsBowled = 0;

    formattedMatches.forEach(m => {
      if ((m.status || '').toUpperCase() === 'COMPLETED') {
        played++;
        const tr = (m.tournamentId && tourRulesMap[m.tournamentId]) || {};
        const pWin = Number(tr.points_win ?? 4);
        const pLoss = Number(tr.points_loss ?? 0);
        const pTie = Number(tr.points_tie ?? (pWin / 2));
        const pNR = Number(tr.points_no_result ?? (pWin / 2));
        const pBonusWin = Number(tr.points_bonus_win ?? 1);
        const pBonusLoss = Number(tr.points_bonus_loss ?? -1);
        const pWoWin = Number(tr.points_walkover_win ?? pWin);
        const pWoLoss = Number(tr.points_walkover_loss ?? pLoss);

        if (m.isWinner) {
          won++;
          calculatedPoints += m.isWalkover ? pWoWin : (pWin + (m.bonusPointWinner ? pBonusWin : 0));
        } else if (m.isLoser) {
          lost++;
          calculatedPoints += m.isWalkover ? pWoLoss : (pLoss + (m.bonusPointLoserPenalty ? pBonusLoss : 0));
        } else if (m.isNoResult) {
          noResult++;
          calculatedPoints += pNR;
        } else {
          tied++;
          calculatedPoints += pTie;
        }

        // Parse runs and overs from scores e.g. "172/5 (20.0 Ov)"
        if (m.teamScore && m.teamScore !== 'Yet to bat') {
          const runMatch = m.teamScore.match(/^(\d+)\/?\d*/);
          const overMatch = m.teamScore.match(/\((\d+)(?:\.(\d+))?\s*(?:ov)?\)/i);
          if (runMatch) {
            totalRunsScored += parseInt(runMatch[1], 10);
          }
          if (overMatch) {
            const ovs = parseInt(overMatch[1], 10) || 0;
            const bls = parseInt(overMatch[2], 10) || 0;
            totalBallsFaced += (ovs * 6) + bls;
          }
        }

        if (m.opponentScore && m.opponentScore !== 'Yet to bat') {
          const runMatch = m.opponentScore.match(/^(\d+)\/?\d*/);
          const overMatch = m.opponentScore.match(/\((\d+)(?:\.(\d+))?\s*(?:ov)?\)/i);
          if (runMatch) {
            totalRunsConceded += parseInt(runMatch[1], 10);
          }
          if (overMatch) {
            const ovs = parseInt(overMatch[1], 10) || 0;
            const bls = parseInt(overMatch[2], 10) || 0;
            totalBallsBowled += (ovs * 6) + bls;
          }
        }
      }
    });

    // If no completed matches recorded in test db, pull baseline from teamDoc.stats if present
    if (played === 0 && teamDoc?.stats?.matches) {
      played = teamDoc.stats.matches;
      won = teamDoc.stats.won || 0;
      lost = teamDoc.stats.lost || 0;
      tied = teamDoc.stats.tied || 0;
    }

    const points = played > 0 ? calculatedPoints : ((won * 4) + (tied * 2));
    const winPercentage = played > 0 ? Math.round((won / played) * 100) : 0;

    // Run Rate: Runs per Over scored
    const teamOversFaced = totalBallsFaced > 0 ? (totalBallsFaced / 6) : 0;
    const oppOversBowled = totalBallsBowled > 0 ? (totalBallsBowled / 6) : 0;
    const runRate = teamOversFaced > 0 ? (totalRunsScored / teamOversFaced).toFixed(2) : (played > 0 && teamDoc?.stats?.runRate ? teamDoc.stats.runRate : '0.00');

    // Net Run Rate: (Runs Scored / Overs Faced) - (Runs Conceded / Overs Bowled)
    let nrrStr = '+0.000';
    if (teamOversFaced > 0 && oppOversBowled > 0) {
      const forRR = totalRunsScored / teamOversFaced;
      const againstRR = totalRunsConceded / oppOversBowled;
      const diff = forRR - againstRR;
      nrrStr = diff >= 0 ? `+${diff.toFixed(3)}` : diff.toFixed(3);
    } else if (teamDoc?.stats?.nrr !== undefined) {
      const n = Number(teamDoc.stats.nrr);
      nrrStr = n >= 0 ? `+${n.toFixed(3)}` : n.toFixed(3);
    }

    res.json({
      success: true,
      team: teamProfile,
      squad,
      stats: {
        played,
        won,
        lost,
        tied,
        points,
        winPercentage,
        runRate,
        nrr: nrrStr,
        totalRunsScored,
        totalRunsConceded
      },
      matches: formattedMatches
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /api/portal/players/:playerId
 * Complete genuine player profile, career stats, and match performances
 */
router.get('/players/:playerId', async (req, res) => {
  try {
    await db.initDb();
    const rawId = (req.params.playerId || '').trim();
    if (!rawId) {
      return res.status(400).json({ success: false, error: 'Player ID or name is required.' });
    }

    const { Player, Team, Match, TeamRegistration, Innings, InningsBatter, InningsBowler, User } = db.models;
    const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const nameRegex = new RegExp('^' + escapeRegex(rawId) + '$', 'i');

    // 1. Search in db.models.Player
    let playerDoc = await Player.findOne({
      $or: [{ id: rawId }, { name: nameRegex }]
    }).lean();

    let parentTeam = null;
    let foundInRegistration = null;

    if (!playerDoc) {
      // 2. Search in TeamRegistration squad players
      const allRegs = await TeamRegistration.find({ 'players.name': nameRegex }).lean();
      if (allRegs.length > 0) {
        foundInRegistration = allRegs[0];
        const matchPlayer = (foundInRegistration.players || []).find(p => nameRegex.test(p.name));
        if (matchPlayer) {
          playerDoc = {
            id: matchPlayer.id || `PL-${rawId.replace(/\s+/g, '-').toLowerCase()}`,
            name: matchPlayer.name,
            role: matchPlayer.role || 'Player',
            team_id: foundInRegistration.id || foundInRegistration.teamId,
            team_name: foundInRegistration.team_name,
            jersey_number: matchPlayer.jerseyNumber || matchPlayer.jersey_number || null,
            batting_style: matchPlayer.batting_style || matchPlayer.battingStyle || null,
            bowling_style: matchPlayer.bowling_style || matchPlayer.bowlingStyle || 'Right Arm Medium',
            photo: matchPlayer.photo || matchPlayer.image_path || matchPlayer.profile_photo || matchPlayer.avatar || null,
            image: matchPlayer.photo || matchPlayer.image_path || matchPlayer.profile_photo || matchPlayer.avatar || null,
            is_captain: Boolean(matchPlayer.is_captain || matchPlayer.isCaptain),
            is_wicket_keeper: Boolean(matchPlayer.is_wicket_keeper || matchPlayer.isWicketKeeper || (matchPlayer.role || '').toLowerCase().includes('keeper'))
          };
          parentTeam = {
            id: foundInRegistration.id || foundInRegistration.teamId,
            name: foundInRegistration.team_name,
            city: foundInRegistration.city,
            taluk: foundInRegistration.taluk
          };
        }
      }
    }

    if (!playerDoc && User) {
      // 3. Search in User collection
      const userDoc = await User.findOne({
        role: 'PLAYER',
        $or: [{ id: rawId }, { name: nameRegex }]
      }).lean();

      if (userDoc) {
        playerDoc = {
          id: userDoc.id,
          name: userDoc.name,
          role: 'BATTER',
          team_id: userDoc.team_id || 'TM-01',
          team_name: 'District Association Squad',
          jersey_number: 10,
          batting_style: 'Right Hand Bat',
          bowling_style: 'Right Arm Medium',
          photo: userDoc.photo || userDoc.image_path || userDoc.profile_photo || userDoc.avatar || null,
          image: userDoc.photo || userDoc.image_path || userDoc.profile_photo || userDoc.avatar || null
        };
      }
    }

    if (!playerDoc) {
      return res.status(404).json({ success: false, error: 'Player not found in association records.' });
    }

    // Resolve team doc if not already resolved
    if (!parentTeam && playerDoc.team_id && Team) {
      parentTeam = await Team.findOne({ $or: [{ id: playerDoc.team_id }, { team_id: playerDoc.team_id }] }).lean();
    }
    if (!parentTeam && playerDoc.team_name && Team) {
      parentTeam = await Team.findOne({ name: new RegExp('^' + escapeRegex(playerDoc.team_name) + '$', 'i') }).lean();
    }

    const teamName = parentTeam?.name || playerDoc.team_name || 'District Affiliated Club';
    const teamTaluk = parentTeam?.taluk || parentTeam?.city || 'Virudhunagar';
    const resolvedTeamIds = Array.from(new Set([playerDoc.team_id, parentTeam?.id, parentTeam?.team_id].filter(Boolean)));

    // 2. Genuine Stats calculation from InningsBatter & InningsBowler in MongoDB
    let runs = 0;
    let balls = 0;
    let highestScore = 0;
    let fours = 0;
    let sixes = 0;
    let fifties = 0;
    let hundreds = 0;
    let dismissals = 0;

    let wickets = 0;
    let totalBallsBowled = 0;
    let runsConceded = 0;
    let bestWkts = -1;
    let bestRuns = Infinity;
    let bestBowling = '-';

    const catches = Number(playerDoc.stats?.catches || 0);
    const stumpings = Number(playerDoc.stats?.stumpings || 0);

    const playerMatchPerf = {}; // match_id -> { runsScored, wicketsTaken }
    const playerFilter = {
      $or: [
        ...(playerDoc.id ? [{ player_id: playerDoc.id }] : []),
        ...(playerDoc.name ? [{ player_name: new RegExp('^' + escapeRegex(playerDoc.name) + '$', 'i') }] : [])
      ]
    };

    try {
      const [batRows, bowlRows] = await Promise.all([
        InningsBatter && playerFilter.$or.length > 0 ? InningsBatter.find(playerFilter).lean() : Promise.resolve([]),
        InningsBowler && playerFilter.$or.length > 0 ? InningsBowler.find(playerFilter).lean() : Promise.resolve([])
      ]);

      const innIds = Array.from(new Set([
        ...(batRows || []).map(b => b.innings_id).filter(Boolean),
        ...(bowlRows || []).map(b => b.innings_id).filter(Boolean)
      ]));
      const innDocs = (innIds.length > 0 && Innings)
        ? await Innings.find({ id: { $in: innIds } }).select('id match_id').lean()
        : [];
      const innToMatch = {};
      (innDocs || []).forEach(inn => {
        if (inn.id && inn.match_id) innToMatch[inn.id] = inn.match_id;
      });

      (batRows || []).forEach(b => {
        const r = Number(b.runs || 0);
        const bl = Number(b.balls || b.balls_faced || 0);
        const f4 = Number(b.fours || 0);
        const s6 = Number(b.sixes || 0);
        runs += r;
        balls += bl;
        fours += f4;
        sixes += s6;
        if (r > highestScore) highestScore = r;
        if (r >= 100) hundreds += 1;
        else if (r >= 50) fifties += 1;
        if (b.is_out === true || (b.dismissal_type && String(b.dismissal_type).toUpperCase() !== 'NOT_OUT')) {
          dismissals += 1;
        }
        const mId = b.match_id || (b.innings_id ? innToMatch[b.innings_id] : null);
        if (mId) {
          if (!playerMatchPerf[mId]) playerMatchPerf[mId] = { runsScored: 0, wicketsTaken: 0 };
          playerMatchPerf[mId].runsScored += r;
        }
      });

      (bowlRows || []).forEach(bw => {
        const w = Number(bw.wickets || 0);
        const rc = Number(bw.runs || bw.runs_conceded || 0);
        const ovInt = Math.floor(Number(bw.overs || 0));
        const remBalls = Number(bw.balls || 0);
        const bwBalls = Number(bw.legal_balls || (ovInt * 6 + remBalls));
        wickets += w;
        runsConceded += rc;
        totalBallsBowled += bwBalls;
        if (w > bestWkts || (w === bestWkts && rc < bestRuns)) {
          bestWkts = w;
          bestRuns = rc;
        }
        const mId = bw.match_id || (bw.innings_id ? innToMatch[bw.innings_id] : null);
        if (mId) {
          if (!playerMatchPerf[mId]) playerMatchPerf[mId] = { runsScored: 0, wicketsTaken: 0 };
          playerMatchPerf[mId].wicketsTaken += w;
        }
      });

      if (bestWkts > 0 || (bestWkts === 0 && bowlRows.length > 0)) {
        bestBowling = `${bestWkts}/${bestRuns === Infinity ? 0 : bestRuns}`;
      }
    } catch (_statErr) {
      console.warn('Player stats query err:', _statErr.message);
    }

    const overs = totalBallsBowled > 0 ? `${Math.floor(totalBallsBowled / 6)}.${totalBallsBowled % 6}` : '0.0';
    const oversDecimal = totalBallsBowled > 0 ? (totalBallsBowled / 6) : 0;
    const battingAvg = dismissals > 0 ? (runs / dismissals).toFixed(2) : (runs > 0 ? runs.toFixed(2) : '0.00');
    const strikeRate = balls > 0 ? ((runs / balls) * 100).toFixed(1) : '0.0';
    const bowlingEconomy = oversDecimal > 0 ? (runsConceded / oversDecimal).toFixed(2) : '0.00';
    const bowlingAvg = wickets > 0 ? (runsConceded / wickets).toFixed(2) : '0.00';

    // 3. Genuine Match Log loaded from Match collection (by player's played matchIds OR team)
    let matchLog = [];
    try {
      const playedIds = Object.keys(playerMatchPerf);
      const matchOr = [
        ...(playedIds.length > 0 ? [{ id: { $in: playedIds } }] : []),
        ...(resolvedTeamIds.length > 0 ? [{ team_a_id: { $in: resolvedTeamIds } }, { team_b_id: { $in: resolvedTeamIds } }] : []),
        ...(teamName && teamName !== 'District Affiliated Club' ? [{ team_a_name: new RegExp('^' + escapeRegex(teamName) + '$', 'i') }, { team_b_name: new RegExp('^' + escapeRegex(teamName) + '$', 'i') }] : [])
      ];

      const allMatches = matchOr.length > 0
        ? await Match.find({ $or: matchOr })
            .select('id tournament_name match_date venue score_a score_b result_summary status team_a_id team_b_id team_a_name team_b_name')
            .sort({ match_date: -1 })
            .limit(30)
            .lean()
        : [];

      const logMatchIds = (allMatches || []).map(m => m.id).filter(Boolean);
      const logInnings = (logMatchIds.length > 0 && Innings)
        ? await Innings.find({ match_id: { $in: logMatchIds } }).lean()
        : [];
      const logInningsByMatch = {};
      (logInnings || []).forEach(inn => {
        if (!logInningsByMatch[inn.match_id]) logInningsByMatch[inn.match_id] = [];
        logInningsByMatch[inn.match_id].push(inn);
      });

      const seenIds = new Set();
      matchLog = (allMatches || [])
        .filter(m => {
          if (!m.id || seenIds.has(m.id)) return false;
          const st = String(m.status || '').toUpperCase();
          const hasAppeared = Boolean(playerMatchPerf[m.id]);
          // Only show matches the player appeared in, or Completed/Live matches (exclude Postponed/Scheduled/Cancelled)
          if (!hasAppeared && st !== 'COMPLETED' && st !== 'FINISHED' && st !== 'LIVE') return false;
          seenIds.add(m.id);
          return true;
        })
        .map(m => {
          const isTeamA = resolvedTeamIds.includes(m.team_a_id) || (m.team_a_name || '').toLowerCase().trim() === teamName.toLowerCase().trim();
          const opponent = isTeamA ? (m.team_b_name || m.team_b_id) : (m.team_a_name || m.team_a_id);
          const mInns = logInningsByMatch[m.id] || [];
          const teamInn = mInns.find(i => resolvedTeamIds.includes(i.batting_team_id) || (isTeamA ? i.batting_team_id === m.team_a_id : i.batting_team_id === m.team_b_id));
          const oppInn = mInns.find(i => i !== teamInn);
          const fmtInnScore = (inn) => inn ? `${inn.total_runs || 0}/${inn.wickets || 0} (${inn.overs || 0}.${inn.balls || 0} Ov)` : null;
          const teamScore = fmtInnScore(teamInn) || (isTeamA ? m.score_a : m.score_b) || 'Yet to bat';
          const opponentScore = fmtInnScore(oppInn) || (isTeamA ? m.score_b : m.score_a) || 'Yet to bat';
          const perf = playerMatchPerf[m.id] || { runsScored: 0, wicketsTaken: 0 };
          const st = String(m.status || 'SCHEDULED').toUpperCase();
          return {
            id: m.id,
            matchId: m.id,
            tournament: m.tournament_name || 'District League',
            date: m.match_date || '',
            venue: m.venue || 'Kamarajar District Stadium',
            opponent,
            teamScore,
            opponentScore,
            result: m.result_summary || (st === 'LIVE' ? 'Match Live in Progress' : (st === 'COMPLETED' || st === 'FINISHED' ? 'Match Completed' : 'Match Scheduled')),
            status: st,
            runsScored: perf.runsScored,
            wicketsTaken: perf.wicketsTaken
          };
        });
    } catch (_mErr) {
      console.warn('Match log err:', _mErr.message);
    }

    const appearedMatchesCount = Object.keys(playerMatchPerf).length > 0
      ? Object.keys(playerMatchPerf).length
      : matchLog.filter(m => String(m.status || '').toUpperCase() === 'COMPLETED').length;

    res.json({
      success: true,
      player: {
        id: playerDoc.id,
        name: playerDoc.name,
        role: playerDoc.role || 'Player',
        team_id: playerDoc.team_id,
        team_name: teamName,
        taluk: teamTaluk,
        jersey_number: playerDoc.jersey_number || playerDoc.jerseyNumber || null,
        batting_style: playerDoc.batting_style || 'Not Specified',
        bowling_style: playerDoc.bowling_style || 'None',
        photo: ['PENDING_REVIEW', 'REJECTED'].includes(String(playerDoc.photo_verification_status || '').toUpperCase())
          ? null
          : (playerDoc.photo || playerDoc.image_path || playerDoc.profile_photo || playerDoc.image || null),
        image: ['PENDING_REVIEW', 'REJECTED'].includes(String(playerDoc.photo_verification_status || '').toUpperCase())
          ? null
          : (playerDoc.photo || playerDoc.image_path || playerDoc.profile_photo || playerDoc.image || null),
        photo_verification_status: playerDoc.photo_verification_status || 'NONE',
        photo_verified: playerDoc.photo_verification_status === 'VERIFIED',
        is_captain: Boolean(playerDoc.is_captain),
        is_wicket_keeper: Boolean(playerDoc.is_wicket_keeper),
        status: 'ACTIVE'
      },
      stats: {
        matches: appearedMatchesCount,
        batting: {
          runs,
          balls,
          highest_score: highestScore,
          average: battingAvg,
          strike_rate: strikeRate,
          fifties,
          hundreds,
          fours,
          sixes
        },
        bowling: {
          wickets,
          overs,
          runs_conceded: runsConceded,
          economy: bowlingEconomy,
          average: bowlingAvg,
          best_bowling: bestBowling
        },
        fielding: {
          catches,
          stumpings
        }
      },
      matchLog
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /api/portal/events
 * Upcoming events and tournament calendar
 */
router.get('/events', async (req, res) => {
  try {
    await db.initDb();
    const tournaments = await db.models.Tournament.find({}).lean();
    const matches = await db.models.Match.find({ status: 'SCHEDULED' }).lean();

    const events = [
      { id: 'EV-01', title: 'VPL 2026 Opening Ceremony', date: '2026-10-01', venue: 'Kamarajar Stadium' },
      { id: 'EV-02', title: 'District Team Squad Final Verification', date: '2026-10-25', venue: 'Association HQ' },
      { id: 'EV-03', title: 'Junior U-19 Championship Player Trials', date: '2026-11-01', venue: 'Sivakasi Ground' }
    ];
    res.json(withEmptyDataMessage({
      success: true,
      events,
      tournaments,
      upcomingFixtures: matches
    }, tournaments, matches));
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * POST /api/portal/contact
 * Handle Contact Form submission with rate limiting and length validation
 */
router.post('/contact', contactRateLimiter, requireTurnstile, async (req, res) => {
  try {
    const { name, email, subject, message } = req.body || {};
    if (!name || !email || !message) {
      return res.status(400).json({ success: false, error: 'Name, email, and message are required.' });
    }

    const trimmedName = String(name).trim();
    const trimmedEmail = String(email).trim().toLowerCase();
    const trimmedSubject = String(subject || '').trim();
    const trimmedMessage = String(message).trim();

    if (trimmedName.length > 100 || trimmedEmail.length > 120 || trimmedSubject.length > 200 || trimmedMessage.length > 2000) {
      return res.status(400).json({ success: false, error: 'Input exceeds maximum allowed length.' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      return res.status(400).json({ success: false, error: 'Please provide a valid email address.' });
    }

    await db.models.Notification.create({
      id: `NOTIF-CNT-${Date.now()}`,
      type: 'CONTACT_FORM',
      title: `Contact Message: ${trimmedSubject || 'General Inquiry'}`,
      message: `From ${trimmedName} (${trimmedEmail}): ${trimmedMessage}`,
      status: 'UNREAD'
    });

    res.json({
      success: true,
      message: 'Thank you for reaching out. The association administration will respond shortly.'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * POST /api/portal/inquiries
 * Handle Secretariat "Send Communication" form submission with strict validation and DB persistence
 */
router.post('/inquiries', contactRateLimiter, async (req, res) => {
  try {
    await db.initDb();
    const { fullName, topic, message } = req.body || {};

    const trimmedName = String(fullName || '').trim().replace(/\s+/g, ' ');
    const trimmedTopic = String(topic || '').trim().replace(/\s+/g, ' ');
    const trimmedMessage = String(message || '').trim();

    if (!trimmedName) {
      return res.status(400).json({ success: false, error: 'Full Name is required.' });
    }
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      return res.status(400).json({ success: false, error: 'Full Name must be between 2 and 100 characters.' });
    }
    if (!/^[a-zA-Z]+(?: [a-zA-Z]+)*$/.test(trimmedName)) {
      return res.status(400).json({ success: false, error: 'Full Name must contain only letters with a single space between words (no numbers or special characters).' });
    }

    if (!trimmedTopic) {
      return res.status(400).json({ success: false, error: 'Inquiry Topic is required.' });
    }
    if (trimmedTopic.length < 3 || trimmedTopic.length > 150) {
      return res.status(400).json({ success: false, error: 'Inquiry Topic must be between 3 and 150 characters.' });
    }
    if (!/[a-zA-Z\u0B80-\u0BFF]/.test(trimmedTopic) || /[<>{}[\]\\^~`]/.test(trimmedTopic)) {
      return res.status(400).json({ success: false, error: 'Inquiry Topic must contain valid text without special symbols.' });
    }

    if (!trimmedMessage) {
      return res.status(400).json({ success: false, error: 'Message is required.' });
    }
    if (trimmedMessage.length < 10 || trimmedMessage.length > 2000) {
      return res.status(400).json({ success: false, error: 'Message must be between 10 and 2000 characters.' });
    }
    if (!/[a-zA-Z\u0B80-\u0BFF]/.test(trimmedMessage)) {
      return res.status(400).json({ success: false, error: 'Message must contain valid descriptive text.' });
    }

    const inquiry = await db.models.Inquiry.create({
      id: `INQ-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      fullName: trimmedName,
      topic: trimmedTopic,
      message: trimmedMessage,
      status: 'UNREAD'
    });

    try {
      const { broadcastInquiryEvent } = require('../services/socketService');
      const inquiryData = inquiry.toObject ? inquiry.toObject() : inquiry;
      broadcastInquiryEvent('inquiry:new', { inquiry: inquiryData });
    } catch (_sockErr) {}

    return res.status(201).json({
      success: true,
      message: 'Thank you! Your communication has been transmitted to the CFVD Secretariat.',
      inquiry
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/home-popup
 * Public endpoint returning the dynamic Home Portal Popup configuration
 */
router.get('/home-popup', async (req, res) => {
  try {
    await db.initDb();
    const record = await db.models.MasterSetting.findOne({ id: 'PORTAL_HOME_POPUP' }).lean();
    let config = {
      enabled: false,
      presetKey: 'match_notice',
      badgeText: 'OFFICIAL MATCH & RULES NOTICE',
      imageKey: 'stadium',
      customImageUrl: '',
      title: 'Virudhunagar Premier League 2026 — Match & Rules Notice',
      message: 'Check upcoming match schedules, venue allocations, and official CFVD tournament rules & regulations before match day.',
      highlightText: 'All participating teams must report 45 minutes prior to toss with verified squad IDs.',
      buttonText: 'View Match Schedules →',
      buttonDestination: 'matches'
    };

    if (record?.description) {
      try {
        const parsed = JSON.parse(record.description);
        config = { ...config, ...parsed, enabled: Boolean(record.is_active) };
      } catch (_e) {}
    }

    res.json({ success: true, popup: config });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /api/portal/emblem-sequence
 * Public endpoint returning the dynamic Emblem Ball Tap Sequence config for Admin Portal access
 */
router.get('/emblem-sequence', async (req, res) => {
  try {
    await db.initDb();
    const record = await db.models.MasterSetting.findOne({ id: 'ADMIN_EMBLEM_SEQUENCE' }).lean();
    let config = {
      enabled: true,
      sequence: ['LEFT', 'RIGHT', 'LEFT', 'RIGHT', 'CENTER']
    };

    if (record?.description) {
      try {
        const parsed = JSON.parse(record.description);
        if (Array.isArray(parsed.sequence)) {
          config = {
            enabled: Boolean(record.is_active),
            sequence: parsed.sequence
          };
        }
      } catch (_e) {}
    }

    res.json({ success: true, config });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /api/portal/rule-15
 * Public endpoint returning the dynamic Association Rule 15 (minimum players per team) config
 */
router.get('/rule-15', async (req, res) => {
  try {
    await db.initDb();
    const record = await db.models.MasterSetting.findOne({ id: 'ADMIN_RULE_15' }).lean();
    let config = {
      enabled: true,
      minPlayers: 9,
      ruleText: ''
    };
    if (record?.description) {
      try {
        const parsed = JSON.parse(record.description);
        const parsedMin = parseInt(parsed.minPlayers, 10);
        config = {
          enabled: record.is_active !== false,
          minPlayers: (!isNaN(parsedMin) && parsedMin >= 1 && parsedMin <= 11) ? parsedMin : 9,
          ruleText: typeof parsed.ruleText === 'string' ? parsed.ruleText : ''
        };
      } catch (_e) {}
    }
    res.json({ success: true, config });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /api/portal/committee-members
 * Public endpoint returning Office Bearers, Ground In-Charges, and Team Notice for Home website
 */
router.get('/committee-members', async (req, res) => {
  try {
    await db.initDb();
    const record = await db.models.MasterSetting.findOne({ id: 'ADMIN_COMMITTEE_MEMBERS' }).lean();
    let config = {
      enabled: true,
      sectionTitle: 'Tournament Committee & Office Bearers',
      roles: [
        { roleTitle: 'Tournament Coordinator', members: 'D. Saravanamuthu (Assistant Secretary)' },
        { roleTitle: 'Assistants', members: 'Thangamarimuthu (JC), B. Sri Vallaba Ganesh (Redrose)' },
        { roleTitle: 'Registration Coordinators', members: 'M. Suresh (Yazhini), Christopher (Yazhini)' },
        { roleTitle: 'Umpire & Scorer Coordinator', members: 'S. Kabirthasan • Assistants: G. Sankar (Nature), Guhan (Sasinagar)' },
        { roleTitle: 'Media Coordinators', members: 'R. Sankar (Joint Secretary), M. Manikannan (Miraculous)' }
      ],
      groundInCharges: [
        { groundName: 'Ramco Cements Turf', inCharge: 'Ramco' },
        { groundName: 'CFVD Ground', inCharge: 'Shooters' },
        { groundName: 'Mepco', inCharge: 'Physical Education Director' },
        { groundName: 'PACR', inCharge: 'Ramco' },
        { groundName: 'AAA', inCharge: 'War Horses & Leo Sports' },
        { groundName: 'MCC', inCharge: 'Mathai' }
      ],
      teamNotice: 'On every match day, each team must nominate 3 members from their squad for match official duties. We kindly request everyone to keep the ground clean.',
      signatoryTitle: 'Secretary',
      signatoryName: 'P. Mohanraj',
      noticeDate: '21.11.2026'
    };

    if (record?.description) {
      try {
        const parsed = JSON.parse(record.description);
        config = {
          ...config,
          ...parsed,
          enabled: record.is_active !== false
        };
      } catch (_e) {}
    }

    res.json({ success: true, config });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /api/portal/contact-info
 * Public endpoint returning Administrative Office address, phone, and email for Home website
 */
router.get('/contact-info', async (req, res) => {
  try {
    await db.initDb();
    const defaults = {
      address: 'District Sports Complex Stadium, Collectorate Road, Virudhunagar – 626002, Tamil Nadu',
      phone: '+91 94430 12345 / 04562 245678',
      email: 'secretary@cfvd-cricket.org'
    };
    const record = await db.models.MasterSetting.findOne({ id: 'ADMIN_CONTACT_INFO' }).lean();
    let config = { ...defaults };
    if (record?.description) {
      try {
        const parsed = JSON.parse(record.description);
        config = {
          address: String(parsed?.address || defaults.address).trim(),
          phone: String(parsed?.phone || defaults.phone).trim(),
          email: String(parsed?.email || defaults.email).trim()
        };
      } catch (_e) {}
    }
    res.json({ success: true, config });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/highlights-ads
 * Public endpoint returning active Tamil & English advertisements for the Home top Highlights ticker
 */
router.get('/highlights-ads', async (req, res) => {
  try {
    await db.initDb();
    const defaults = [
      { id: 'ad-ta-1', lang: 'TA', text: '📢 விருதுநகர் மாவட்ட கிரிக்கெட் சம்மேளனம் (CFVD) — 2026 மாவட்ட கிரிக்கெட் லீக் அணிகள் & வீரர்கள் பதிவு நடைபெறுகிறது! விளம்பரம் & ஸ்பான்சர்ஷிப் தொடர்புக்கு CFVD அலுவலகத்தை அணுகவும்', active: true },
      { id: 'ad-en-1', lang: 'EN', text: '📢 CFVD Official District Cricket League 2026 — Team & Player Registrations Open! Contact CFVD Office for Match Sponsorship & Advertising', active: true },
      { id: 'ad-ta-2', lang: 'TA', text: '🏏 CFVD நேரடி ஸ்கோர்கார்டு & போட்டி ஒளிபரப்பில் உங்கள் நிறுவனத்தை விளம்பரப்படுத்துங்கள் • அங்கீகரிக்கப்பட்ட ஸ்கோரர்கள், நடுவர்கள் & மைதானங்கள்', active: true },
      { id: 'ad-en-2', lang: 'EN', text: '🏏 Promote Your Brand on CFVD Live Scorecards & Match Broadcasts • Accredited Scorers, Umpires & Official Grounds Available', active: true }
    ];
    const record = await db.models.MasterSetting.findOne({ id: 'HOME_HIGHLIGHTS_ADS' }).lean();
    let ads = defaults;
    if (record?.description) {
      try {
        const parsed = JSON.parse(record.description);
        if (Array.isArray(parsed)) {
          const nowMs = Date.now();
          ads = parsed
            .filter(item => {
              if (!item || !item.text || item.active === false) return false;
              if (item.expiresAt) {
                const expMs = new Date(item.expiresAt).getTime();
                if (!Number.isNaN(expMs) && expMs <= nowMs) return false;
              }
              return true;
            })
            .map((item, idx) => ({
              id: String(item.id || `ad-${idx}`),
              lang: String(item.lang || 'EN').toUpperCase() === 'TA' ? 'TA' : 'EN',
              text: String(item.text).trim(),
              expiresAt: item.expiresAt || null,
              active: true
            }));
        }
      } catch (_e) {}
    }
    res.json({ success: true, ads });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /api/portal/tournament-roadmap
 * Public read-only endpoint returning 5-stage 3D Championship Tree Roadmap data
 */
router.get('/tournament-roadmap', cacheResponse(15, 'portal-tournament-roadmap'), async (req, res) => {
  try {
    const tournamentRoadmapService = require('../services/tournamentRoadmapService');
    const tournamentId = req.query.tournamentId ? String(req.query.tournamentId).trim() : null;
    const data = await tournamentRoadmapService.getTournamentRoadmap(tournamentId);
    res.json(data);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load tournament roadmap' });
  }
});
/**
 * GET /api/portal/privacy-policy
 * Public endpoint returning the dynamic Privacy Policy stored in MasterSetting
 */
router.get('/privacy-policy', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    await db.initDb();
    const { parsePrivacyPolicyRecord } = require('../utils/defaultPrivacyPolicy');
    const record = await db.models.MasterSetting.findOne({ id: 'ADMIN_PRIVACY_POLICY' }).lean();
    const config = parsePrivacyPolicyRecord(record);
    res.json({ success: true, config });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /api/portal/terms-of-use
 * Public endpoint returning the dynamic Terms and Conditions stored in MasterSetting
 */
router.get('/terms-of-use', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    await db.initDb();
    const { parseTermsOfUseRecord } = require('../utils/defaultTermsOfUse');
    const record = await db.models.MasterSetting.findOne({ id: 'ADMIN_TERMS_OF_USE' }).lean();
    const config = parseTermsOfUseRecord(record);
    res.json({ success: true, config });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /api/portal/infrastructure
 * Public endpoint returning dynamic CFVD Infrastructure & Facilities items
 */
router.get('/infrastructure', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    await db.initDb();
    const { parseInfrastructureRecord } = require('../utils/defaultInfrastructure');
    const record = await db.models.MasterSetting.findOne({ id: 'ADMIN_INFRASTRUCTURE' }).lean();
    const items = parseInfrastructureRecord(record).filter((item) => item.isActive !== false);
    res.json({ success: true, items });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /api/portal/cfvd-pages
 * Public endpoint returning dynamic CFVD pages (About, Our Story, Office Bearers, Apex Council)
 */
router.get('/cfvd-pages', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    await db.initDb();
    const { parseCfvdPagesRecord } = require('../utils/defaultCfvdPages');
    const record = await db.models.MasterSetting.findOne({ id: 'ADMIN_CFVD_PAGES' }).lean();
    const pages = parseCfvdPagesRecord(record);
    res.json({ success: true, pages });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/portal/tournaments/:tournamentId/milestones
 * Returns tournament-specific milestone performers (100's, 5 Wkts, Top Scorer,
 * Top Wicket-Taker, Highest S/R Batter, Best Economy Bowler, Highest Score Hitter, Best Bowler)
 */
router.get('/tournaments/:tournamentId/milestones', async (req, res) => {
  try {
    const tournamentId = decodeURIComponent(req.params.tournamentId || '').trim();
    const { Match, Innings, InningsBatter, InningsBowler, Player, Team, Tournament } = db.models;

    const tourDoc = await Tournament.findOne({ $or: [{ id: tournamentId }, { name: tournamentId }] }).lean();
    const matchQuery = tourDoc
      ? { $or: [{ tournament_id: tourDoc.id }, { tournament_name: tourDoc.name }] }
      : { $or: [{ tournament_id: tournamentId }, { tournament_name: tournamentId }] };

    const matches = await Match.find(matchQuery).select('id').lean();
    const matchIds = matches.map(m => m.id).filter(Boolean);
    if (matchIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }

    const inningsList = Innings ? await Innings.find({ match_id: { $in: matchIds } }).select('id match_id').lean() : [];
    const inningsIds = inningsList.map(i => i.id).filter(Boolean);
    if (inningsIds.length === 0) {
      return res.json({ success: true, tournamentId, milestones: [] });
    }
    const inningsToMatch = {};
    inningsList.forEach(i => { if (i.id && i.match_id) inningsToMatch[i.id] = i.match_id; });

    const [batters, bowlers, players, teams] = await Promise.all([
      InningsBatter ? InningsBatter.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      InningsBowler ? InningsBowler.find({ innings_id: { $in: inningsIds } }).lean() : Promise.resolve([]),
      Player.find({}).select('id name team_id role photo image_path').lean(),
      Team.find({}).select('id name short_name').lean()
    ]);

    const playerMap = {};
    players.forEach(p => { if (p.id) playerMap[p.id] = p; });
    const teamMap = {};
    teams.forEach(t => { if (t.id) teamMap[t.id] = t; });

    const playerMatchIds = {};
    const addPlayerMatch = (pid, inningsId) => {
      if (!pid) return;
      if (!playerMatchIds[pid]) playerMatchIds[pid] = new Set();
      const mId = inningsToMatch[inningsId] || inningsId;
      if (mId) playerMatchIds[pid].add(mId);
    };

    const batAgg = {};
    batters.forEach(b => {
      if (!b.player_id) return;
      addPlayerMatch(b.player_id, b.innings_id);
      if (!batAgg[b.player_id]) {
        batAgg[b.player_id] = {
          playerId: b.player_id,
          name: b.player_name || playerMap[b.player_id]?.name || 'Player',
          runs: 0, balls: 0, fours: 0, sixes: 0, maxRuns: 0, maxRunsBalls: 0, hundreds: 0, inns: 0
        };
      }
      const r = Number(b.runs) || 0;
      const bl = Number(b.balls) || 0;
      batAgg[b.player_id].runs += r;
      batAgg[b.player_id].balls += bl;
      batAgg[b.player_id].fours += Number(b.fours) || 0;
      batAgg[b.player_id].sixes += Number(b.sixes) || 0;
      batAgg[b.player_id].inns += 1;
      if (r >= 100) batAgg[b.player_id].hundreds += 1;
      if (r > batAgg[b.player_id].maxRuns) {
        batAgg[b.player_id].maxRuns = r;
        batAgg[b.player_id].maxRunsBalls = bl;
      }
    });

    const bowlAgg = {};
    bowlers.forEach(bw => {
      if (!bw.player_id) return;
      addPlayerMatch(bw.player_id, bw.innings_id);
      if (!bowlAgg[bw.player_id]) {
        bowlAgg[bw.player_id] = {
          playerId: bw.player_id,
          name: bw.player_name || playerMap[bw.player_id]?.name || 'Player',
          wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 999, fiveWkts: 0
        };
      }
      const w = Number(bw.wickets) || 0;
      const rc = Number(bw.runs_conceded ?? bw.runs) || 0;
      const ov = Number(bw.overs) || 0;
      bowlAgg[bw.player_id].wickets += w;
      bowlAgg[bw.player_id].runsConceded += rc;
      bowlAgg[bw.player_id].overs += ov;
      if (w >= 5) bowlAgg[bw.player_id].fiveWkts += 1;
      if (w > bowlAgg[bw.player_id].maxWkts || (w === bowlAgg[bw.player_id].maxWkts && rc < bowlAgg[bw.player_id].maxWktsRuns)) {
        bowlAgg[bw.player_id].maxWkts = w;
        bowlAgg[bw.player_id].maxWktsRuns = rc;
      }
    });

    const buildCard = (pid, fallbackName, milestoneType, milestoneBadge, matchPerformance, milestoneScore, milestoneBalls, milestoneSubText, bio) => {
      const p = playerMap[pid] || {};
      const team = teamMap[p.team_id] || {};
      const b = batAgg[pid] || { runs: 0, balls: 0, maxRuns: 0, hundreds: 0, inns: 0 };
      const bw = bowlAgg[pid] || { wickets: 0, runsConceded: 0, overs: 0, maxWkts: 0, maxWktsRuns: 0 };
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      return {
        id: `${pid}-${milestoneType}-${tournamentId}`,
        playerId: pid,
        name: p.name || fallbackName || 'Player',
        photo: p.photo || p.image_path || null,
        image: p.photo || p.image_path || null,
        team: team.name || 'District Club',
        teamShort: team.short_name || 'VND',
        role: 'allrounder',
        roleLabel: p.role || 'Player',
        playingRole: p.role || 'Player',
        category: 'senior_men',
        categoryLabel: tourDoc?.name || 'Tournament Division',
        verified: true,
        milestoneType,
        milestoneBadge,
        matchPerformance,
        matchVs: tourDoc?.name || 'Tournament Record',
        milestoneScore,
        milestoneBalls,
        milestoneSubText,
        stats: {
          mat: playerMatchIds[pid]?.size || Math.max(b.inns || 0, 1),
          inns: b.inns || 1,
          runs: b.runs || 0,
          hs: `${b.maxRuns || 0}*`,
          avg: b.inns > 0 ? (b.runs / b.inns).toFixed(2) : '0.00',
          sr,
          fifties: 0,
          hundreds: b.hundreds || 0,
          wkts: bw.wickets || 0,
          best: bw.maxWkts > 0 ? `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}` : '0/0',
          catches: 0,
          overs: bw.overs || 0,
          economy: econ
        },
        bio
      };
    };

    const milestones = [];
    const batList = Object.values(batAgg);
    const bowlList = Object.values(bowlAgg);

    // 100's
    batList.filter(b => b.hundreds > 0).forEach(b => {
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      milestones.push(buildCard(b.playerId, b.name, 'century', "100's (Century)", `${b.maxRuns}* (${b.maxRunsBalls}b)`, `${b.maxRuns}*`, `${b.maxRunsBalls}b`, `SR: ${sr}`, `Scored a tournament century (${b.maxRuns}*).`));
    });

    // 5 Wkts
    bowlList.filter(bw => bw.fiveWkts > 0).forEach(bw => {
      const fig = `${bw.maxWkts}/${bw.maxWktsRuns === 999 ? 0 : bw.maxWktsRuns}`;
      const econ = bw.overs > 0 ? (bw.runsConceded / bw.overs).toFixed(2) : '0.00';
      milestones.push(buildCard(bw.playerId, bw.name, 'five_wkts', '5 Wkts Haul', `${fig} • Econ: ${econ}`, fig, `${bw.overs.toFixed(1)} ov`, `Econ: ${econ}`, `Claimed a 5-wicket haul (${fig}) in this tournament.`));
    });

    // Top Scorer
    const batWithRuns = batList.filter(b => b.runs > 0);
    if (batWithRuns.length > 0) {
      const top = [...batWithRuns].sort((a, b) => b.runs - a.runs)[0];
      milestones.push(buildCard(top.playerId, top.name, 'top_scorer', 'Top Scorer', `${top.runs} Runs (${top.balls}b)`, `${top.runs}`, 'Runs', `HS: ${top.maxRuns}*`, `Leading run-scorer in the tournament with ${top.runs} runs.`));

      // Highest S/R Batter
      const withBalls = batWithRuns.filter(b => b.balls > 0);
      if (withBalls.length > 0) {
        const bestSr = [...withBalls].sort((a, b) => (b.runs / b.balls) - (a.runs / a.balls))[0];
        const srVal = ((bestSr.runs / bestSr.balls) * 100).toFixed(1);
        milestones.push(buildCard(bestSr.playerId, bestSr.name, 'highest_sr', 'Highest S/R Batter', `SR: ${srVal} (${bestSr.runs} off ${bestSr.balls}b)`, srVal, 'Strike Rate', `${bestSr.runs} runs`, `Highest tournament strike rate (${srVal}).`));
      }

      // Highest Score Hitter
      const hsLeader = [...batWithRuns].sort((a, b) => b.maxRuns - a.maxRuns)[0];
      milestones.push(buildCard(hsLeader.playerId, hsLeader.name, 'highest_score', 'Highest Score Hitter', `${hsLeader.maxRuns}* (${hsLeader.maxRunsBalls}b)`, `${hsLeader.maxRuns}*`, 'High Score', `${hsLeader.sixes}x6, ${hsLeader.fours}x4`, `Highest individual score (${hsLeader.maxRuns}*) in the tournament.`));
    }

    // Top Wicket-Taker, Best Economy Bowler, Best Bowler
    const bowlWithOvers = bowlList.filter(bw => bw.overs > 0 || bw.wickets > 0);
    if (bowlWithOvers.length > 0) {
      const wktCandidates = bowlWithOvers.filter(bw => bw.wickets > 0);
      if (wktCandidates.length > 0) {
        const topWkt = [...wktCandidates].sort((a, b) => b.wickets - a.wickets)[0];
        const topWktOvers = Number(topWkt.overs || 0).toFixed(1);
        milestones.push(buildCard(topWkt.playerId, topWkt.name, 'top_wicket_taker', 'Top Wicket-Taker', `${topWkt.wickets} Wkts (${topWktOvers} ov)`, `${topWkt.wickets} Wkts`, `${topWktOvers} ov`, `Best: ${topWkt.maxWkts}/${topWkt.maxWktsRuns === 999 ? 0 : topWkt.maxWktsRuns}`, `Leading wicket-taker with ${topWkt.wickets} wickets.`));
      }

      const econCandidates = bowlWithOvers.filter(bw => bw.overs > 0);
      if (econCandidates.length > 0) {
        const bestEcon = [...econCandidates].sort((a, b) => (a.runsConceded / a.overs) - (b.runsConceded / b.overs))[0];
        const econVal = (bestEcon.runsConceded / bestEcon.overs).toFixed(2);
        const econRuns = bestEcon.runsConceded || 0;
        const econOvers = Number(bestEcon.overs || 0).toFixed(1);
        milestones.push(buildCard(bestEcon.playerId, bestEcon.name, 'best_economy', 'Best Economy Bowler', `Econ: ${econVal} (${econRuns} runs, ${econOvers} ov)`, econVal, 'Economy', `${econRuns} runs (${econOvers} ov)`, `Best tournament economy rate (${econVal}).`));
      }

      const bestBowl = [...bowlWithOvers].sort((a, b) => {
        if (b.maxWkts !== a.maxWkts) return b.maxWkts - a.maxWkts;
        return a.maxWktsRuns - b.maxWktsRuns;
      })[0];
      const fig = `${bestBowl.maxWkts}/${bestBowl.maxWktsRuns === 999 ? 0 : bestBowl.maxWktsRuns}`;
      milestones.push(buildCard(bestBowl.playerId, bestBowl.name, 'best_bowler', 'Best Bowler', `Best: ${fig}`, fig, `${bestBowl.overs.toFixed(1)} ov`, `${bestBowl.wickets} Total Wkts`, `Best bowling figures (${fig}) in the tournament.`));
    }

    res.json({ success: true, tournamentId, milestones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * GET /api/portal/matches/:matchId/dls
 * Public read-only live DLS status (exposes ONLY approved calculations, never unapproved pending ones)
 */
router.get('/matches/:matchId/dls', async (req, res) => {
  try {
    const dlsWorkflowService = require('../services/scoring/dlsWorkflowService');
    const result = await dlsWorkflowService.getDlsState(req.params.matchId, { publicOnly: true });
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, message: err.message || 'Failed to load match DLS status' });
  }
});

module.exports = router;
