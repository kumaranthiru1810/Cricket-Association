/**
 * src/admin/components/AssignPlayerTeamPanel.tsx
 * Player-to-Team Assignment & Shifting Panel for Admin and Super Admin.
 * - Search & select target team by team name
 * - Search & select player by name or phone/jersey/ID number
 * - Assign or shift player from current team to target team (persisted in DB)
 * - View all existing players with their current team and an Edit button to reassign
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Modal,
  Image,
  useWindowDimensions
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { adminApi } from '../services/adminApi';
import { resolveImageUrl } from '../../services/api';
import { showSuccess, showError, showWarning } from '../../utils/sweetalert';

interface AssignableTeam {
  id: string;
  teamId: string;
  name: string;
  shortName?: string;
  city?: string;
  taluk?: string;
  coachName?: string;
  status?: string;
}

interface AssignablePlayer {
  id: string;
  playerId?: string | null;
  userId?: string | null;
  associationPlayerId?: string | null;
  name: string;
  email?: string | null;
  phone?: string | null;
  mobile?: string | null;
  jerseyNumber?: number | null;
  transferRemark?: string | null;
  acknowledgeLetter?: string | null;
  role?: string;
  photo?: string | null;
  status?: string;
  teamId?: string | null;
  teamName: string;
}

export const AssignPlayerTeamPanel: React.FC = () => {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;

  const [teams, setTeams] = useState<AssignableTeam[]>([]);
  const [players, setPlayers] = useState<AssignablePlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Assign Form State
  const [teamSearch, setTeamSearch] = useState('');
  const [selectedTeam, setSelectedTeam] = useState<AssignableTeam | null>(null);
  const [showTeamDropdown, setShowTeamDropdown] = useState(false);

  const [playerSearch, setPlayerSearch] = useState('');
  const [selectedPlayer, setSelectedPlayer] = useState<AssignablePlayer | null>(null);
  const [showPlayerDropdown, setShowPlayerDropdown] = useState(false);

  // Directory Filter State
  const [directorySearch, setDirectorySearch] = useState('');
  const [directoryFilter, setDirectoryFilter] = useState<'ALL' | 'ASSIGNED' | 'UNASSIGNED'>('ALL');
  const [directoryTeamId, setDirectoryTeamId] = useState<string>('ALL');
  const [showDirectoryTeamDropdown, setShowDirectoryTeamDropdown] = useState<boolean>(false);

  // Edit Modal State
  const [editingPlayer, setEditingPlayer] = useState<AssignablePlayer | null>(null);
  const [editTeamSearch, setEditTeamSearch] = useState('');
  const [editSelectedTeam, setEditSelectedTeam] = useState<AssignableTeam | null>(null);
  const [editRemark, setEditRemark] = useState('');
  const [editAcknowledgeLetter, setEditAcknowledgeLetter] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [teamsRes, playersRes] = await Promise.all([
        adminApi.getAssignableTeams(),
        adminApi.getAssignablePlayers({ limit: 200 })
      ]);
      const loadedTeams: AssignableTeam[] = Array.isArray(teamsRes?.teams)
        ? teamsRes.teams
        : Array.isArray(teamsRes?.data)
        ? teamsRes.data
        : [];
      const loadedPlayers: AssignablePlayer[] = Array.isArray(playersRes?.players)
        ? playersRes.players
        : Array.isArray(playersRes?.data)
        ? playersRes.data
        : [];
      setTeams(loadedTeams);
      setPlayers(loadedPlayers);
    } catch (err: any) {
      showError('Load Failed', err?.message || 'Unable to load teams and players.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    if (!q) return teams.slice(0, 20);
    return teams
      .filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          (t.shortName && t.shortName.toLowerCase().includes(q)) ||
          (t.teamId && String(t.teamId).toLowerCase().includes(q)) ||
          (t.taluk && t.taluk.toLowerCase().includes(q))
      )
      .slice(0, 25);
  }, [teams, teamSearch]);

  const filteredPlayersForSelect = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    if (!q) return players.slice(0, 20);
    return players
      .filter((p) => {
        const name = String(p.name || '').toLowerCase();
        const phone = String(p.phone || p.mobile || '').toLowerCase();
        const assoc = String(p.associationPlayerId || '').toLowerCase();
        const jersey = p.jerseyNumber !== null && p.jerseyNumber !== undefined ? String(p.jerseyNumber).toLowerCase() : '';
        const pid = String(p.id || '').toLowerCase();
        return (
          name.includes(q) ||
          phone.includes(q) ||
          assoc.includes(q) ||
          jersey.includes(q) ||
          pid.includes(q)
        );
      })
      .slice(0, 25);
  }, [players, playerSearch]);

  const filteredDirectory = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    return players.filter((p) => {
      if (directoryFilter === 'ASSIGNED' && !p.teamId) return false;
      if (directoryFilter === 'UNASSIGNED' && p.teamId) return false;
      if (directoryTeamId !== 'ALL') {
        const selectedTeamObj = teams.find((t) => t.id === directoryTeamId || t.teamId === directoryTeamId);
        const matchesId = p.teamId === directoryTeamId || (selectedTeamObj && p.teamId === selectedTeamObj.teamId);
        const matchesName = selectedTeamObj && String(p.teamName || '').toLowerCase().trim() === selectedTeamObj.name.toLowerCase().trim();
        if (!matchesId && !matchesName) return false;
      }
      if (!q) return true;
      const name = String(p.name || '').toLowerCase();
      const phone = String(p.phone || p.mobile || '').toLowerCase();
      const assoc = String(p.associationPlayerId || '').toLowerCase();
      const jersey = p.jerseyNumber !== null && p.jerseyNumber !== undefined ? String(p.jerseyNumber).toLowerCase() : '';
      const teamName = String(p.teamName || '').toLowerCase();
      return (
        name.includes(q) ||
        phone.includes(q) ||
        assoc.includes(q) ||
        jersey.includes(q) ||
        teamName.includes(q)
      );
    });
  }, [players, teams, directorySearch, directoryFilter, directoryTeamId]);

  const editFilteredTeams = useMemo(() => {
    const q = editTeamSearch.trim().toLowerCase();
    if (!q) return teams.slice(0, 25);
    return teams
      .filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          (t.shortName && t.shortName.toLowerCase().includes(q)) ||
          (t.teamId && String(t.teamId).toLowerCase().includes(q))
      )
      .slice(0, 25);
  }, [teams, editTeamSearch]);

  const handleAssignSubmit = async () => {
    if (!selectedTeam) {
      showWarning('Select Team', 'Please search and select a target team.');
      return;
    }
    if (!selectedPlayer) {
      showWarning('Select Player', 'Please search and select a player.');
      return;
    }
    if (selectedPlayer.teamId && String(selectedPlayer.teamId) === String(selectedTeam.id)) {
      showWarning('Same Team', `${selectedPlayer.name} is already assigned to ${selectedTeam.name}.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminApi.assignPlayerToTeam({
        playerId: selectedPlayer.id,
        teamId: selectedTeam.id
      });
      if (res?.success) {
        showSuccess('Player Assigned', res.message || `${selectedPlayer.name} assigned to ${selectedTeam.name}.`);
        setSelectedPlayer(null);
        setPlayerSearch('');
        setShowPlayerDropdown(false);
        setShowTeamDropdown(false);
        await loadData();
      } else {
        showError('Assignment Failed', res?.message || 'Unable to assign player.');
      }
    } catch (err: any) {
      showError('Assignment Failed', err?.message || 'Unable to assign player.');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (player: AssignablePlayer) => {
    setEditingPlayer(player);
    const currentTeam = teams.find((t) => String(t.id) === String(player.teamId) || String(t.teamId) === String(player.teamId)) || null;
    setEditSelectedTeam(currentTeam);
    setEditTeamSearch(currentTeam ? currentTeam.name : '');
    setEditRemark(player.transferRemark || '');
    setEditAcknowledgeLetter(player.acknowledgeLetter || null);
  };

  const handlePickAcknowledgeLetter = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.8,
        base64: true
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        if (asset.base64) {
          const mime = asset.mimeType || 'image/jpeg';
          setEditAcknowledgeLetter(`data:${mime};base64,${asset.base64}`);
        } else if (asset.uri) {
          setEditAcknowledgeLetter(asset.uri);
        }
      }
    } catch (err: any) {
      showError('Upload Failed', err?.message || 'Unable to select acknowledge letter.');
    }
  };

  const handleSaveEdit = async () => {
    if (!editingPlayer || !editSelectedTeam) {
      showWarning('Select Team', 'Please search and select a team to assign this player to.');
      return;
    }
    setEditSaving(true);
    try {
      const res = await adminApi.assignPlayerToTeam({
        playerId: editingPlayer.id,
        teamId: editSelectedTeam.id,
        remark: editRemark.trim(),
        acknowledgeLetter: editAcknowledgeLetter
      });
      if (res?.success) {
        showSuccess('Updated', res.message || `${editingPlayer.name} updated to ${editSelectedTeam.name}.`);
        setEditingPlayer(null);
        await loadData();
      } else {
        showError('Update Failed', res?.message || 'Unable to update player assignment.');
      }
    } catch (err: any) {
      showError('Update Failed', err?.message || 'Unable to update player assignment.');
    } finally {
      setEditSaving(false);
    }
  };

  const assignedCount = useMemo(() => players.filter((p) => Boolean(p.teamId)).length, [players]);
  const unassignedCount = players.length - assignedCount;

  return (
    <View style={styles.container}>
      {/* Summary Strip */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{players.length}</Text>
          <Text style={styles.statLabel}>Total Players</Text>
        </View>
        <View style={[styles.statCard, { borderLeftColor: '#10b981' }]}>
          <Text style={[styles.statValue, { color: '#047857' }]}>{assignedCount}</Text>
          <Text style={styles.statLabel}>Assigned to Teams</Text>
        </View>
        <View style={[styles.statCard, { borderLeftColor: '#f59e0b' }]}>
          <Text style={[styles.statValue, { color: '#b45309' }]}>{unassignedCount}</Text>
          <Text style={styles.statLabel}>Unassigned</Text>
        </View>
        <View style={[styles.statCard, { borderLeftColor: '#1e3a8a' }]}>
          <Text style={[styles.statValue, { color: '#1e3a8a' }]}>{teams.length}</Text>
          <Text style={styles.statLabel}>Active Teams</Text>
        </View>
      </View>

      {/* Transfer Form Card */}
      <View style={styles.assignCard}>
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderLeft}>
            <MaterialCommunityIcons name="account-switch" size={22} color="#1e3a8a" />
            <View>
              <Text style={styles.cardTitle}>Transfer Player to Team</Text>
              <Text style={styles.cardSubtitle}>
                Search target team by name and player by name or number. Existing team members are transferred to the selected team.
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.pickersGrid, !isDesktop && { flexDirection: 'column' }]}>
          {/* 1. Team Search & Select */}
          <View style={styles.pickerCol}>
            <Text style={styles.fieldLabel}>1. Select Target Team (Search by Team Name)</Text>
            <View style={styles.searchInputWrap}>
              <Ionicons name="shield-outline" size={18} color="#64748b" />
              <TextInput
                style={styles.searchInput}
                placeholder="Type team name to search..."
                placeholderTextColor="#94a3b8"
                value={teamSearch}
                onFocus={() => setShowTeamDropdown(true)}
                onChangeText={(txt) => {
                  setTeamSearch(txt);
                  setShowTeamDropdown(true);
                  if (selectedTeam && txt !== selectedTeam.name) {
                    setSelectedTeam(null);
                  }
                }}
              />
              {teamSearch.length > 0 && (
                <TouchableOpacity
                  onPress={() => {
                    setTeamSearch('');
                    setSelectedTeam(null);
                    setShowTeamDropdown(true);
                  }}
                >
                  <Ionicons name="close-circle" size={18} color="#94a3b8" />
                </TouchableOpacity>
              )}
            </View>

            {selectedTeam && (
              <View style={styles.selectedPill}>
                <Ionicons name="checkmark-circle" size={16} color="#047857" />
                <Text style={styles.selectedPillText}>
                  Team: {selectedTeam.name} ({selectedTeam.teamId})
                </Text>
              </View>
            )}

            {showTeamDropdown && (
              <View style={styles.dropdownBox}>
                <ScrollView style={styles.dropdownScroll} nestedScrollEnabled>
                  {filteredTeams.length === 0 ? (
                    <Text style={styles.emptyDropdownText}>No matching teams found.</Text>
                  ) : (
                    filteredTeams.map((t) => {
                      const isSel = selectedTeam?.id === t.id;
                      return (
                        <TouchableOpacity
                          key={t.id}
                          style={[styles.dropdownItem, isSel && styles.dropdownItemSelected]}
                          onPress={() => {
                            setSelectedTeam(t);
                            setTeamSearch(t.name);
                            setShowTeamDropdown(false);
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.dropdownItemTitle}>{t.name}</Text>
                            <Text style={styles.dropdownItemMeta}>
                              {t.teamId} • {t.taluk || t.city || 'Virudhunagar'}
                            </Text>
                          </View>
                          <View style={styles.statusMiniBadge}>
                            <Text style={styles.statusMiniText}>{t.status || 'ACTIVE'}</Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            )}
          </View>

          {/* 2. Player Search & Select */}
          <View style={styles.pickerCol}>
            <Text style={styles.fieldLabel}>2. Select Player (Search by Name or Number)</Text>
            <View style={styles.searchInputWrap}>
              <Ionicons name="person-outline" size={18} color="#64748b" />
              <TextInput
                style={styles.searchInput}
                placeholder="Type player name, phone, or ID/jersey number..."
                placeholderTextColor="#94a3b8"
                value={playerSearch}
                onFocus={() => setShowPlayerDropdown(true)}
                onChangeText={(txt) => {
                  setPlayerSearch(txt);
                  setShowPlayerDropdown(true);
                  if (selectedPlayer && txt !== selectedPlayer.name) {
                    setSelectedPlayer(null);
                  }
                }}
              />
              {playerSearch.length > 0 && (
                <TouchableOpacity
                  onPress={() => {
                    setPlayerSearch('');
                    setSelectedPlayer(null);
                    setShowPlayerDropdown(true);
                  }}
                >
                  <Ionicons name="close-circle" size={18} color="#94a3b8" />
                </TouchableOpacity>
              )}
            </View>

            {selectedPlayer && (
              <View style={[styles.selectedPill, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}>
                <Ionicons name="person-circle" size={16} color="#1e3a8a" />
                <Text style={[styles.selectedPillText, { color: '#1e3a8a' }]}>
                  {selectedPlayer.name} • Current: {selectedPlayer.teamName}
                </Text>
              </View>
            )}

            {showPlayerDropdown && (
              <View style={styles.dropdownBox}>
                <ScrollView style={styles.dropdownScroll} nestedScrollEnabled>
                  {filteredPlayersForSelect.length === 0 ? (
                    <Text style={styles.emptyDropdownText}>No matching players found.</Text>
                  ) : (
                    filteredPlayersForSelect.map((p) => {
                      const isSel = selectedPlayer?.id === p.id;
                      const phoneDisplay = p.phone || p.mobile || 'No phone';
                      return (
                        <TouchableOpacity
                          key={p.id}
                          style={[styles.dropdownItem, isSel && styles.dropdownItemSelected]}
                          onPress={() => {
                            setSelectedPlayer(p);
                            setPlayerSearch(p.name);
                            setShowPlayerDropdown(false);
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.dropdownItemTitle}>{p.name}</Text>
                            <Text style={styles.dropdownItemMeta}>
                              {phoneDisplay}
                              {p.associationPlayerId ? ` • ${p.associationPlayerId}` : ''}
                              {p.jerseyNumber ? ` • #${p.jerseyNumber}` : ''}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.teamTag,
                              !p.teamId && { backgroundColor: '#fef3c7', borderColor: '#fde68a' }
                            ]}
                          >
                            <Text
                              style={[
                                styles.teamTagText,
                                !p.teamId && { color: '#92400e' }
                              ]}
                              numberOfLines={1}
                            >
                              {p.teamName}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            )}
          </View>
        </View>

        {/* Transfer Preview & Action */}
        <View style={styles.actionFooter}>
          <View style={{ flex: 1 }}>
            {selectedPlayer && selectedTeam ? (
              <Text style={styles.shiftPreviewText}>
                {selectedPlayer.teamId
                  ? `Transfer "${selectedPlayer.name}" from "${selectedPlayer.teamName}" → "${selectedTeam.name}"`
                  : `Transfer "${selectedPlayer.name}" → "${selectedTeam.name}"`}
              </Text>
            ) : (
              <Text style={styles.shiftHintText}>
                Select both a target team and a player above, then click Transfer.
              </Text>
            )}
          </View>
          <TouchableOpacity
            style={[
              styles.assignBtn,
              (!selectedTeam || !selectedPlayer || submitting) && styles.assignBtnDisabled
            ]}
            disabled={!selectedTeam || !selectedPlayer || submitting}
            onPress={handleAssignSubmit}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <>
                <MaterialCommunityIcons name="check-decagram" size={18} color="#ffffff" />
                <Text style={styles.assignBtnText}>
                  {selectedPlayer?.teamId ? 'Transfer Player' : 'Transfer to Team'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Existing Players & Current Teams Directory */}
      <View style={styles.directoryCard}>
        <View style={styles.directoryHeader}>
          <View>
            <Text style={styles.cardTitle}>Players & Current Team Directory</Text>
            <Text style={styles.cardSubtitle}>
              Shows every player and which team they currently belong to. Use Edit to reassign or shift teams.
            </Text>
          </View>
          <TouchableOpacity style={styles.refreshBtn} onPress={loadData}>
            <Ionicons name="refresh" size={16} color="#1e3a8a" />
            <Text style={styles.refreshBtnText}>Refresh</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.directoryToolbar, { zIndex: 40 }]}>
          <View style={[styles.searchInputWrap, { flex: 1, minWidth: 200 }]}>
            <Ionicons name="search-outline" size={18} color="#64748b" />
            <TextInput
              style={styles.searchInput}
              placeholder="Filter by player name, number, or current team..."
              placeholderTextColor="#94a3b8"
              value={directorySearch}
              onChangeText={setDirectorySearch}
            />
            {directorySearch.length > 0 && (
              <TouchableOpacity onPress={() => setDirectorySearch('')}>
                <Ionicons name="close-circle" size={18} color="#94a3b8" />
              </TouchableOpacity>
            )}
          </View>

          {/* Team Filter Dropdown */}
          <View style={{ position: 'relative', minWidth: 190, zIndex: 50 }}>
            <TouchableOpacity
              style={[
                styles.searchInputWrap,
                { justifyContent: 'space-between', paddingVertical: 8, backgroundColor: '#f8fafc' }
              ]}
              onPress={() => setShowDirectoryTeamDropdown((prev) => !prev)}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Ionicons name="shield-outline" size={15} color="#1e3a8a" />
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }} numberOfLines={1}>
                  {directoryTeamId === 'ALL'
                    ? 'All Teams'
                    : (teams.find((t) => t.id === directoryTeamId || t.teamId === directoryTeamId)?.name || 'Selected Team')}
                </Text>
              </View>
              <Ionicons name={showDirectoryTeamDropdown ? 'chevron-up' : 'chevron-down'} size={15} color="#64748b" />
            </TouchableOpacity>

            {showDirectoryTeamDropdown && (
              <View style={[styles.dropdownBox, { position: 'absolute', top: 44, left: 0, right: 0, zIndex: 100 }]}>
                <ScrollView style={{ maxHeight: 220 }} nestedScrollEnabled>
                  <TouchableOpacity
                    style={[styles.dropdownItem, directoryTeamId === 'ALL' && { backgroundColor: '#eff6ff' }]}
                    onPress={() => {
                      setDirectoryTeamId('ALL');
                      setShowDirectoryTeamDropdown(false);
                    }}
                  >
                    <Text style={styles.dropdownItemTitle}>All Teams</Text>
                  </TouchableOpacity>
                  {teams.map((t) => {
                    const isSelected = directoryTeamId === t.id || directoryTeamId === t.teamId;
                    return (
                      <TouchableOpacity
                        key={t.id}
                        style={[styles.dropdownItem, isSelected && { backgroundColor: '#eff6ff' }]}
                        onPress={() => {
                          setDirectoryTeamId(t.id);
                          setShowDirectoryTeamDropdown(false);
                        }}
                      >
                        <Text style={styles.dropdownItemTitle} numberOfLines={1}>{t.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}
          </View>

          <View style={styles.filterPills}>
            {(['ALL', 'ASSIGNED', 'UNASSIGNED'] as const).map((f) => (
              <TouchableOpacity
                key={f}
                style={[styles.filterPill, directoryFilter === f && styles.filterPillActive]}
                onPress={() => setDirectoryFilter(f)}
              >
                <Text style={[styles.filterPillText, directoryFilter === f && styles.filterPillTextActive]}>
                  {f === 'ALL' ? 'All' : f === 'ASSIGNED' ? 'Transferred' : 'Unassigned'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#1e3a8a" />
            <Text style={styles.loadingText}>Loading players & teams...</Text>
          </View>
        ) : filteredDirectory.length === 0 ? (
          <View style={styles.loadingBox}>
            <Ionicons name="people-outline" size={32} color="#94a3b8" />
            <Text style={styles.loadingText}>No players match your filter.</Text>
          </View>
        ) : (
          <View style={styles.listContainer}>
            {filteredDirectory.map((p) => {
              const phoneDisplay = p.phone || p.mobile || '—';
              return (
                <View key={p.id} style={styles.playerRow}>
                  <View style={styles.playerInfoCol}>
                    <Text style={styles.playerName}>{p.name}</Text>
                    <Text style={styles.playerMeta}>
                      Phone: {phoneDisplay}
                      {p.associationPlayerId ? `  •  ID: ${p.associationPlayerId}` : ''}
                      {p.jerseyNumber ? `  •  #${p.jerseyNumber}` : ''}
                      {p.role ? `  •  ${p.role}` : ''}
                    </Text>
                  </View>

                  <View style={styles.playerTeamCol}>
                    <View
                      style={[
                        styles.currentTeamBadge,
                        !p.teamId && { backgroundColor: '#fef3c7', borderColor: '#fde68a' }
                      ]}
                    >
                      <Ionicons
                        name={p.teamId ? 'shield-checkmark' : 'alert-circle-outline'}
                        size={14}
                        color={p.teamId ? '#047857' : '#b45309'}
                      />
                      <Text
                        style={[
                          styles.currentTeamText,
                          !p.teamId && { color: '#b45309' }
                        ]}
                        numberOfLines={1}
                      >
                        {p.teamName || 'Unassigned'}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity style={styles.editBtn} onPress={() => openEditModal(p)}>
                    <Ionicons name="create-outline" size={16} color="#1e3a8a" />
                    <Text style={styles.editBtnText}>Edit</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Edit Team Assignment Modal */}
      <Modal
        visible={Boolean(editingPlayer)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingPlayer(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Player Team Assignment</Text>
              <TouchableOpacity onPress={() => setEditingPlayer(null)}>
                <Ionicons name="close" size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            {editingPlayer && (
              <View style={styles.modalBody}>
                <View style={styles.modalPlayerSummary}>
                  <Text style={styles.modalPlayerName}>{editingPlayer.name}</Text>
                  <Text style={styles.modalPlayerMeta}>
                    Player ID: {editingPlayer.associationPlayerId || editingPlayer.playerId || editingPlayer.id} • Current Team: {editingPlayer.teamName}
                  </Text>
                </View>

                <Text style={styles.fieldLabel}>Search & Select New Team</Text>
                <View style={styles.searchInputWrap}>
                  <Ionicons name="search-outline" size={18} color="#64748b" />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search team by name..."
                    placeholderTextColor="#94a3b8"
                    value={editTeamSearch}
                    onChangeText={(txt) => {
                      setEditTeamSearch(txt);
                      if (editSelectedTeam && txt !== editSelectedTeam.name) {
                        setEditSelectedTeam(null);
                      }
                    }}
                  />
                </View>

                <ScrollView style={styles.modalTeamList} nestedScrollEnabled>
                  {editFilteredTeams.map((t) => {
                    const isSel = editSelectedTeam?.id === t.id;
                    return (
                      <TouchableOpacity
                        key={t.id}
                        style={[styles.dropdownItem, isSel && styles.dropdownItemSelected]}
                        onPress={() => {
                          setEditSelectedTeam(t);
                          setEditTeamSearch(t.name);
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.dropdownItemTitle}>{t.name}</Text>
                          <Text style={styles.dropdownItemMeta}>
                            {t.teamId} • {t.taluk || t.city || 'Virudhunagar'}
                          </Text>
                        </View>
                        {isSel && <Ionicons name="checkmark-circle" size={18} color="#1e3a8a" />}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Remark</Text>
                <View style={[styles.searchInputWrap, { minHeight: 58, alignItems: 'flex-start', paddingVertical: 8 }]}>
                  <TextInput
                    style={[styles.searchInput, { textAlignVertical: 'top' }]}
                    placeholder="Enter transfer remark or notes..."
                    placeholderTextColor="#94a3b8"
                    multiline
                    value={editRemark}
                    onChangeText={setEditRemark}
                  />
                </View>

                <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Acknowledge Letter Upload</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <TouchableOpacity
                    style={{ backgroundColor: '#1e3a8a', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}
                    onPress={handlePickAcknowledgeLetter}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="cloud-upload-outline" size={15} color="#ffffff" />
                    <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '700' }}>
                      {editAcknowledgeLetter ? 'Change Letter' : 'Upload Acknowledge Letter'}
                    </Text>
                  </TouchableOpacity>
                  {editAcknowledgeLetter && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Image
                        source={{
                          uri: editAcknowledgeLetter.startsWith('data:')
                            ? editAcknowledgeLetter
                            : (resolveImageUrl(editAcknowledgeLetter) || editAcknowledgeLetter)
                        }}
                        style={{ width: 44, height: 44, borderRadius: 6, borderWidth: 1, borderColor: '#cbd5e1', backgroundColor: '#f8fafc' }}
                        resizeMode="cover"
                      />
                      <TouchableOpacity onPress={() => setEditAcknowledgeLetter(null)}>
                        <Text style={{ color: '#dc2626', fontSize: 11.5, fontWeight: '700' }}>Remove</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>

                <View style={styles.modalFooter}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditingPlayer(null)}>
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.assignBtn, (!editSelectedTeam || editSaving) && styles.assignBtnDisabled]}
                    disabled={!editSelectedTeam || editSaving}
                    onPress={handleSaveEdit}
                  >
                    {editSaving ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Text style={styles.assignBtnText}>Save Assignment</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: 16
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12
  },
  statCard: {
    flex: 1,
    minWidth: 140,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderLeftWidth: 4,
    borderLeftColor: '#0f172a'
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a'
  },
  statLabel: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
    fontWeight: '600'
  },
  assignCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 14
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start'
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a'
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2
  },
  pickersGrid: {
    flexDirection: 'row',
    gap: 16
  },
  pickerCol: {
    flex: 1,
    gap: 8
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155'
  },
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0f172a',
    outlineStyle: 'none' as any
  },
  selectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8
  },
  selectedPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#047857'
  },
  dropdownBox: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    maxHeight: 220,
    overflow: 'hidden'
  },
  dropdownScroll: {
    maxHeight: 220
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9'
  },
  dropdownItemSelected: {
    backgroundColor: '#eff6ff'
  },
  dropdownItemTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a'
  },
  dropdownItemMeta: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2
  },
  emptyDropdownText: {
    padding: 14,
    textAlign: 'center',
    fontSize: 13,
    color: '#64748b'
  },
  statusMiniBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6
  },
  statusMiniText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569'
  },
  teamTag: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    maxWidth: 140
  },
  teamTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#047857'
  },
  actionFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9'
  },
  shiftPreviewText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1e3a8a'
  },
  shiftHintText: {
    fontSize: 12,
    color: '#64748b'
  },
  assignBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#1e3a8a',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10
  },
  assignBtnDisabled: {
    backgroundColor: '#94a3b8'
  },
  assignBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700'
  },
  directoryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 14
  },
  directoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe'
  },
  refreshBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1e3a8a'
  },
  directoryToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'center'
  },
  filterPills: {
    flexDirection: 'row',
    gap: 6
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  filterPillActive: {
    backgroundColor: '#1e3a8a',
    borderColor: '#1e3a8a'
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569'
  },
  filterPillTextActive: {
    color: '#ffffff'
  },
  loadingBox: {
    padding: 30,
    alignItems: 'center',
    gap: 8
  },
  loadingText: {
    fontSize: 13,
    color: '#64748b'
  },
  listContainer: {
    gap: 8
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  playerInfoCol: {
    flex: 1,
    minWidth: 200
  },
  playerName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a'
  },
  playerMeta: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2
  },
  playerTeamCol: {
    minWidth: 140
  },
  currentTeamBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    alignSelf: 'flex-start'
  },
  currentTeamText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#047857'
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe'
  },
  editBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1e3a8a'
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  modalCard: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0'
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    backgroundColor: '#f8fafc'
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a'
  },
  modalBody: {
    padding: 16,
    gap: 10
  },
  modalPlayerSummary: {
    backgroundColor: '#eff6ff',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#bfdbfe'
  },
  modalPlayerName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1e3a8a'
  },
  modalPlayerMeta: {
    fontSize: 12,
    color: '#3b82f6',
    marginTop: 2
  },
  modalTeamList: {
    maxHeight: 200,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 12
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#f1f5f9'
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569'
  }
});

export default AssignPlayerTeamPanel;
