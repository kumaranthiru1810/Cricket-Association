import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  useWindowDimensions
} from 'react-native';

export interface BallDetailModalProps {
  visible: boolean;
  delivery: any | null;
  inningsNumber?: number;
  maxOvers?: number;
  battersList?: any[];
  bowlersList?: any[];
  onClose: () => void;
  onPrev?: (() => void) | null;
  onNext?: (() => void) | null;
}

const NON_BOWLER_DISMISSALS = new Set([
  'RUN_OUT',
  'RUN OUT',
  'RETIRED_HURT',
  'RETIRED HURT',
  'RETIRED_OUT',
  'RETIRED OUT',
  'OBSTRUCTING_THE_FIELD',
  'TIMED_OUT',
  'HANDLED_THE_BALL'
]);

const FIELDER_DISMISSALS = new Set([
  'CAUGHT',
  'CAUGHT_BEHIND',
  'RUN_OUT',
  'RUN OUT',
  'STUMPED'
]);

function formatExtraLabel(extraType: string): string {
  switch (extraType) {
    case 'WIDE':
      return 'Wide (Wd)';
    case 'NO_BALL':
      return 'No Ball (Nb)';
    case 'BYE':
      return 'Bye (B)';
    case 'LEG_BYE':
      return 'Leg Bye (Lb)';
    case 'PENALTY':
      return 'Penalty Runs';
    default:
      return extraType;
  }
}

