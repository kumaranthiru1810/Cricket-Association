/**
 * services/scoring/extrasService.js
 * Handles penalty runs and extras calculations.
 */

const db = require('../../config/db');
const { broadcastScoreUpdate } = require('./deliveryHelpers');

class ExtrasService {
  /**
   * Slide Menu: Penalty Runs (Batting or Bowling 5 points)
   */
  async addPenalty(matchId, penaltyData = {}) {
    await db.initDb();
    const match = await db.models.Match.findOne({ id: matchId });
    if (!match) throw { status: 404, message: 'Match not found.' };

    let currentInnings = await db.models.Innings.findOne({
      match_id: matchId,
      innings_number: match.current_innings_number || 1,
      is_completed: false,
      status: { $ne: 'SCHEDULED' }
    });
    if (!currentInnings) {
      currentInnings = await db.models.Innings.findOne({ match_id: matchId, is_completed: false, status: { $ne: 'SCHEDULED' } }).sort({ innings_number: 1 });
    }
    if (!currentInnings) {
      currentInnings = await db.models.Innings.findOne({ match_id: matchId, status: { $ne: 'SCHEDULED' } }).sort({ innings_number: -1 });
    }
    if (!currentInnings) throw { status: 400, message: 'No innings found for penalty.' };

    const points = penaltyData.points ? parseInt(penaltyData.points, 10) : 5;
    const penaltyType = penaltyData.type || 'Batting Penalty';
    const isBowlingPenalty = String(penaltyType).toLowerCase().includes('bowling');
    const reason = (penaltyData.reason || 'Penalty Points awarded').trim();
    const targetTeamName = penaltyData.targetTeamName || penaltyData.teamName || (isBowlingPenalty ? (match.team_b_name || 'Bowling Team') : (match.team_a_name || 'Batting Team'));
    const targetTeamId = penaltyData.targetTeamId || null;

    // Under MCC Laws & Scorer Rule:
    // - Batting Penalty (batting infraction) -> +points awarded to Bowling/Opponent team (other innings)
    // - Bowling Penalty in 1st innings -> saved onto 2nd innings so it is shown when 2nd innings starts
    // - Bowling Penalty in 2nd innings -> +points awarded to Batting team (currentInnings)
    let creditedInnings = currentInnings;
    if (!isBowlingPenalty || currentInnings.innings_number === 1) {
      const otherInningsNum = currentInnings.innings_number === 1 ? 2 : 1;
      let otherInnings = await db.models.Innings.findOne({ match_id: matchId, innings_number: otherInningsNum });
      if (!otherInnings) {
        otherInnings = await db.models.Innings.create({
          id: `INN-${matchId}-${otherInningsNum}`,
          match_id: matchId,
          innings_number: otherInningsNum,
          batting_team_id: currentInnings.bowling_team_id,
          bowling_team_id: currentInnings.batting_team_id,
          total_runs: 0,
          wickets: 0,
          overs: 0,
          balls: 0,
          status: 'SCHEDULED',
          is_completed: false,
          is_over_complete: false,
          extras: { wides: 0, no_balls: 0, byes: 0, leg_byes: 0, total: 0 }
        });
      }
      creditedInnings = otherInnings;
    }

    creditedInnings.total_runs += points;
    if (!creditedInnings.extras) {
      creditedInnings.extras = { wides: 0, no_balls: 0, byes: 0, leg_byes: 0, penalty: 0, total: 0 };
    }
    creditedInnings.extras.penalty = (creditedInnings.extras.penalty || 0) + points;
    creditedInnings.extras.total = (creditedInnings.extras.total || 0) + points;
    await creditedInnings.save();

    // Sync Match score_a / score_b only if the credited innings has already started (not SCHEDULED)
    const matchPatch = {};
    if (creditedInnings.status !== 'SCHEDULED') {
      const creditedScoreStr = `${creditedInnings.total_runs}/${creditedInnings.wickets} (${creditedInnings.overs}.${creditedInnings.balls} Ov)`;
      if (creditedInnings.batting_team_id === match.team_a_id) {
        matchPatch.score_a = creditedScoreStr;
      } else {
        matchPatch.score_b = creditedScoreStr;
      }
    }
    if (creditedInnings.innings_number === 1 && currentInnings.innings_number === 2) {
      matchPatch.target_runs = creditedInnings.total_runs + 1;
      currentInnings.target = matchPatch.target_runs;
      await currentInnings.save();
    }
    if (Object.keys(matchPatch).length > 0) {
      await db.models.Match.updateOne({ id: matchId }, { $set: matchPatch });
    }

    const deliveryId = `DEL-${matchId}-${Date.now()}`;
    await db.models.Delivery.create({
      id: deliveryId,
      match_id: matchId,
      innings_id: creditedInnings.id,
      over_number: (creditedInnings.overs || 0) + 1,
      ball_number: creditedInnings.balls,
      striker_id: creditedInnings.current_striker_id || currentInnings.current_striker_id || 'P1',
      non_striker_id: creditedInnings.current_non_striker_id || currentInnings.current_non_striker_id || 'P2',
      bowler_id: creditedInnings.current_bowler_id || currentInnings.current_bowler_id || 'B1',
      runs_batter: 0,
      runs_extras: points,
      total_runs: points,
      extra_type: 'PENALTY',
      is_legal_delivery: false,
      reason: `[${penaltyType}] ${targetTeamName ? `(${targetTeamName}) ` : ''}${reason}`,
      commentary: `Penalty of ${points} runs awarded against ${targetTeamName}: ${reason}`
    });

    try {
      if (db.models.Notification) {
        const notifId = `NOTIF-PENALTY-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
        await db.models.Notification.create({
          id: notifId,
          type: 'PENALTY',
          title: `⚠️ Official Match Notice: ${points} Runs Penalty (${targetTeamName})`,
          message: `Official Scorer & Match Notice: A penalty of ${points} runs was awarded against ${targetTeamName} (${penaltyType}). Reason: "${reason}". Match: ${match.team_a_name || 'Team A'} vs ${match.team_b_name || 'Team B'}.`,
          reference_id: targetTeamId || matchId,
          status: 'UNREAD',
          created_at: new Date()
        });
      }
    } catch (notifErr) {
      console.warn('Penalty notification create note:', notifErr.message);
    }

    try {
      broadcastScoreUpdate(matchId, {
        action: 'PENALTY_AWARDED',
        points,
        reason,
        targetTeamName,
        score: `${currentInnings.total_runs}/${currentInnings.wickets}`
      });
    } catch (_) {}

    return {
      success: true,
      message: `${points} Penalty runs successfully recorded.`,
      points,
      reason
    };
  }
}

module.exports = new ExtrasService();

