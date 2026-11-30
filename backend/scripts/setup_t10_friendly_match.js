/**
 * backend/scripts/setup_t10_friendly_match.js
 * Creates the T10 Friendly Cup tournament, Lions & Tigers teams (11 players each,
 * named players + bench players, all with <name>@gmail.com / <name>A123@),
 * an approved Scorer (t10scorer@gmail.com / scorerA123@), and schedules Match 1
 * ready to start in the Scorer panel.
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('../config/db');

function ensureSamplePhoto() {
  const dir = path.join(__dirname, '../uploads/players');
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, 't10_player_avatar.png');
  if (!fs.existsSync(target)) {
    const fallback = path.join(__dirname, '../../mobile_frontend/assets/icon.png');
    if (fs.existsSync(fallback)) {
      fs.copyFileSync(fallback, target);
    } else {
      // Minimal valid 1x1 PNG
      const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      fs.writeFileSync(target, Buffer.from(b64, 'base64'));
    }
  }
  return '/uploads/players/t10_player_avatar.png';
}

const ROLE_META = {
  BATSMAN: { playerRole: 'BATTER', displayRole: 'Batsman', regRole: 'Batter', batting: 'Right-Handed Batsman', bowling: 'None' },
  ALL_ROUNDER: { playerRole: 'ALL_ROUNDER', displayRole: 'All-Rounder', regRole: 'All-Rounder', batting: 'Right-Handed Batsman', bowling: 'Right-Arm Medium Pace' },
  WICKETKEEPER: { playerRole: 'WICKET_KEEPER', displayRole: 'Wicket Keeper', regRole: 'Wicket Keeper', batting: 'Right-Handed Batsman', bowling: 'None' },
  BOWLER: { playerRole: 'BOWLER', displayRole: 'Bowler', regRole: 'Bowler', batting: 'Right-Handed Batsman', bowling: 'Right-Arm Fast' }
};

async function upsertPlayer({ id, name, slug, teamId, teamName, roleKey, jersey, mobileSuffix, photoUrl, isCaptain = false, isKeeper = false }) {
  const { User, Player } = db.models;
  const email = `${slug}@gmail.com`;
  const rawPassword = `${slug}A123@`;
  const passwordHash = await bcrypt.hash(rawPassword, 12);
  const meta = ROLE_META[roleKey];
  const mobile = `98765${String(mobileSuffix).padStart(5, '0')}`;

  await User.findOneAndUpdate(
    { email },
    {
      $set: {
        id,
        name: name.toUpperCase(),
        email,
        mobile,
        password_hash: passwordHash,
        role: 'PLAYER',
        status: 'ACTIVE',
        approval_status: 'APPROVED',
        email_verified: true,
        photo: photoUrl,
        image_path: photoUrl,
        photo_verification_status: 'VERIFIED',
        photo_status: 'APPROVED',
        player_details: {
          role: meta.displayRole,
          playing_role: meta.displayRole,
          category: 'Senior Men',
          taluk: 'Virudhunagar',
          club_choice: teamName,
          team_id: teamId,
          team_name: teamName,
          phone: mobile,
          mobile,
          batting_style: meta.batting,
          bowling_style: meta.bowling,
          is_wicket_keeper: isKeeper,
          photo: photoUrl,
          image_path: photoUrl,
          photo_verification_status: 'VERIFIED'
        }
      }
    },
    { upsert: true, returnDocument: 'after' }
  );

  await Player.findOneAndUpdate(
    { email },
    {
      $set: {
        id,
        team_id: teamId,
        club_choice: teamName,
        name: name.toUpperCase(),
        email,
        mobile,
        phone: mobile,
        role: meta.playerRole,
        jersey_number: jersey,
        batting_style: meta.batting,
        bowling_style: meta.bowling,
        is_captain: isCaptain,
        is_wicket_keeper: isKeeper,
        status: 'ACTIVE',
        photo: photoUrl
      }
    },
    { upsert: true, returnDocument: 'after' }
  );

  return {
    id,
    player_id: id,
    name: name.toUpperCase(),
    email,
    password: rawPassword,
    role: meta.displayRole,
    jerseyNumber: jersey,
    jersey_number: jersey,
    battingStyle: meta.batting,
    batting_style: meta.batting,
    bowlingStyle: meta.bowling,
    bowling_style: meta.bowling,
    mobile,
    status: 'ACTIVE'
  };
}

async function run() {
  await db.initDb();
  const { User, Team, TeamRegistration, Scorer, Tournament, TournamentRegistration, Match } = db.models;

  const photoUrl = ensureSamplePhoto();
  const today = new Date().toISOString().slice(0, 10);

  // 1. Scorer account
  const scorerId = 'SCR-T10';
  const scorerEmail = 't10scorer@gmail.com';
  const scorerPass = 'scorerA123@';
  const scorerHash = await bcrypt.hash(scorerPass, 12);

  await User.findOneAndUpdate(
    { email: scorerEmail },
    {
      $set: {
        id: scorerId,
        name: 'T10 Official Scorer',
        email: scorerEmail,
        mobile: '9876500100',
        password_hash: scorerHash,
        role: 'SCORER',
        status: 'ACTIVE',
        approval_status: 'APPROVED',
        email_verified: true
      }
    },
    { upsert: true }
  );

  await Scorer.findOneAndUpdate(
    { email: scorerEmail },
    {
      $set: {
        id: scorerId,
        full_name: 'T10 Official Scorer',
        email: scorerEmail,
        mobile: '9876500100',
        taluk: 'Virudhunagar',
        certification_level: 'District Certified',
        status: 'APPROVED',
        password_hash: scorerHash
      }
    },
    { upsert: true }
  );

  // 2. Teams & Coaches
  const lionsTeamId = 'TM-LIONS-T10';
  const tigersTeamId = 'TM-TIGERS-T10';
  const lionsCoachEmail = 'lionscoach@gmail.com';
  const lionsCoachPass = 'lionsA123@';
  const tigersCoachEmail = 'tigerscoach@gmail.com';
  const tigersCoachPass = 'tigersA123@';

  const lionsSpec = [
    { name: 'Arun', slug: 'arun', roleKey: 'BATSMAN', isCaptain: true },
    { name: 'Bala', slug: 'bala', roleKey: 'BATSMAN' },
    { name: 'Chandru', slug: 'chandru', roleKey: 'ALL_ROUNDER' },
    { name: 'Dev', slug: 'dev', roleKey: 'WICKETKEEPER', isKeeper: true },
    { name: 'Ezhil', slug: 'ezhil', roleKey: 'BOWLER' },
    { name: 'Farook', slug: 'farook', roleKey: 'BOWLER' },
    { name: 'Gopal', slug: 'gopal', roleKey: 'BOWLER' },
    { name: 'Hemanth', slug: 'hemanth', roleKey: 'BOWLER' },
    { name: 'Lions Bench One', slug: 'lionsbench1', roleKey: 'BATSMAN' },
    { name: 'Lions Bench Two', slug: 'lionsbench2', roleKey: 'BATSMAN' },
    { name: 'Lions Bench Three', slug: 'lionsbench3', roleKey: 'BOWLER' }
  ];

  const tigersSpec = [
    { name: 'Karthik', slug: 'karthik', roleKey: 'BATSMAN', isCaptain: true },
    { name: 'Logesh', slug: 'logesh', roleKey: 'BATSMAN' },
    { name: 'Imran', slug: 'imran', roleKey: 'ALL_ROUNDER' },
    { name: 'Jeeva', slug: 'jeeva', roleKey: 'WICKETKEEPER', isKeeper: true },
    { name: 'Gokul', slug: 'gokul', roleKey: 'BOWLER' },
    { name: 'Hari', slug: 'hari', roleKey: 'BOWLER' },
    { name: 'Mani', slug: 'mani', roleKey: 'BOWLER' },
    { name: 'Tigers Bench One', slug: 'tigersbench1', roleKey: 'BATSMAN' },
    { name: 'Tigers Bench Two', slug: 'tigersbench2', roleKey: 'BATSMAN' },
    { name: 'Tigers Bench Three', slug: 'tigersbench3', roleKey: 'BOWLER' },
    { name: 'Tigers Bench Four', slug: 'tigersbench4', roleKey: 'BOWLER' }
  ];

  const lionsPlayers = [];
  for (let i = 0; i < lionsSpec.length; i++) {
    const s = lionsSpec[i];
    lionsPlayers.push(await upsertPlayer({
      id: `PLY-LIONS-${i + 1}`,
      name: s.name,
      slug: s.slug,
      teamId: lionsTeamId,
      teamName: 'Lions',
      roleKey: s.roleKey,
      jersey: i + 1,
      mobileSuffix: 11000 + i + 1,
      photoUrl,
      isCaptain: Boolean(s.isCaptain),
      isKeeper: Boolean(s.isKeeper)
    }));
  }

  const tigersPlayers = [];
  for (let i = 0; i < tigersSpec.length; i++) {
    const s = tigersSpec[i];
    tigersPlayers.push(await upsertPlayer({
      id: `PLY-TIGERS-${i + 1}`,
      name: s.name,
      slug: s.slug,
      teamId: tigersTeamId,
      teamName: 'Tigers',
      roleKey: s.roleKey,
      jersey: i + 1,
      mobileSuffix: 22000 + i + 1,
      photoUrl,
      isCaptain: Boolean(s.isCaptain),
      isKeeper: Boolean(s.isKeeper)
    }));
  }

  const setupTeam = async ({ teamId, teamName, coachName, coachEmail, coachPass, players }) => {
    const hash = await bcrypt.hash(coachPass, 12);
    await User.findOneAndUpdate(
      { email: coachEmail },
      {
        $set: {
          id: `USR-${teamId}`,
          name: coachName,
          email: coachEmail,
          mobile: '9876543001',
          password_hash: hash,
          role: 'COACH',
          status: 'ACTIVE',
          approval_status: 'APPROVED',
          email_verified: true
        }
      },
      { upsert: true }
    );

    await Team.findOneAndUpdate(
      { id: teamId },
      {
        $set: {
          id: teamId,
          team_id: teamId,
          name: teamName,
          short_name: teamName.slice(0, 3).toUpperCase(),
          city: 'Virudhunagar',
          taluk: 'Virudhunagar',
          coach_name: coachName,
          coach_email: coachEmail,
          status: 'ACTIVE'
        }
      },
      { upsert: true }
    );

    await TeamRegistration.findOneAndUpdate(
      { id: teamId },
      {
        $set: {
          id: teamId,
          team_id: teamId,
          team_name: teamName,
          coach_name: coachName,
          coach_email: coachEmail,
          city: 'Virudhunagar',
          taluk: 'Virudhunagar',
          status: 'APPROVED',
          password_hash: hash,
          squad_count: players.length,
          players: players.map(({ password: _p, ...rest }) => rest)
        }
      },
      { upsert: true }
    );
  };

  await setupTeam({
    teamId: lionsTeamId,
    teamName: 'Lions',
    coachName: 'Lions Coach',
    coachEmail: lionsCoachEmail,
    coachPass: lionsCoachPass,
    players: lionsPlayers
  });

  await setupTeam({
    teamId: tigersTeamId,
    teamName: 'Tigers',
    coachName: 'Tigers Coach',
    coachEmail: tigersCoachEmail,
    coachPass: tigersCoachPass,
    players: tigersPlayers
  });

  // 3. T10 Tournament
  const tournamentId = 'TOUR-T10-FRIENDLY-2026';
  const tournamentName = 'T10 Friendly Cup 2026';

  await Tournament.findOneAndUpdate(
    { id: tournamentId },
    {
      $set: {
        id: tournamentId,
        name: tournamentName,
        short_name: 'T10 Friendly',
        description: 'Friendly T10 10-Over Match (Par Runs 18, SR 160, Economy 9.0, Max 2 Overs/Bowler)',
        tournament_type: 'SINGLE_ROUND_ROBIN',
        category: 'Senior District Trophy',
        gender: 'Men',
        match_format: 'T10',
        format: 'T10',
        overs_per_match: 10,
        season: '2026',
        team_a_name: 'Lions',
        team_b_name: 'Tigers',
        venue: 'Kamarajar District Stadium',
        start_date: today,
        end_date: today,
        playing_xi_size: 11,
        substitute_count: 0,
        playing_rules: {
          powerplay_overs: 3,
          max_outside_powerplay: 2,
          max_outside_post_powerplay: 5,
          max_on_side_fielders: 5,
          max_on_side_behind_crease: 2,
          free_hit_on_all_noballs: true,
          allow_chain_over: false,
          max_overs_per_bowler: 2,
          tie_handling: 'SHARE_POINTS'
        },
        status: 'ONGOING'
      }
    },
    { upsert: true }
  );

  for (const t of [
    { id: lionsTeamId, name: 'Lions', coach: 'Lions Coach', email: lionsCoachEmail },
    { id: tigersTeamId, name: 'Tigers', coach: 'Tigers Coach', email: tigersCoachEmail }
  ]) {
    await TournamentRegistration.findOneAndUpdate(
      { tournament_id: tournamentId, team_id: t.id },
      {
        $set: {
          id: `TREG-${t.id}`,
          tournament_id: tournamentId,
          team_id: t.id,
          team_name: t.name,
          coach_name: t.coach,
          coach_email: t.email,
          status: 'APPROVED'
        }
      },
      { upsert: true }
    );
  }

  // 4. Schedule Match assigned to Scorer
  const matchId = 'MAT-T10-FRIENDLY-01';
  await Match.findOneAndUpdate(
    { id: matchId },
    {
      $set: {
        id: matchId,
        tournament_id: tournamentId,
        tournament_name: tournamentName,
        team_a_id: lionsTeamId,
        team_b_id: tigersTeamId,
        team_a_name: 'Lions',
        team_b_name: 'Tigers',
        venue: 'Kamarajar District Stadium',
        match_date: today,
        match_time: '05:00 PM',
        match_type: 'T10',
        overs_per_side: 10,
        stage: 'FRIENDLY',
        round_number: 1,
        match_number: 1,
        status: 'SCHEDULED',
        assigned_scorer_id: scorerId,
        scorer_name: 'T10 Official Scorer',
        assigned_scorer_name: 'T10 Official Scorer',
        team_a_playing_xi: lionsPlayers.map((p) => p.id),
        team_b_playing_xi: tigersPlayers.map((p) => p.id),
        team_a_substitutes: [],
        team_b_substitutes: [],
        team_a_allocation_status: 'SUBMITTED',
        team_b_allocation_status: 'SUBMITTED',
        team_a_allocation_submitted_at: new Date(),
        team_b_allocation_submitted_at: new Date()
      }
    },
    { upsert: true }
  );

  console.log('\n✅ T10 Friendly Tournament & Match Setup Complete!');
  console.log('Tournament:', tournamentId, '| Format: T10 (10 overs, max 2 overs/bowler)');
  console.log('Match ID:', matchId, '| Lions vs Tigers | Status: SCHEDULED');
  console.log('Scorer Login:', scorerEmail, '| Password:', scorerPass, '| ID:', scorerId);
  console.log('Lions Coach:', lionsCoachEmail, '| Password:', lionsCoachPass);
  console.log('Tigers Coach:', tigersCoachEmail, '| Password:', tigersCoachPass);
  console.log('Players (22 total, 11 per team): <name>@gmail.com / <name>A123@');
  process.exit(0);
}

run().catch((err) => {
  console.error('Setup failed:', err);
  process.exit(1);
});