function formatWicketLabel(wicketType: string | null): string {
  if (!wicketType) return 'Wicket';
  return String(wicketType)
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export const BallDetailModal: React.FC<BallDetailModalProps> = ({
  visible,
  delivery,
  inningsNumber = 1,
  maxOvers = 20,
  battersList = [],
  bowlersList = [],
  onClose,
  onPrev,
  onNext
}) => {
  const { width, height } = useWindowDimensions();
  const isDesktop = width >= 768;

  if (!visible || !delivery) return null;

  const lookupPlayerName = (id: string | null | undefined, directName?: string | null): string | null => {
    if (directName && String(directName).trim()) return String(directName).trim();
    if (!id) return null;
    const foundBatter = battersList.find((p: any) => p.playerId === id || p.id === id);
    if (foundBatter?.name) return foundBatter.name;
    const foundBowler = bowlersList.find((p: any) => p.playerId === id || p.id === id);
    if (foundBowler?.name) return foundBowler.name;
    return null;
  };

  const extraType = String(delivery.extraType || 'NONE').toUpperCase();
  const isExtra = extraType !== 'NONE' && extraType !== '';
  const isWide = extraType === 'WIDE';
  const isNoBall = extraType === 'NO_BALL';
  const isBye = extraType === 'BYE';
  const isLegBye = extraType === 'LEG_BYE';

  const runsBatter = Number(delivery.runsBatter ?? 0);
  const runsExtras = Number(delivery.runsExtras ?? 0);
  const totalRuns = Number(delivery.totalRuns ?? (runsBatter + runsExtras));
  const isWicket = Boolean(delivery.wicket);
  const wicketType = delivery.wicketType ? String(delivery.wicketType).toUpperCase() : null;
  const isFreeHit = Boolean(delivery.isFreeHit);
  const isLegal = delivery.isLegalDelivery !== undefined
    ? Boolean(delivery.isLegalDelivery)
    : (!isWide && !isNoBall);

  const rawOver = Number(delivery.overNumber ?? 1);
  const displayOver = Math.min(maxOvers, Math.max(1, rawOver));
  const ballNum = Number(delivery.ballNumber ?? 0);
  const overBallLabel = isLegal && ballNum > 0
    ? `Over ${displayOver}.${ballNum}`
    : `Over ${displayOver}${ballNum > 0 ? `.${ballNum}` : ''} (${isWide ? 'Wide' : isNoBall ? 'No Ball' : 'Extra'})`;

  const bowlerName = lookupPlayerName(delivery.bowlerId, delivery.bowlerName) || 'Bowler';
  const strikerName = lookupPlayerName(delivery.strikerId, delivery.strikerName) || 'Striker';
  const nonStrikerName = lookupPlayerName(delivery.nonStrikerId, delivery.nonStrikerName);
  const dismissedName = isWicket
    ? (lookupPlayerName(delivery.dismissedPlayerId, delivery.dismissedPlayerName) || strikerName)
    : null;
  const fielderName = delivery.fielderName ? String(delivery.fielderName).trim() : null;

  const isBowlerCredited = isWicket && (!wicketType || !NON_BOWLER_DISMISSALS.has(wicketType));
  const isRunOut = isWicket && (wicketType === 'RUN_OUT' || wicketType === 'RUN OUT');
  const showFielder = isWicket && (FIELDER_DISMISSALS.has(wicketType || '') || Boolean(fielderName));

  // Outcome badge styling
  const badgeLabel = isWicket
    ? 'W'
    : isExtra
      ? `${isWide ? 'Wd' : isNoBall ? 'Nb' : isLegBye ? 'Lb' : 'B'}${totalRuns > 1 ? totalRuns : ''}`
      : runsBatter === 0
        ? '•'
        : String(runsBatter);

  const badgeBg = isWicket
    ? '#dc2626'
    : runsBatter === 6
      ? '#1d4ed8'
      : runsBatter === 4
        ? '#059669'
        : isExtra
          ? '#d97706'
          : runsBatter > 0
            ? '#0284c7'
            : '#475569';

  const deliveryTypeLabel = isWicket
    ? `Wicket (${formatWicketLabel(wicketType)})`
    : isWide
      ? 'Wide Delivery (Illegal)'
      : isNoBall
        ? 'No Ball (Illegal)'
        : isBye
          ? 'Bye (Legal)'
          : isLegBye
            ? 'Leg Bye (Legal)'
            : runsBatter === 6
              ? 'Maximum (Six)'
              : runsBatter === 4
                ? 'Boundary (Four)'
                : runsBatter === 0
                  ? 'Dot Ball (Legal)'
                  : 'Normal Scoring Delivery';

  // Factual fallback commentary if older delivery had no saved commentary
  const commentaryText = (delivery.commentary && String(delivery.commentary).trim())
    ? String(delivery.commentary).trim()
    : isWicket
      ? `${bowlerName} to ${strikerName}: WICKET! ${dismissedName} dismissed (${formatWicketLabel(wicketType)})${fielderName ? ` — ${fielderName}` : ''}.`
      : isWide
        ? `${bowlerName} to ${strikerName}: Wide ball (${runsExtras} extra${runsExtras > 1 ? 's' : ''}).`
        : isNoBall
          ? `${bowlerName} to ${strikerName}: No ball (${runsExtras} extra${runsBatter > 0 ? ` + ${runsBatter} batter run${runsBatter > 1 ? 's' : ''}` : ''}).`
          : isBye || isLegBye
            ? `${bowlerName} to ${strikerName}: ${runsExtras} ${isBye ? 'bye' : 'leg bye'}${runsExtras > 1 ? 's' : ''}.`
            : runsBatter === 0
              ? `${bowlerName} to ${strikerName}: Dot ball, no run.`
              : `${bowlerName} to ${strikerName}: ${runsBatter} run${runsBatter > 1 ? 's' : ''}.`;

  // Multiple extras / penalty + additional runs breakdown
  const basePenalty = (isWide || isNoBall) ? 1 : 0;
  const additionalExtras = (isWide || isNoBall) ? Math.max(0, runsExtras - 1) : 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

        <View
          style={[
            styles.card,
            {
              width: isDesktop ? 560 : '95%',
              maxHeight: Math.min(height * 0.88, 720)
            }
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <View style={[styles.outcomeBadge, { backgroundColor: badgeBg }]}>
                <Text style={styles.outcomeBadgeText}>{badgeLabel}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  Innings {inningsNumber} • {overBallLabel}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
                  <Text style={styles.headerSub}>Ball-by-Ball Analytics</Text>
                  {isFreeHit && (
                    <View style={styles.freeHitPill}>
                      <Text style={styles.freeHitPillText}>⚡ FREE HIT</Text>
                    </View>
                  )}
                </View>
              </View>
            </View>

            <TouchableOpacity onPress={onClose} style={styles.closeIconBtn} accessibilityLabel="Close delivery details">
              <Text style={styles.closeIconText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={{ gap: 12, paddingBottom: 12 }}>
            {/* Commentary Banner */}
            <View style={styles.commentaryCard}>
              <Text style={styles.sectionKicker}>🎙️ BALL COMMENTARY</Text>
              <Text style={styles.commentaryText}>{commentaryText}</Text>
            </View>

            {/* Players Section */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>👥 Players Involved</Text>
              <View style={styles.grid}>
                <InfoItem icon="⚾" label="Bowler" value={bowlerName} />
                <InfoItem icon="🏏" label="Striker" value={strikerName} />
                <InfoItem
                  icon="🏃"
                  label="Non-Striker"
                  value={nonStrikerName || 'Not recorded'}
                  muted={!nonStrikerName}
                />
                {runsBatter > 0 && (
                  <InfoItem
                    icon="⭐"
                    label="Batter Scored"
                    value={`${strikerName} (${runsBatter} run${runsBatter > 1 ? 's' : ''})`}
                    highlight="#059669"
                  />
                )}
                {isWicket && dismissedName && (
                  <InfoItem
                    icon="❌"
                    label="Dismissed Batter"
                    value={dismissedName}
                    highlight="#dc2626"
                  />
                )}
              </View>
            </View>

            {/* Delivery Details Section */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>📊 Delivery Details</Text>
              <View style={styles.grid}>
                <InfoItem icon="🏷️" label="Delivery Type" value={deliveryTypeLabel} />
                {(!isWide && !isBye && !isLegBye) || runsBatter > 0 ? (
                  <InfoItem icon="🏏" label="Runs by Batter" value={`${runsBatter}`} />
                ) : null}
                {(isExtra || runsExtras > 0) && (
                  <InfoItem icon="➕" label="Total Extras" value={`${runsExtras}`} highlight="#d97706" />
                )}
                <InfoItem
                  icon="📈"
                  label="Total Runs Added"
                  value={`${totalRuns}`}
                  highlight="#0e184e"
                />
                {isFreeHit && (
                  <InfoItem icon="⚡" label="Free Hit" value="Yes (Free Hit Delivery)" highlight="#7c3aed" />
                )}
                {delivery.shotType ? (
                  <InfoItem icon="🎯" label="Shot Type" value={String(delivery.shotType)} />
                ) : null}
                {(delivery.shotZone || delivery.fieldingPosition) ? (
                  <InfoItem
                    icon="📍"
                    label="Shot / Field Zone"
                    value={String(delivery.shotZone || delivery.fieldingPosition)}
                  />
                ) : null}
              </View>
            </View>

            {/* Extras Section (only if extras occurred) */}
            {(isExtra || runsExtras > 0) && (
              <View style={[styles.sectionCard, { borderColor: '#fcd34d', backgroundColor: '#fffbeb' }]}>
                <Text style={[styles.sectionTitle, { color: '#92400e' }]}>🟨 Extras Breakdown</Text>
                <View style={styles.grid}>
                  <InfoItem
                    icon="📌"
                    label="Extra Type"
                    value={formatExtraLabel(extraType)}
                    highlight="#b45309"
                  />
                  {basePenalty > 0 && (
                    <InfoItem
                      icon="1️⃣"
                      label={isWide ? 'Wide Penalty' : 'No Ball Penalty'}
                      value={`${basePenalty} run`}
                    />
                  )}
                  {additionalExtras > 0 && (
                    <InfoItem
                      icon="➕"
                      label={isWide ? 'Additional Wide Runs' : 'Additional Extra Runs'}
                      value={`${additionalExtras} run${additionalExtras > 1 ? 's' : ''}`}
                    />
                  )}
                  {isNoBall && runsBatter > 0 && (
                    <InfoItem
                      icon="🏏"
                      label="Batter Runs off No Ball"
                      value={`${runsBatter} run${runsBatter > 1 ? 's' : ''}`}
                      highlight="#059669"
                    />
                  )}
                  {(isBye || isLegBye) && (
                    <InfoItem
                      icon="🏃"
                      label={isBye ? 'Bye Runs' : 'Leg Bye Runs'}
                      value={`${runsExtras} run${runsExtras > 1 ? 's' : ''}`}
                    />
                  )}
                  <InfoItem icon="∑" label="Total Extras" value={`${runsExtras}`} highlight="#b45309" />
                </View>
              </View>
            )}

            {/* Wicket Details Section (only if a wicket occurred) */}
            {isWicket && (
              <View style={[styles.sectionCard, { borderColor: '#fecaca', backgroundColor: '#fef2f2' }]}>
                <Text style={[styles.sectionTitle, { color: '#991b1b' }]}>🎯 Wicket Details</Text>
                <View style={styles.grid}>
                  <InfoItem
                    icon="🚨"
                    label="Dismissal Type"
                    value={formatWicketLabel(wicketType)}
                    highlight="#dc2626"
                  />
                  {dismissedName && (
                    <InfoItem icon="👤" label="Dismissed Player" value={dismissedName} highlight="#dc2626" />
                  )}
                  {showFielder && fielderName && (
                    <InfoItem
                      icon="🧤"
                      label={isRunOut ? 'Run Out By' : wicketType === 'STUMPED' ? 'Stumped By' : 'Caught By'}
                      value={fielderName}
                    />
                  )}
                  {isBowlerCredited && (
                    <InfoItem icon="⚾" label="Bowler Credited" value={bowlerName} />
                  )}
                  {isRunOut && totalRuns > 0 && (
                    <InfoItem
                      icon="🏃"
                      label="Runs Completed"
                      value={`${totalRuns} run${totalRuns > 1 ? 's' : ''}`}
                    />
                  )}
                  {delivery.dismissalText ? (
                    <InfoItem icon="📝" label="Scorecard Summary" value={String(delivery.dismissalText)} />
                  ) : null}
                </View>
              </View>
            )}
          </ScrollView>

          {/* Footer Navigation */}
          <View style={styles.footer}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                onPress={onPrev || undefined}
                disabled={!onPrev}
                style={[styles.navBtn, !onPrev && styles.navBtnDisabled]}
              >
                <Text style={[styles.navBtnText, !onPrev && styles.navBtnTextDisabled]}>‹ Prev Ball</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onNext || undefined}
                disabled={!onNext}
                style={[styles.navBtn, !onNext && styles.navBtnDisabled]}
              >
                <Text style={[styles.navBtnText, !onNext && styles.navBtnTextDisabled]}>Next Ball ›</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.doneBtn}>
              <Text style={styles.doneBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const InfoItem: React.FC<{ icon: string; label: string; value: string; highlight?: string; muted?: boolean }> = ({
  icon,
  label,
  value,
  highlight,
  muted
}) => (
  <View style={styles.infoItem}>
    <Text style={styles.infoLabel}>{icon} {label}</Text>
    <Text
      style={[
        styles.infoValue,
        highlight ? { color: highlight } : null,
        muted ? { color: '#94a3b8', fontStyle: 'italic', fontWeight: '600' } : null
      ]}
    >
      {value}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    padding: 12
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 16
  },
  header: {
    backgroundColor: '#0e184e',
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10
  },
  outcomeBadge: {
    minWidth: 42,
    height: 42,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)'
  },
  outcomeBadgeText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900'
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 15.5,
    fontWeight: '900'
  },
  headerSub: {
    color: '#cbd5e1',
    fontSize: 11.5,
    fontWeight: '600'
  },
  freeHitPill: {
    backgroundColor: '#7c3aed',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999
  },
  freeHitPillText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '900'
  },
  closeIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  closeIconText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900'
  },
  body: {
    padding: 14
  },
  commentaryCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderLeftWidth: 4,
    borderLeftColor: '#f59e0b'
  },
  sectionKicker: {
    fontSize: 10,
    fontWeight: '900',
    color: '#b45309',
    letterSpacing: 0.6,
    marginBottom: 4
  },
  commentaryText: {
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '700',
    color: '#0f172a'
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8
  },
  sectionTitle: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#0e184e',
    textTransform: 'uppercase',
    letterSpacing: 0.4
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  infoItem: {
    minWidth: '46%',
    flex: 1,
    backgroundColor: 'rgba(248, 250, 252, 0.85)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#f1f5f9'
  },
  infoLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748b',
    marginBottom: 2
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a'
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  navBtn: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  navBtnDisabled: {
    opacity: 0.4
  },
  navBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0f172a'
  },
  navBtnTextDisabled: {
    color: '#94a3b8'
  },
  doneBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#0e184e'
  },
  doneBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#ffffff'
  }
});

export default BallDetailModal;
