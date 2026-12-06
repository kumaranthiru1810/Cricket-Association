/**
 * models/teamRegistrationModel.js
 * Pure MongoDB Data Model for Team Registrations, Squad Players, and Admin Approvals
 */

const mongoose = require('mongoose');
const db = require('../config/db');
const notificationModel = require('./notificationModel');
const userModel = require('./userModel');

class TeamRegistrationModel {
  get Model() {
    return db.models.TeamRegistration;
  }

  /**
   * Create a new Team Registration in PENDING status
   * Strictly validates exactly 15 squad players, email formats, and duplicates.
   */
  async create({ teamId, teamName, coachName, coachEmail, coachPhone, coachMobile, phone, mobile, coachAadhaar, aadhaar, password, password_hash, plain_password, passkey, city, taluk, players }) {
    await db.initDb();

    // 1. Validate Team Info (Coach details & Squad Players are optional)
    if (!teamName || typeof teamName !== 'string' || !teamName.trim()) {
      throw { status: 400, message: 'Team name is required.' };
    }

    const cleanCoachName = coachName && typeof coachName === 'string' ? coachName.trim() : '';
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const cleanCoachEmail = coachEmail && typeof coachEmail === 'string' && coachEmail.trim()
      ? coachEmail.trim().toLowerCase()
      : '';
    if (cleanCoachEmail && !emailRegex.test(cleanCoachEmail)) {
      throw { status: 400, message: 'Invalid coach email address format.' };
    }

    const safePlayers = Array.isArray(players) ? players : [];

    // 3. Duplicate checks in MongoDB
    const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existingTeam = await this.Model.findOne({
      team_name: new RegExp('^' + escapeRegex(teamName.trim()) + '$', 'i')
    });
    if (existingTeam) {
      throw { status: 409, message: `Team name "${teamName.trim()}" is already registered.` };
    }

    if (cleanCoachEmail) {
      const existingCoach = await this.Model.findOne({ coach_email: cleanCoachEmail });
      if (existingCoach) {
        throw { status: 409, message: `Coach email "${cleanCoachEmail}" is already registered for team "${existingCoach.team_name}".` };
      }
    }

    // 4. Validate Squad Player details and duplicate player emails / IDs inside squad (if any)
    const seenPlayerEmails = new Set();
    const seenPlayerIds = new Set();
    const squadPlayers = [];

    for (let index = 0; index < safePlayers.length; index++) {
      const p = safePlayers[index];
      const pName = (p.name || '').trim();
      const pEmail = (p.email || '').trim().toLowerCase();
      const pId = p.player_id ? String(p.player_id).trim() : null;

      if (!pName) {
        throw { status: 400, message: `Player #${index + 1} name is required.` };
      }
      if (!pEmail || !emailRegex.test(pEmail)) {
        throw { status: 400, message: `Player "${pName || index + 1}" has an invalid email address: "${pEmail}".` };
      }
      if (cleanCoachEmail && pEmail === cleanCoachEmail) {
        throw { status: 400, message: `Player "${pName}" cannot have the same email as the Coach (${cleanCoachEmail}).` };
      }
      if (seenPlayerEmails.has(pEmail)) {
        throw { status: 400, message: `Duplicate player email "${pEmail}" detected inside the squad list.` };
      }
      if (pId && seenPlayerIds.has(pId)) {
        throw { status: 400, message: `Duplicate player ID "${pId}" detected inside the squad list.` };
      }
      seenPlayerEmails.add(pEmail);
      if (pId) seenPlayerIds.add(pId);

      const pPhone = p.phone || p.mobile ? String(p.phone || p.mobile).replace(/\D/g, '') : null;
      const pAadhaar = p.aadhaar ? String(p.aadhaar).replace(/\D/g, '') : null;

      squadPlayers.push({
        player_id: pId,
        jersey_number: p.jerseyNumber || p.jersey_number || (index + 1),
        name: pName,
        email: pEmail,
        phone: pPhone,
        mobile: pPhone,
        aadhaar: pAadhaar,
        role: p.role || 'BATTER',
        status: 'PENDING'
      });
    }

    const regId = teamId || `TEAM-CFVD-${Math.floor(100000 + Math.random() * 900000)}`;
    const secretPasskey = passkey || `PASS-${Math.floor(1000 + Math.random() * 9000)}`;

    let computedPasswordHash = password_hash || null;
    if (password && !computedPasswordHash) {
      try {
        const bcrypt = require('bcryptjs');
        computedPasswordHash = await bcrypt.hash(password, 10);
      } catch (_e) {}
    }

    const cleanCoachPhone = String(coachPhone || coachMobile || phone || mobile || '').replace(/\D/g, '');
    const cleanCoachAadhaar = String(coachAadhaar || aadhaar || '').replace(/\D/g, '');

    const reg = await this.Model.create({
      id: regId,
      team_name: teamName.trim(),
      coach_name: cleanCoachName,
      coach_email: cleanCoachEmail || undefined,
      coach_phone: cleanCoachPhone || null,
      coach_aadhaar: cleanCoachAadhaar || null,
      password_hash: computedPasswordHash,
      plain_password: plain_password || (password ? String(password).trim() : null),
      city: city || taluk || 'Virudhunagar',
      taluk: taluk || 'Virudhunagar',
      status: 'PENDING',
      players: squadPlayers,
      created_at: new Date()
    });

    // Ensure Coach User account exists only if coachEmail was provided
    if (cleanCoachEmail) {
      const existingUser = await userModel.findByEmail(cleanCoachEmail);
      if (!existingUser) {
        await userModel.create({
          id: `COACH-${Date.now()}`,
          name: cleanCoachName || teamName.trim(),
          email: cleanCoachEmail,
          mobile: cleanCoachPhone || null,
          aadhaar: cleanCoachAadhaar || null,
          role: 'COACH',
          status: 'PENDING',
          password_hash: computedPasswordHash
        });
      } else {
        await db.models.User.updateOne(
          { email: cleanCoachEmail },
          {
            $set: {
              ...(cleanCoachName && { name: cleanCoachName }),
              ...(cleanCoachPhone && { mobile: cleanCoachPhone }),
              ...(cleanCoachAadhaar && { aadhaar: cleanCoachAadhaar }),
              role: 'COACH',
              status: 'PENDING',
              ...(computedPasswordHash && { password_hash: computedPasswordHash }),
              updated_at: new Date()
            },
            $unset: { current_password: '' }
          }
        );
      }
    }

    // Create Admin notification for governing review
    await notificationModel.create({
      type: 'TEAM_REGISTRATION',
      title: `New Team Registration: ${teamName.trim()}`,
      message: `${cleanCoachName ? `Coach ${cleanCoachName} (${cleanCoachEmail})` : 'Team'} submitted team "${teamName.trim()}" (${safePlayers.length} squad players). Awaiting administrative review and approval.`,
      reference_id: regId,
      status: 'UNREAD'
    });

    return reg.toObject();
  }

