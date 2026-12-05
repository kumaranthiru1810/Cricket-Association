import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
  Alert,
} from 'react-native';
import { ScorerApi } from '../../services/api';

type InterruptionReason = 'Rain' | 'Bad Light' | 'Wet Ground' | 'Other Official Interruption';

const REASONS: InterruptionReason[] = [
  'Rain',
  'Bad Light',
  'Wet Ground',
  'Other Official Interruption',
];

export interface DynamicDlsWorkflowPanelProps {
  matchId: string;
  onDlsApprovedOrUpdated?: () => void;
}

export const DynamicDlsWorkflowPanel: React.FC<DynamicDlsWorkflowPanelProps> = ({
  matchId,
  onDlsApprovedOrUpdated,
}) => {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [dlsData, setDlsData] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [reason, setReason] = useState<InterruptionReason>('Rain');
  const [revisedOvers, setRevisedOvers] = useState<string>('20');
  const [interruptionTime, setInterruptionTime] = useState<string>('');
  const [expectedRestartTime, setExpectedRestartTime] = useState<string>('');
  const [approvalNotes, setApprovalNotes] = useState<string>('');

  const notify = (title: string, msg: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}: ${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  const fetchDls = useCallback(async () => {
    if (!matchId) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res: any = await ScorerApi.getDlsState(matchId);
      if (res?.success && res.data) {
        setDlsData(res.data);
        const curOvers = res.data?.dls?.pending_calculation?.revisedOvers
          || res.data?.dls?.approved_calculation?.revised_overs
          || res.data?.playingConditions?.original_overs
          || 25;
        setRevisedOvers(String(curOvers));
      } else {
        setErrorMsg(res?.error || 'Unable to load DLS state.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load DLS state.');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    fetchDls();
  }, [fetchDls]);

  const handleRecordAndCalculate = async () => {
    const revNum = Number(revisedOvers);
    if (!Number.isFinite(revNum) || revNum <= 0) {
      notify('Validation', 'Please enter valid revised overs.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res: any = await ScorerApi.recordDlsInterruption(matchId, {
        reason,
        revisedOvers: revNum,
        interruptionTime: interruptionTime.trim() || undefined,
        expectedRestartTime: expectedRestartTime.trim() || undefined,
        expectedVersion: dlsData?.dls?.version,
      });
      if (res?.success) {
        setDlsData(res.data);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to calculate DLS.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecalculate = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res: any = await ScorerApi.recalculateDls(matchId, {
        expectedVersion: dlsData?.dls?.version,
      });
      if (res?.success) setDlsData(res.data);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to recalculate DLS.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async () => {
    const pendingV = dlsData?.dls?.pending_calculation?.version;
    if (!pendingV) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res: any = await ScorerApi.approveDls(matchId, {
        version: pendingV,
        notes: approvalNotes.trim(),
      });
      if (res?.success) {
        setDlsData(res.data);
        setApprovalNotes('');
        if (onDlsApprovedOrUpdated) onDlsApprovedOrUpdated();
        notify('DLS Approved', res.message || 'Revised target applied to live match.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to approve DLS.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res: any = await ScorerApi.rejectDls(matchId, {
        notes: approvalNotes.trim() || 'Rejected by scorer',
      });
      if (res?.success) {
        setDlsData(res.data);
        notify('DLS Rejected', 'Pending calculation rejected; official target unchanged.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to reject DLS.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.card}>
        <ActivityIndicator size="small" color="#0e7490" />
        <Text style={styles.subText}>Loading live DLS match state...</Text>
      </View>
    );
  }

  const pending = dlsData?.dls?.pending_calculation;
  const approved = dlsData?.dls?.approved_calculation;
  const interruptions = dlsData?.dls?.interruptions || [];
  const telemetry = dlsData?.telemetry || {};
  const conditions = dlsData?.playingConditions || {};

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>CFVD Dynamic DLS Workflow</Text>
        <View style={styles.statusPill}>
          <Text style={styles.statusPillText}>{dlsData?.dls?.approval_status || 'NONE'}</Text>
        </View>
      </View>

      <Text style={styles.subText}>
        Original: {conditions.original_overs || 25} Ov • Proposed Min: {conditions.proposed_min_overs || 5} Ov •
        Checkpoint: {conditions.interruption_checkpoint_overs || 10} Ov • Rule 13: {conditions.official_fifty_pct_overs || 12.3} Ov
      </Text>

      {telemetry.checkpoint10Reached ? (
        <View style={styles.checkpointBanner}>
          <Text style={styles.checkpointText}>
            10-Over Checkpoint Reached: Interruption & DLS check active if overs are reduced.
          </Text>
        </View>
      ) : null}

      {errorMsg ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      ) : null}

      {/* Match Snapshot */}
      <View style={styles.snapshotGrid}>
        <View style={styles.snapBox}>
          <Text style={styles.snapLabel}>{dlsData?.teamA?.name || 'Team A'}</Text>
          <Text style={styles.snapValue}>
            {dlsData?.teamA?.score ?? 0}/{dlsData?.teamA?.wickets ?? 0} ({dlsData?.teamA?.overs || '0.0'})
          </Text>
        </View>
        <View style={styles.snapBox}>
          <Text style={styles.snapLabel}>{dlsData?.teamB?.name || 'Team B'}</Text>
          <Text style={styles.snapValue}>
            {dlsData?.teamB?.score ?? 0}/{dlsData?.teamB?.wickets ?? 0} ({dlsData?.teamB?.overs || '0.0'})
          </Text>
        </View>
        <View style={styles.snapBox}>
          <Text style={styles.snapLabel}>Active Target</Text>
          <Text style={styles.snapValue}>{telemetry.activeTarget || '—'}</Text>
        </View>
      </View>

      {/* Record Interruption Form */}
      <Text style={styles.sectionLabel}>Record Interruption & Calculate DLS</Text>
      <View style={styles.reasonRow}>
        {REASONS.map((r) => (
          <TouchableOpacity
            key={r}
            onPress={() => setReason(r)}
            style={[styles.reasonChip, reason === r && styles.reasonChipActive]}
          >
            <Text style={[styles.reasonText, reason === r && styles.reasonTextActive]}>{r}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.inputRow}>
        <View style={{ flex: 1, minWidth: 100 }}>
          <Text style={styles.inputLabel}>Revised Overs</Text>
          <TextInput
            style={styles.input}
            value={revisedOvers}
            onChangeText={setRevisedOvers}
            keyboardType="numeric"
            placeholder="e.g. 20"
          />
        </View>
        <View style={{ flex: 1, minWidth: 100 }}>
          <Text style={styles.inputLabel}>Interruption Time</Text>
          <TextInput
            style={styles.input}
            value={interruptionTime}
            onChangeText={setInterruptionTime}
            placeholder="14:30"
          />
        </View>
        <View style={{ flex: 1, minWidth: 100 }}>
          <Text style={styles.inputLabel}>Expected Restart</Text>
          <TextInput
            style={styles.input}
            value={expectedRestartTime}
            onChangeText={setExpectedRestartTime}
            placeholder="15:00"
          />
        </View>
      </View>

      <View style={styles.actionRow}>
        <TouchableOpacity
          onPress={handleRecordAndCalculate}
          disabled={submitting}
          style={styles.primaryBtn}
        >
          <Text style={styles.primaryBtnText}>
            {submitting ? 'Calculating...' : 'Calculate DLS'}
          </Text>
        </TouchableOpacity>
        {interruptions.length > 0 ? (
          <TouchableOpacity onPress={handleRecalculate} disabled={submitting} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Recalculate DLS</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Pending Calculation Preview + Scorer Approval */}
      {pending ? (
        <View style={styles.previewBox}>
          <Text style={styles.previewTitle}>
            Pending Preview (v{pending.version}) — Awaiting Scorer Approval
          </Text>
          <Text style={styles.previewLine}>
            Original Target: {pending.originalTarget} | Revised Target: {pending.revisedTarget} | Par Score: {pending.parScore}
          </Text>
          <Text style={styles.previewLine}>
            Runs Required: {pending.runsRequired} | Overs Remaining: {pending.oversRemaining} | RRR: {pending.requiredRunRate}
          </Text>
          <Text style={styles.previewLine}>
            Resources — T1: {pending.team1Resources}% | T2 Available: {pending.team2ResourcesAvailable}% | Lost: {pending.totalResourcesLost}%
          </Text>
          {!pending.minimumOversCheck?.min_overs_satisfied ? (
            <Text style={styles.warnText}>{pending.minimumOversCheck?.message}</Text>
          ) : null}

          <TextInput
            style={[styles.input, { marginTop: 8 }]}
            value={approvalNotes}
            onChangeText={setApprovalNotes}
            placeholder="Approval / rejection notes (optional)"
          />
          <View style={[styles.actionRow, { marginTop: 8 }]}>
            <TouchableOpacity onPress={handleApprove} disabled={submitting} style={styles.approveBtn}>
              <Text style={styles.approveBtnText}>Approve DLS</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleReject} disabled={submitting} style={styles.rejectBtn}>
              <Text style={styles.rejectBtnText}>Reject DLS</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {/* Approved Summary */}
      {approved ? (
        <View style={styles.approvedBox}>
          <Text style={styles.approvedTitle}>
            Approved DLS v{approved.version}: Target {approved.revised_target} in {approved.revised_overs} Overs
          </Text>
          <Text style={styles.approvedSub}>
            Approved by {approved.approved_by_name} ({approved.approved_by})
          </Text>
        </View>
      ) : null}

      {/* Interruption History */}
      {interruptions.length > 0 ? (
        <View style={{ marginTop: 10 }}>
          <Text style={styles.sectionLabel}>Interruption History ({interruptions.length})</Text>
          {interruptions.map((it: any) => (
            <Text key={it.id || it.seq} style={styles.historyItem}>
              #{it.seq} {it.reason} at {it.overs_played_at_interruption} Ov ({it.score_at_interruption}/{it.wickets_at_interruption}) → {it.revised_overs} Ov (-{it.resources_lost ?? 0}% res)
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    padding: 14,
    marginBottom: 14,
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  statusPill: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  statusPillText: { fontSize: 10.5, fontWeight: '800', color: '#92400e' },
  subText: { fontSize: 11.5, color: '#475569' },
  checkpointBanner: {
    backgroundColor: '#fef9c3',
    borderWidth: 1,
    borderColor: '#eab308',
    borderRadius: 8,
    padding: 8,
  },
  checkpointText: { fontSize: 11.5, fontWeight: '700', color: '#854d0e' },
  errorBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    borderRadius: 8,
    padding: 8,
  },
  errorText: { fontSize: 12, color: '#b91c1c', fontWeight: '700' },
  snapshotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  snapBox: {
    flex: 1,
    minWidth: 120,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 8,
  },
  snapLabel: { fontSize: 10.5, color: '#64748b', fontWeight: '700' },
  snapValue: { fontSize: 13.5, color: '#0f172a', fontWeight: '800', marginTop: 2 },
  sectionLabel: { fontSize: 12, fontWeight: '800', color: '#0f172a', marginTop: 4 },
  reasonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reasonChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  reasonChipActive: { backgroundColor: '#0e7490', borderColor: '#0e7490' },
  reasonText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  reasonTextActive: { color: '#ffffff' },
  inputRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  inputLabel: { fontSize: 10.5, fontWeight: '700', color: '#475569', marginBottom: 3 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12.5,
    backgroundColor: '#ffffff',
    color: '#0f172a',
  },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryBtn: {
    backgroundColor: '#0e7490',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
  },
  primaryBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 12.5 },
  secondaryBtn: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
  },
  secondaryBtnText: { color: '#0f172a', fontWeight: '700', fontSize: 12.5 },
  previewBox: {
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#f59e0b',
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  previewTitle: { fontSize: 13, fontWeight: '800', color: '#92400e' },
  previewLine: { fontSize: 12, color: '#1e293b', fontWeight: '600' },
  warnText: { fontSize: 11.5, color: '#b91c1c', fontWeight: '800', marginTop: 4 },
  approveBtn: {
    backgroundColor: '#15803d',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  approveBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 12.5 },
  rejectBtn: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  rejectBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 12.5 },
  approvedBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: 8,
    padding: 10,
  },
  approvedTitle: { fontSize: 12.5, fontWeight: '800', color: '#166534' },
  approvedSub: { fontSize: 11, color: '#15803d', marginTop: 2 },
  historyItem: { fontSize: 11.5, color: '#334155', paddingVertical: 2 },
});

export default DynamicDlsWorkflowPanel;