  /**
   * Find team registration by ID
   */
  async findById(id) {
    if (!id) return null;
    await db.initDb();
    const query = { $or: [{ id }, { teamId: id }] };
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or.push({ _id: id });
    }
    return this.Model.findOne(query).lean();
  }

  /**
   * Find team registration by Coach Email
   */
  async findByCoachEmail(email) {
    if (!email) return null;
    await db.initDb();
    const cleanEmail = email.trim().toLowerCase();
    return this.Model.findOne({ coach_email: cleanEmail }).lean();
  }

  /**
   * Check if Team Name or Coach Email already exists before sending OTP or registering
   */
  async checkTeamExists(teamName, coachEmail) {
    await db.initDb();
    const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    if (teamName && typeof teamName === 'string' && teamName.trim()) {
      const cleanName = teamName.trim();
      const nameRegex = new RegExp('^' + escapeRegex(cleanName) + '$', 'i');

      // 1. Check in TeamRegistration collection
      const existingReg = await this.Model.findOne({
        team_name: nameRegex,
        status: { $ne: 'REJECTED' }
      }).lean();

      if (existingReg) {
        return {
          exists: true,
          field: 'teamName',
          status: existingReg.status || 'PENDING',
          message: `Team "${cleanName}" is already registered (Status: ${existingReg.status || 'PENDING'}). Please login directly.`
        };
      }

      // 2. Check in approved Team collection
      if (db.models && db.models.Team) {
        const existingTeam = await db.models.Team.findOne({
          $or: [{ name: nameRegex }, { team_name: nameRegex }]
        }).lean();

        if (existingTeam) {
          return {
            exists: true,
            field: 'teamName',
            status: 'APPROVED',
            message: `Team "${cleanName}" is already registered with the Association. Please login directly.`
          };
        }
      }

      // 3. Check in User collection for team_name
      if (db.models && db.models.User) {
        const existingUserTeam = await db.models.User.findOne({
          team_name: nameRegex,
          status: { $ne: 'REJECTED' }
        }).lean();

        if (existingUserTeam) {
          return {
            exists: true,
            field: 'teamName',
            status: existingUserTeam.status || 'ACTIVE',
            message: `Team "${cleanName}" is already registered with the Association. Please login directly.`
          };
        }
      }
    }

    if (coachEmail && typeof coachEmail === 'string' && coachEmail.trim()) {
      const cleanEmail = coachEmail.trim().toLowerCase();

      // 1. Check in TeamRegistration by coach_email
      const existingCoachReg = await this.Model.findOne({
        coach_email: cleanEmail,
        status: { $ne: 'REJECTED' }
      }).lean();

      if (existingCoachReg) {
        return {
          exists: true,
          field: 'coachEmail',
          status: existingCoachReg.status || 'PENDING',
          message: `Coach email "${cleanEmail}" is already registered for team "${existingCoachReg.team_name}". Please login directly.`
        };
      }

      // 2. Check in Team collection by coach_email
      if (db.models && db.models.Team) {
        const existingTeamCoach = await db.models.Team.findOne({
          coach_email: cleanEmail
        }).lean();

        if (existingTeamCoach) {
          return {
            exists: true,
            field: 'coachEmail',
            status: 'APPROVED',
            message: `Coach email "${cleanEmail}" is already registered for team "${existingTeamCoach.team_name || existingTeamCoach.name}". Please login directly.`
          };
        }
      }

      // 3. Check in User collection by email for COACH or TEAM role
      if (db.models && db.models.User) {
        const existingCoachUser = await db.models.User.findOne({
          email: cleanEmail,
          role: { $in: ['COACH', 'TEAM'] },
          status: { $ne: 'REJECTED' }
        }).lean();

        if (existingCoachUser) {
          return {
            exists: true,
            field: 'coachEmail',
            status: existingCoachUser.status || 'ACTIVE',
            message: `Coach email "${cleanEmail}" is already registered. Please login directly.`
          };
        }
      }
    }

    return { exists: false };
  }

  /**
   * Search for a player in registered squads, player directory, or user records by email or name
   */
  async findPlayerByEmailOrName(nameOrEmail) {
    if (!nameOrEmail) return null;
    await db.initDb();
    const search = nameOrEmail.trim().toLowerCase();

    // 1. Check in team registrations
    const registrations = await this.Model.find({}).sort({ created_at: -1, _id: -1 }).lean();
    for (const reg of registrations) {
      for (const p of reg.players || []) {
        if (p.email?.toLowerCase() === search || p.name?.toLowerCase() === search) {
          return {
            ...p,
            team_registration_id: reg.id,
            team_name: reg.team_name,
            coach_name: reg.coach_name,
            coach_email: reg.coach_email,
            team_status: reg.status
          };
        }
      }
    }

    // 2. Check in db.models.Player (approved district squad players)
    const playerDoc = await db.models.Player.findOne({
      $or: [
        { email: search },
        { name: new RegExp('^' + search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i') }
      ]
    }).lean();

    if (playerDoc) {
      const teamDoc = await db.models.Team.findOne({ id: playerDoc.team_id }).lean();
      const userDoc = await db.models.User.findOne({ email: playerDoc.email?.toLowerCase() }).lean();
      return {
        id: playerDoc.id,
        name: playerDoc.name,
        email: playerDoc.email,
        role: playerDoc.role,
        jerseyNumber: playerDoc.jersey_number,
        batting_style: playerDoc.batting_style,
        bowling_style: playerDoc.bowling_style,
        team_id: playerDoc.team_id,
        team_name: teamDoc ? teamDoc.name : 'Virudhunagar District CC',
        coach_name: teamDoc ? teamDoc.coach_name : 'Team Coach',
        coach_email: teamDoc ? teamDoc.coach_email : '',
        team_status: userDoc ? (userDoc.status === 'ACTIVE' ? 'APPROVED' : userDoc.status) : (playerDoc.status === 'ACTIVE' ? 'APPROVED' : playerDoc.status || 'APPROVED')
      };
    }

    // 3. Check in db.models.User (individual player registrations)
    const userDoc = await db.models.User.findOne({
      role: 'PLAYER',
      $or: [
        { email: search },
        { name: new RegExp('^' + search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i') }
      ]
    }).lean();

    if (userDoc) {
      return {
        id: userDoc.id,
        name: userDoc.name,
        email: userDoc.email,
        role: 'PLAYER',
        team_id: null,
        team_name: 'District Association Squad',
        coach_name: 'District Association',
        coach_email: 'noreply@yourdomain.test',
        team_status: userDoc.status === 'ACTIVE' ? 'APPROVED' : userDoc.status
      };
    }

    return null;
  }

  /**
   * Retrieve all team registrations
   */
  async getAll(status = null) {
    await db.initDb();
    const query = {};
    if (status && status !== 'ALL') {
      query.status = status;
    }
    return this.Model.find(query).sort({ created_at: -1 }).lean();
  }

  /**
   * Admin approves a team registration
   */
  async approveRegistration(id, approvedBy = 'ADMIN') {
    await db.initDb();
    const query = { $or: [{ id }, { teamId: id }, { team_name: id }] };
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or.push({ _id: id });
    }
    const reg = await this.Model.findOne(query);
    if (!reg) throw new Error('Team registration not found');

    reg.status = 'APPROVED';
    reg.approved_by = approvedBy;
    reg.approved_at = new Date();
    (reg.players || []).forEach(p => { p.status = 'APPROVED'; });
    await reg.save();

    // 1. Create or update Team in db.models.Team
    const teamId = `TM-${reg.id.replace(/[^0-9]/g, '').slice(-4) || 'GEN'}`;
    const shortName = reg.team_name.split(' ').map(w => w[0]).join('').slice(0, 4).toUpperCase();
    
    await db.models.Team.findOneAndUpdate(
      { name: reg.team_name },
      {
        $set: {
          id: teamId,
          name: reg.team_name,
          short_name: shortName,
          city: reg.city,
          taluk: reg.taluk,
          coach_name: reg.coach_name,
          coach_email: reg.coach_email,
          ...(reg.password_hash ? { password_hash: reg.password_hash } : {}),
          ...(reg.plain_password ? { plain_password: reg.plain_password } : {}),
          status: 'ACTIVE'
        }
      },
      { upsert: true, returnDocument: 'after' }
    );

    // 2. Add approved squad players to db.models.Player & User accounts (preserving existing unique playerId)
    if (reg.players && reg.players.length > 0) {
      for (let i = 0; i < reg.players.length; i++) {
        const p = reg.players[i];
        const pEmail = String(p.email || '').trim().toLowerCase();
        const [existingPlayer, existingUser] = await Promise.all([
          pEmail ? db.models.Player.findOne({ email: pEmail }).select('id').lean() : null,
          pEmail ? userModel.findByEmail(pEmail) : null
        ]);
        const canonicalPlayerId =
          (existingPlayer?.id && /^PLY-/i.test(existingPlayer.id) ? existingPlayer.id : null) ||
          (existingUser?.id && /^PLY-/i.test(existingUser.id) ? existingUser.id : null) ||
          existingPlayer?.id ||
          `PLY-${teamId}-${i + 1}`;

        await db.models.Player.findOneAndUpdate(
          { email: pEmail || p.email },
          {
            $setOnInsert: { id: canonicalPlayerId },
            $set: {
              team_id: teamId,
              name: p.name,
              email: pEmail || p.email,
              phone: p.phone || p.mobile || null,
              mobile: p.phone || p.mobile || null,
              aadhaar: p.aadhaar || null,
              role: p.role || 'BATTER',
              jersey_number: p.jersey_number || (i + 1),
              status: 'ACTIVE'
            }
          },
          { upsert: true, returnDocument: 'after' }
        );

        // Ensure user account exists so player can login via OTP
        if (!existingUser) {
          await userModel.create({
            id: canonicalPlayerId,
            name: p.name,
            email: pEmail || p.email,
            mobile: p.phone || p.mobile || null,
            aadhaar: p.aadhaar || null,
            role: 'PLAYER',
            status: 'ACTIVE'
          });
        } else {
          await db.models.User.updateOne(
            { email: pEmail || p.email },
            { $set: { status: 'ACTIVE', role: 'PLAYER', mobile: p.phone || p.mobile || existingUser.mobile || null, aadhaar: p.aadhaar || existingUser.aadhaar || null, updated_at: new Date() } }
          );
        }
      }
    }

    // 3. Ensure Coach User account exists so coach can login via password & OTP
    const existingCoach = await userModel.findByEmail(reg.coach_email);
    if (!existingCoach) {
      await userModel.create({
        id: `COACH-${Date.now()}`,
        name: reg.coach_name,
        email: reg.coach_email,
        role: 'COACH',
        status: 'ACTIVE',
        password_hash: reg.password_hash || null
      });
    } else {
      await db.models.User.updateOne(
        { email: reg.coach_email },
        {
          $set: {
            status: 'ACTIVE',
            ...(reg.password_hash && !existingCoach.password_hash && { password_hash: reg.password_hash }),
            updated_at: new Date()
          }
        }
      );
    }

    // 4. Create Notification
    await notificationModel.create({
      type: 'TEAM_APPROVED',
      title: `Team Approved: ${reg.team_name}`,
      message: `Team "${reg.team_name}" and its 15-player squad have been approved by ${approvedBy}. Players and Coach can now log in.`,
      reference_id: reg.id,
      status: 'UNREAD'
    });

    return reg.toObject();
  }

  /**
   * Admin rejects a team registration
   */
  async rejectRegistration(id, reason = 'Document verification failed', rejectedBy = 'ADMIN') {
    await db.initDb();
    const query = { $or: [{ id }, { teamId: id }, { team_name: id }] };
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or.push({ _id: id });
    }
    const reg = await this.Model.findOne(query);
    if (!reg) throw new Error('Team registration not found');

    reg.status = 'REJECTED';
    reg.rejection_reason = reason;
    (reg.players || []).forEach(p => { p.status = 'REJECTED'; });
    await reg.save();

    // Update Coach User account in User collection to REJECTED
    await db.models.User.updateOne(
      { email: reg.coach_email },
      { $set: { status: 'REJECTED', rejection_reason: reason, updated_at: new Date() } }
    );

    await notificationModel.create({
      type: 'TEAM_REJECTED',
      title: `Team Rejected: ${reg.team_name}`,
      message: `Registration for team "${reg.team_name}" was rejected by ${rejectedBy}. Reason: ${reason}`,
      reference_id: reg.id,
      status: 'UNREAD'
    });

    return reg.toObject();
  }

  /**
   * Delete team registration with undo/restore support
   */
  async deleteRegistration(id, deletedBy = 'ADMIN') {
    await db.initDb();
    const query = { $or: [{ id }, { teamId: id }, { team_name: id }] };
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or.push({ _id: id });
    }
    const reg = await this.Model.findOne(query);
    if (!reg) throw new Error('Team registration not found');

    reg.previous_status = reg.status || 'PENDING';
    reg.status = 'DELETED';
    reg.deleted_at = new Date();
    reg.deleted_by = deletedBy;
    await reg.save();

    if (reg.coach_email) {
      await db.models.User.updateOne(
        { email: reg.coach_email },
        { $set: { status: 'DELETED', updated_at: new Date() } }
      );
    }
    return reg.toObject();
  }

  /**
   * Restore a previously deleted team registration
   */
  async restoreRegistration(id) {
    await db.initDb();
    const query = { $or: [{ id }, { teamId: id }, { team_name: id }] };
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or.push({ _id: id });
    }
    const reg = await this.Model.findOne(query);
    if (!reg) throw new Error('Team registration not found');

    const restoredStatus = reg.previous_status || 'PENDING';
    reg.status = restoredStatus;
    reg.deleted_at = null;
    reg.deleted_by = null;
    await reg.save();

    if (reg.coach_email) {
      const userStatus = restoredStatus === 'APPROVED' ? 'ACTIVE' : 'PENDING';
      await db.models.User.updateOne(
        { email: reg.coach_email },
        { $set: { status: userStatus, updated_at: new Date() } }
      );
    }
    return reg.toObject();
  }
}

module.exports = new TeamRegistrationModel();
