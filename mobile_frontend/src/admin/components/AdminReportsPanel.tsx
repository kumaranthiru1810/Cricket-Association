import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Platform,
  Modal,
  Share,
  useWindowDimensions
} from 'react-native';
import { ScorerApi } from '../../services/api';

type PeriodType = 'day' | 'month' | 'year';

function getDefaultDateForPeriod(p: PeriodType): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  if (p === 'day') return `${y}-${m}-${d}`;
  if (p === 'month') return `${y}-${m}`;
  return `${y}`;
}

function escapeHtml(str: any): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function AdminReportsPanel() {
  const [period, setPeriod] = useState<PeriodType>('month');
  const [dateValue, setDateValue] = useState<string>(() => getDefaultDateForPeriod('month'));
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<any>(null);
  const [printModalVisible, setPrintModalVisible] = useState<boolean>(false);
  const [selectedTeamName, setSelectedTeamName] = useState<string>('ALL');
  const [teamDropdownOpen, setTeamDropdownOpen] = useState<boolean>(false);
  const [teamPrintModalVisible, setTeamPrintModalVisible] = useState<boolean>(false);
  const [scorecardModalVisible, setScorecardModalVisible] = useState<boolean>(false);
  const [scorecardMatchRow, setScorecardMatchRow] = useState<any>(null);
  const [scorecardLoading, setScorecardLoading] = useState<boolean>(false);
  const [scorecardError, setScorecardError] = useState<string | null>(null);
  const [scorecardData, setScorecardData] = useState<any>(null);

  const loadReport = useCallback(async (p: PeriodType, d: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await ScorerApi.getReports(p, d);
      setReport(res);
    } catch (_err: any) {
      setReport({
        period: p,
        date: d,
        summary: {
          totalTournaments: 0,
          totalMatches: 0,
          completedMatches: 0,
          liveMatches: 0,
          scheduledMatches: 0,
          postponedMatches: 0
        },
        tournaments: [],
        matches: []
      });
      setError('Data not found.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport(period, dateValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePeriodChange = (nextPeriod: PeriodType) => {
    const nextDate = getDefaultDateForPeriod(nextPeriod);
    setPeriod(nextPeriod);
    setDateValue(nextDate);
    loadReport(nextPeriod, nextDate);
  };

  const handleOpenPrintPreview = () => {
    if (!report) return;
    setPrintModalVisible(true);
  };

  const handleExecutePrint = async () => {
    if (!report) return;
    if (Platform.OS !== 'web') {
      const summaryText = `CFVD Official Report (${period.toUpperCase()} - ${dateValue})\n` +
        `Tournaments: ${summary.totalTournaments}\n` +
        `Total Matches: ${summary.totalMatches}\n` +
        `Completed: ${summary.completedMatches}\n` +
        `Postponed: ${postponedMatchesCount}\n` +
        `Live/Scheduled: ${(summary.liveMatches || 0) + (summary.scheduledMatches || 0)}`;
      await Share.share({ message: summaryText, title: `CFVD Report ${dateValue}` }).catch(() => {});
      return;
    }

    const getStatusBadgeHtml = (status: any) => {
      const sVal = String(status || '—').toUpperCase();
      let bg = '#f1f5f9';
      let color = '#475569';
      let border = '#cbd5e1';
      if (sVal === 'COMPLETED' || sVal === 'FINISHED') {
        bg = '#dcfce7'; color = '#166534'; border = '#86efac';
      } else if (sVal === 'LIVE' || sVal === 'ACTIVE' || sVal === 'ONGOING') {
        bg = '#fee2e2'; color = '#b91c1c'; border = '#fca5a5';
      } else if (sVal === 'POSTPONED') {
        bg = '#fef3c7'; color = '#b45309'; border = '#fcd34d';
      } else if (sVal === 'SCHEDULED' || sVal === 'UPCOMING') {
        bg = '#dbeafe'; color = '#1d4ed8'; border = '#93c5fd';
      }
      return `<span class="status-pill" style="background:${bg};color:${color};border:1px solid ${border};">${escapeHtml(status || '—')}</span>`;
    };

    const toursHtml = (report.tournaments || []).length > 0
      ? (report.tournaments || []).map((t: any, i: number) => `
          <tr>
            <td style="text-align:center;font-weight:700;color:#64748b">${i + 1}</td>
            <td><strong>${escapeHtml(t.name)}</strong></td>
            <td>${escapeHtml(t.format)}</td>
            <td style="white-space:nowrap">${escapeHtml(t.start_date)} &rarr; ${escapeHtml(t.end_date)}</td>
            <td style="text-align:center;font-weight:700">${t.teams_count}</td>
            <td style="text-align:center;font-weight:700;white-space:nowrap">${t.matches_in_period ?? 0} <small style="color:#64748b;font-weight:600">(${t.total_matches ?? t.matches_in_period ?? 0} Total)</small></td>
            <td>${getStatusBadgeHtml(t.status)}</td>
            <td><strong style="color:#b45309">${escapeHtml(t.champion || '—')}</strong></td>
          </tr>
        `).join('')
      : `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:16px;">No tournaments recorded in this period.</td></tr>`;

    const matchesHtml = (report.matches || []).length > 0
      ? (report.matches || []).map((m: any, i: number) => `
          <tr>
            <td style="text-align:center;font-weight:700;color:#64748b">${i + 1}</td>
            <td><strong>${escapeHtml(m.match_date)}</strong><br/><small style="color:#64748b">${escapeHtml(m.match_time)}</small></td>
            <td>${escapeHtml(m.tournament_name)}</td>
            <td><strong>${escapeHtml(m.team_a_name)}</strong> vs <strong>${escapeHtml(m.team_b_name)}</strong><br/><small style="color:#475569">${escapeHtml(m.score_a)} | ${escapeHtml(m.score_b)}</small></td>
            <td>${escapeHtml(m.result_summary)}</td>
            <td><strong style="color:#b45309">${escapeHtml(m.potm_player_name || m.player_of_match || m.playerOfTheMatch || '—')}</strong></td>
            <td><strong style="color:#0369a1">${escapeHtml(m.points_summary || '—')}</strong></td>
            <td>${getStatusBadgeHtml(m.status)}</td>
          </tr>
        `).join('')
      : `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:14px;">No matches recorded in this period.</td></tr>`;

    const postponedHtml = postponedList.length > 0
      ? `
    <h2>Postponed Matches (${postponedList.length})</h2>
    <table>
      <thead>
        <tr><th style="width:36px;text-align:center">S.No</th><th>Date &amp; Time</th><th>Tournament</th><th>Match</th><th>Postponement Reason</th><th>Rescheduled To</th></tr>
      </thead>
      <tbody>
        ${postponedList.map((m: any, i: number) => `
          <tr>
            <td style="text-align:center;font-weight:700;color:#64748b">${i + 1}</td>
            <td><strong>${escapeHtml(m.original_date || m.match_date)}</strong><br/><small style="color:#64748b">${escapeHtml(m.match_time)}</small></td>
            <td>${escapeHtml(m.tournament_name)}</td>
            <td><strong>${escapeHtml(m.team_a_name)}</strong> vs <strong>${escapeHtml(m.team_b_name)}</strong></td>
            <td style="color:#b45309">${escapeHtml(m.postponed_reason || 'Weather / Administrative')}${m.postponed_score_display ? `<br/><small style="color:#475569">${escapeHtml(m.postponed_score_display)}</small>` : ''}</td>
            <td><strong style="color:${m.rescheduled_date ? '#15803d' : '#64748b'}">${escapeHtml(m.rescheduled_date || 'Pending')}</strong></td>
          </tr>
        `).join('')}
      </tbody>
    </table>`
      : '';

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>CFVD Official Activity Report - ${escapeHtml(period.toUpperCase())} (${escapeHtml(dateValue)})</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 0; padding: 20px; background: #f8fafc; }
    .sheet { max-width: 1120px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 22px 24px; box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06); }
    .toolbar { max-width: 1120px; margin: 0 auto 12px; display: flex; justify-content: flex-end; gap: 8px; }
    .toolbar-btn { background: #0e184e; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .toolbar-btn.secondary { background: #e2e8f0; color: #1e293b; }
    .header { border-bottom: 3px solid #0e184e; padding-bottom: 14px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: center; gap: 16px; }
    .brand-left { display: flex; align-items: center; gap: 12px; }
    .crest { width: 44px; height: 44px; border-radius: 10px; background: #0e184e; color: #f59e0b; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 14px; letter-spacing: 0.5px; }
    .title { font-size: 18px; font-weight: 900; color: #0e184e; margin: 0; letter-spacing: 0.3px; }
    .sub { font-size: 12px; color: #475569; margin-top: 3px; }
    .meta-right { text-align: right; }
    .period-badge { display: inline-block; background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; text-transform: uppercase; }
    .kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-bottom: 20px; }
    .kpi { border: 1px solid #cbd5e1; border-left: 4px solid #0e184e; border-radius: 8px; padding: 10px 14px; background: #f8fafc; }
    .kpi.blue { border-left-color: #0284c7; }
    .kpi.green { border-left-color: #16a34a; }
    .kpi.amber { border-left-color: #d97706; }
    .kpi-lbl { font-size: 10px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.4px; }
    .kpi-val { font-size: 22px; font-weight: 900; color: #0e184e; margin-top: 4px; }
    h2 { font-size: 14px; font-weight: 800; color: #0e184e; margin: 22px 0 10px; border-left: 4px solid #f59e0b; padding-left: 10px; text-transform: uppercase; letter-spacing: 0.3px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; line-height: 1.45; margin-bottom: 20px; border: 1.5px solid #94a3b8; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    th { background: #0e184e; color: #ffffff; text-align: left; padding: 10px 12px; font-weight: 800; font-size: 11px; text-transform: uppercase; letter-spacing: 0.35px; border-right: 1px solid rgba(255,255,255,0.18); }
    td { border-bottom: 1.5px solid #cbd5e1; border-right: 1px solid #e2e8f0; padding: 10px 12px; vertical-align: middle; }
    tr:nth-child(even) td { background: #f8fafc; }
    .status-pill { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 9.5px; font-weight: 800; text-transform: uppercase; white-space: nowrap; }
    .footer { margin-top: 22px; padding-top: 12px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; align-items: flex-end; font-size: 11px; color: #64748b; }
    .sign-box { text-align: center; min-width: 180px; }
    .sign-line { border-top: 1px solid #334155; margin-top: 28px; padding-top: 4px; font-weight: 700; color: #0f172a; font-size: 11px; }
    @media print {
      body { padding: 0; background: #ffffff; }
      .toolbar { display: none !important; }
      .sheet { border: none; box-shadow: none; padding: 0; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="toolbar-btn" onclick="window.print()">Print / Save PDF</button>
    <button class="toolbar-btn secondary" onclick="window.close()">Close</button>
  </div>
  <div class="sheet">
    <div class="header">
      <div class="brand-left">
        <div class="crest">CFVD</div>
        <div>
          <div class="title">CRICKET FEDERATION OF VIRUDHUNAGAR DISTRICT</div>
          <div class="sub">Official Association Activity &amp; Match Operations Report</div>
        </div>
      </div>
      <div class="meta-right">
        <div class="period-badge">${escapeHtml(period)} Wise • ${escapeHtml(dateValue)}</div>
        <div class="sub" style="margin-top:6px;">Generated: ${new Date().toLocaleString()}</div>
      </div>
    </div>
    <div class="kpis">
      <div class="kpi"><div class="kpi-lbl">Tournaments</div><div class="kpi-val">${report.summary?.totalTournaments || 0}</div></div>
      <div class="kpi blue"><div class="kpi-lbl">Total Matches</div><div class="kpi-val">${report.summary?.totalMatches || 0}</div></div>
      <div class="kpi green"><div class="kpi-lbl">Completed Matches</div><div class="kpi-val" style="color:#15803d">${report.summary?.completedMatches || 0}</div></div>
      <div class="kpi amber"><div class="kpi-lbl">Live / Scheduled</div><div class="kpi-val" style="color:#b45309">${(report.summary?.liveMatches || 0) + (report.summary?.scheduledMatches || 0)}</div></div>
      <div class="kpi" style="border-left-color:#dc2626"><div class="kpi-lbl">Postponed Matches</div><div class="kpi-val" style="color:#dc2626">${postponedMatchesCount}</div></div>
    </div>
    <h2>Tournaments Conducted (${(report.tournaments || []).length})</h2>
    <table>
      <thead>
        <tr><th style="width:36px;text-align:center">S.No</th><th>Tournament</th><th>Format</th><th>Dates</th><th style="text-align:center">Teams</th><th style="text-align:center">Matches</th><th>Status</th><th>Champion</th></tr>
      </thead>
      <tbody>${toursHtml}</tbody>
    </table>
    <h2>Matches Conducted (${(report.matches || []).length})</h2>
    <table>
      <thead>
        <tr><th style="width:36px;text-align:center">S.No</th><th>Date &amp; Time</th><th>Tournament</th><th>Match &amp; Score</th><th>Result</th><th>Man of the Match</th><th>Points</th><th>Status</th></tr>
      </thead>
      <tbody>${matchesHtml}</tbody>
    </table>
    ${postponedHtml}
    <div class="footer">
      <div>CFVD Official Digital Records • Virudhunagar District</div>
      <div class="sign-box">
        <div class="sign-line">Authorized Signatory / District Secretary</div>
      </div>
    </div>
  </div>
</body>
</html>`;

    if (typeof document !== 'undefined') {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
      const doc = iframe.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write(html);
        doc.close();
        setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          setTimeout(() => {
            try { document.body.removeChild(iframe); } catch (_e) {}
          }, 1500);
        }, 250);
      }
    }
  };

  const scrollRef = React.useRef<any>(null);
  const { width: winWidth } = useWindowDimensions();
  const isMobile = winWidth < 640;
  const sectionYRef = React.useRef<{ tournaments: number; matches: number; postponed: number }>({
    tournaments: 0,
    matches: 0,
    postponed: 0
  });
  const [reportMatchFilter, setReportMatchFilter] = useState<'ALL' | 'COMPLETED' | 'LIVE_SCHEDULED'>('ALL');
  const [activeKpi, setActiveKpi] = useState<'TOURNAMENTS' | 'ALL_MATCHES' | 'COMPLETED' | 'LIVE_SCHEDULED' | 'POSTPONED' | null>(null);

  const tournaments = report?.tournaments || [];
  const matches = report?.matches || [];
  const filteredReportMatches = matches.filter((m: any) => {
    const st = String(m.status || '').toUpperCase();
    if (reportMatchFilter === 'COMPLETED') return st === 'COMPLETED' || st === 'FINISHED';
    if (reportMatchFilter === 'LIVE_SCHEDULED') return st === 'LIVE' || st === 'INNINGS_BREAK' || st === 'SCHEDULED' || st === 'UPCOMING';
    return true;
  });
  const postponedList = matches.filter((m: any) => String(m.status || '').toUpperCase() === 'POSTPONED' || Boolean(m.is_postponed));
  const summary = report?.summary || { totalTournaments: 0, totalMatches: 0, completedMatches: 0, liveMatches: 0, scheduledMatches: 0, postponedMatches: 0 };
  const postponedMatchesCount = summary.postponedMatches ?? postponedList.length;

  const scrollToSectionY = (y: number) => {
    try {
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 10), animated: true });
    } catch (_e) {}
  };

  const uniqueTeamNames: string[] = React.useMemo(() => {
    const set = new Set<string>();
    const isRawId = (v: string) => /^(TM-|TEAM-|TREG-)/i.test(v);
    (matches || []).forEach((m: any) => {
      const a = String(m.team_a_name || '').trim();
      const b = String(m.team_b_name || '').trim();
      if (a && !isRawId(a)) set.add(a);
      if (b && !isRawId(b)) set.add(b);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [matches]);

  const teamWiseGroups = React.useMemo(() => {
    const targetTeams = selectedTeamName === 'ALL' ? uniqueTeamNames : uniqueTeamNames.filter((t) => t === selectedTeamName);
    return targetTeams.map((teamName) => {
      const teamMatches = (matches || []).filter(
        (m: any) => String(m.team_a_name || '').trim() === teamName || String(m.team_b_name || '').trim() === teamName
      );
      let won = 0;
      let lost = 0;
      let other = 0;
      teamMatches.forEach((m: any) => {
        const st = String(m.status || '').toUpperCase();
        const resLower = String(m.result_summary || '').toLowerCase();
        const teamLower = teamName.toLowerCase();
        if (st === 'COMPLETED') {
          if (resLower.includes(`${teamLower} won`) || (m.winner_name && String(m.winner_name).toLowerCase() === teamLower)) {
            won++;
          } else if (resLower.includes('tie') || resLower.includes('no result') || resLower.includes('abandoned')) {
            other++;
          } else if (resLower.includes('won')) {
            lost++;
          } else {
            other++;
          }
        } else if (st === 'ABANDONED' || st === 'CANCELLED') {
          other++;
        }
      });
      return {
        teamName,
        matches: teamMatches,
        total: won + lost + other,
        won,
        lost,
        other
      };
    });
  }, [matches, uniqueTeamNames, selectedTeamName]);

  const handleExecuteTeamWisePrint = async () => {
    if (!report) return;
    if (Platform.OS !== 'web') {
      const lines = teamWiseGroups.map(
        (g) => `${g.teamName}: ${g.total} Matches (Won: ${g.won}, Lost: ${g.lost}, Tie/NR/Abn: ${g.other})`
      );
      await Share.share({
        message: `CFVD Team-Wise Match Result Report (${period.toUpperCase()} - ${dateValue})\n\n${lines.join('\n')}`,
        title: `CFVD Team-Wise Results ${dateValue}`
      }).catch(() => {});
      return;
    }

    const sectionsHtml = teamWiseGroups.length > 0
      ? teamWiseGroups.map((g) => `
          <div style="margin-top:18px;page-break-inside:avoid;">
            <div style="display:flex;justify-content:space-between;align-items:center;background:#0e184e;color:#fff;padding:8px 12px;border-radius:6px 6px 0 0;">
              <strong style="font-size:13px;">${escapeHtml(g.teamName)}</strong>
              <span style="font-size:11px;font-weight:700;">Played: ${g.total} | Won: ${g.won} | Lost: ${g.lost} | Tie/Abn/NR: ${g.other}</span>
            </div>
            <table>
              <thead>
                <tr>
                  <th style="width:36px;text-align:center">S.No</th>
                  <th>Date</th>
                  <th>Tournament</th>
                  <th>Opponent</th>
                  <th>Score</th>
                  <th>Match Result</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${g.matches.map((m: any, idx: number) => {
                  const isTeamA = String(m.team_a_name || '').trim() === g.teamName;
                  const opponent = isTeamA ? (m.team_b_name || m.team_b_id) : (m.team_a_name || m.team_a_id);
                  return `
                    <tr>
                      <td style="text-align:center;font-weight:700;color:#64748b">${idx + 1}</td>
                      <td><strong>${escapeHtml(m.match_date)}</strong><br/><small style="color:#64748b">${escapeHtml(m.match_time || '')}</small></td>
                      <td>${escapeHtml(m.tournament_name || '—')}</td>
                      <td><strong>vs ${escapeHtml(opponent)}</strong></td>
                      <td><small>${escapeHtml(m.score_a || '—')} | ${escapeHtml(m.score_b || '—')}</small></td>
                      <td>${escapeHtml(m.result_summary || '—')}</td>
                      <td><strong>${escapeHtml(m.status || '—')}</strong></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `).join('')
      : `<p style="text-align:center;color:#64748b;padding:20px;">No team match results found for this period.</p>`;

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>CFVD Team-Wise Match Result Report - ${escapeHtml(dateValue)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #0e184e; padding-bottom: 12px; margin-bottom: 16px; }
    .title { font-size: 18px; font-weight: 900; color: #0e184e; margin: 0; }
    .subtitle { font-size: 12px; color: #475569; margin-top: 2px; }
    .badge { background: #fef3c7; border: 1px solid #f59e0b; color: #92400e; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; line-height: 1.45; border: 1.5px solid #94a3b8; }
    th, td { border: 1.5px solid #cbd5e1; padding: 9px 11px; text-align: left; vertical-align: middle; }
    th { background: #f1f5f9; color: #0f172a; font-weight: 800; }
    .footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; }
    @media print { @page { size: A4 landscape; margin: 12mm; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="title">CRICKET FEDERATION OF VIRUDHUNAGAR DISTRICT</div>
      <div class="subtitle">Team-Wise Match Result Report • ${selectedTeamName === 'ALL' ? 'All Teams' : escapeHtml(selectedTeamName)}</div>
    </div>
    <div style="text-align:right">
      <span class="badge">${escapeHtml(period.toUpperCase())} • ${escapeHtml(dateValue)}</span>
      <div style="font-size:10.5px;color:#64748b;margin-top:4px;">Generated: ${new Date().toLocaleDateString()}</div>
    </div>
  </div>
  ${sectionsHtml}
  <div class="footer">
    <div>CFVD Official Digital Records • Virudhunagar District</div>
    <div>Authorized Signatory / District Secretary</div>
  </div>
</body>
</html>`;

    if (typeof document !== 'undefined') {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
      const doc = iframe.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write(html);
        doc.close();
        setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          setTimeout(() => {
            try { document.body.removeChild(iframe); } catch (_e) {}
          }, 1500);
        }, 250);
      }
    }
  };

  const handleOpenMatchScorecard = async (matchRow: any) => {
    const matchId = matchRow?.id || matchRow?._id;
    setScorecardMatchRow(matchRow);
    setScorecardData(null);
    setScorecardError(null);
    setScorecardModalVisible(true);
    if (!matchId) {
      setScorecardError('Match ID is missing.');
      return;
    }
    setScorecardLoading(true);
    try {
      const res = await ScorerApi.getScorecard(String(matchId));
      const payload = res?.data || res;
      if (payload && (payload.match || Array.isArray(payload.innings))) {
        setScorecardData(payload);
      } else {
        setScorecardError('Detailed scorecard data is not available for this match.');
      }
    } catch (_err: any) {
      setScorecardError('Failed to load match scorecard.');
    } finally {
      setScorecardLoading(false);
    }
  };

  const handlePrintMatchScorecard = async () => {
    const m = scorecardData?.match || scorecardMatchRow;
    if (!m) return;
    const teamA = m.teamA || m.team_a_name || 'Team A';
    const teamB = m.teamB || m.team_b_name || 'Team B';
    const inningsList: any[] = Array.isArray(scorecardData?.innings) ? scorecardData.innings : [];
    const potm =
      m.playerOfTheMatch ||
      m.potm_player_name ||
      m.player_of_match ||
      scorecardData?.playerOfTheMatch ||
      scorecardMatchRow?.potm_player_name ||
      '';

    if (Platform.OS !== 'web') {
      const innLines = inningsList.map((inn: any, idx: number) => {
        const total = inn.totalRuns ?? inn.runs ?? 0;
        const wkts = inn.wickets ?? 0;
        const ov = inn.overs ?? `${inn.oversNum ?? 0}.${inn.balls ?? 0}`;
        return `Innings ${idx + 1} (${inn.battingTeam || ''}): ${total}/${wkts} (${ov} ov)`;
      });
      await Share.share({
        message: `CFVD Match Scorecard: ${teamA} vs ${teamB}\n${m.result_summary || m.result || ''}\n\n${innLines.join('\n')}`,
        title: `CFVD Scorecard - ${teamA} vs ${teamB}`
      }).catch(() => {});
      return;
    }

    const inningsHtml = inningsList.length > 0
      ? inningsList.map((inn: any, idx: number) => {
          const total = inn.totalRuns ?? inn.runs ?? 0;
          const wkts = inn.wickets ?? 0;
          const ov = inn.overs ?? `${inn.oversNum ?? 0}.${inn.balls ?? 0}`;
          const batters: any[] = Array.isArray(inn.batters) ? inn.batters : [];
          const bowlers: any[] = Array.isArray(inn.bowlers) ? inn.bowlers : [];
          const extrasTotal = inn.extras?.total ?? 0;
          const extrasBreakdown = inn.extras?.breakdown ? ` (${escapeHtml(inn.extras.breakdown)})` : '';
          const fowList: any[] = Array.isArray(inn.fallOfWickets) ? inn.fallOfWickets : [];

          return `
            <div style="margin-top:18px;page-break-inside:avoid;">
              <div style="display:flex;justify-content:space-between;align-items:center;background:#0e184e;color:#fff;padding:8px 12px;border-radius:6px 6px 0 0;">
                <strong style="font-size:13px;">Innings ${idx + 1}: ${escapeHtml(inn.battingTeam || 'Batting Team')}</strong>
                <strong style="font-size:13px;color:#fcd34d;">${escapeHtml(total)}/${escapeHtml(wkts)} (${escapeHtml(ov)} ov)</strong>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>Batter</th>
                    <th>Dismissal</th>
                    <th style="width:45px;text-align:center;">R</th>
                    <th style="width:45px;text-align:center;">B</th>
                    <th style="width:45px;text-align:center;">4s</th>
                    <th style="width:45px;text-align:center;">6s</th>
                    <th style="width:55px;text-align:center;">SR</th>
                  </tr>
                </thead>
                <tbody>
                  ${batters.length > 0 ? batters.map((b: any) => `
                    <tr>
                      <td><strong>${escapeHtml(b.name || 'Batter')}</strong></td>
                      <td style="color:#475569;">${escapeHtml(b.dismissal || (b.isOut ? 'out' : 'not out'))}</td>
                      <td style="text-align:center;font-weight:800;">${escapeHtml(b.runs ?? 0)}</td>
                      <td style="text-align:center;">${escapeHtml(b.balls ?? 0)}</td>
                      <td style="text-align:center;">${escapeHtml(b.fours ?? 0)}</td>
                      <td style="text-align:center;">${escapeHtml(b.sixes ?? 0)}</td>
                      <td style="text-align:center;">${escapeHtml(typeof b.strikeRate === 'number' ? b.strikeRate.toFixed(1) : (b.strikeRate ?? '0.0'))}</td>
                    </tr>
                  `).join('') : '<tr><td colspan="7" style="text-align:center;color:#64748b;">No batting entries recorded.</td></tr>'}
                  <tr style="background:#f8fafc;">
                    <td colspan="2"><strong>Extras</strong>${extrasBreakdown}</td>
                    <td colspan="5"><strong>${escapeHtml(extrasTotal)}</strong></td>
                  </tr>
                  <tr style="background:#eff6ff;">
                    <td colspan="2"><strong>Total</strong></td>
                    <td colspan="5"><strong>${escapeHtml(total)}/${escapeHtml(wkts)} (${escapeHtml(ov)} overs)</strong></td>
                  </tr>
                </tbody>
              </table>

              <table style="margin-top:8px;">
                <thead>
                  <tr>
                    <th>Bowler (${escapeHtml(inn.bowlingTeam || 'Opposition')})</th>
                    <th style="width:48px;text-align:center;">O</th>
                    <th style="width:45px;text-align:center;">M</th>
                    <th style="width:45px;text-align:center;">R</th>
                    <th style="width:45px;text-align:center;">W</th>
                    <th style="width:45px;text-align:center;">NB</th>
                    <th style="width:45px;text-align:center;">WD</th>
                    <th style="width:55px;text-align:center;">ECO</th>
                  </tr>
                </thead>
                <tbody>
                  ${bowlers.length > 0 ? bowlers.map((bw: any) => `
                    <tr>
                      <td><strong>${escapeHtml(bw.name || 'Bowler')}</strong></td>
                      <td style="text-align:center;">${escapeHtml(bw.overs ?? '0.0')}</td>
                      <td style="text-align:center;">${escapeHtml(bw.maidens ?? 0)}</td>
                      <td style="text-align:center;">${escapeHtml(bw.runs ?? 0)}</td>
                      <td style="text-align:center;font-weight:800;color:#0e184e;">${escapeHtml(bw.wickets ?? 0)}</td>
                      <td style="text-align:center;">${escapeHtml(bw.noBalls ?? 0)}</td>
                      <td style="text-align:center;">${escapeHtml(bw.wides ?? 0)}</td>
                      <td style="text-align:center;">${escapeHtml(typeof bw.economy === 'number' ? bw.economy.toFixed(2) : (bw.economy ?? '0.00'))}</td>
                    </tr>
                  `).join('') : '<tr><td colspan="8" style="text-align:center;color:#64748b;">No bowling figures recorded.</td></tr>'}
                </tbody>
              </table>

              ${fowList.length > 0 ? `
                <div style="margin-top:6px;padding:8px 10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:4px;font-size:11px;color:#334155;">
                  <strong>Fall of Wickets:</strong> ${fowList.map((f: any, fi: number) => {
                    if (typeof f === 'string') return escapeHtml(f);
                    return `${escapeHtml(f.score ?? '-')}-${escapeHtml(f.wicket ?? fi + 1)} (${escapeHtml(f.batter || 'Batter')}, ${escapeHtml(f.over || '-')} ov)`;
                  }).join(' • ')}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')
      : `<p style="text-align:center;color:#64748b;padding:20px;">Detailed innings scorecard not recorded. Summary: ${escapeHtml(scorecardMatchRow?.score_a || '—')} | ${escapeHtml(scorecardMatchRow?.score_b || '—')}</p>`;

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>CFVD Match Scorecard - ${escapeHtml(teamA)} vs ${escapeHtml(teamB)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #0e184e; padding-bottom: 12px; margin-bottom: 14px; }
    .title { font-size: 18px; font-weight: 900; color: #0e184e; margin: 0; }
    .subtitle { font-size: 12px; color: #475569; margin-top: 2px; }
    .meta { display: flex; flex-wrap: wrap; gap: 14px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; font-size: 12px; margin-bottom: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; line-height: 1.4; border: 1.5px solid #94a3b8; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; vertical-align: middle; }
    th { background: #f1f5f9; color: #0f172a; font-weight: 800; }
    .footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; }
    @media print { @page { size: A4 portrait; margin: 10mm; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="title">CRICKET FEDERATION OF VIRUDHUNAGAR DISTRICT</div>
      <div class="subtitle">Official Match Scorecard • ${escapeHtml(m.tournamentName || scorecardMatchRow?.tournament_name || 'CFVD League')}</div>
    </div>
    <div style="text-align:right;font-size:11px;color:#475569;">
      <div><strong>${escapeHtml(m.date || scorecardMatchRow?.match_date || '')}</strong></div>
      <div>Generated: ${new Date().toLocaleDateString()}</div>
    </div>
  </div>
  <div class="meta">
    <div><strong>Match:</strong> ${escapeHtml(teamA)} vs ${escapeHtml(teamB)}</div>
    ${m.venue || scorecardMatchRow?.venue ? `<div><strong>Venue:</strong> ${escapeHtml(m.venue || scorecardMatchRow?.venue)}</div>` : ''}
    ${m.result || scorecardMatchRow?.result_summary ? `<div><strong>Result:</strong> ${escapeHtml(m.result || scorecardMatchRow?.result_summary)}</div>` : ''}
    ${potm ? `<div><strong>Man of the Match:</strong> ${escapeHtml(potm)}</div>` : ''}
  </div>
  ${inningsHtml}
  <div class="footer">
    <div>CFVD Official Digital Records • Admin Console</div>
    <div>Authorized Signatory / District Secretary</div>
  </div>
</body>
</html>`;

    if (typeof document !== 'undefined') {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
      const doc = iframe.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write(html);
        doc.close();
        setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          setTimeout(() => {
            try { document.body.removeChild(iframe); } catch (_e) {}
          }, 1500);
        }, 250);
      }
    }
  };

  return (
    <ScrollView ref={scrollRef} style={s.container} contentContainerStyle={{ paddingBottom: 40 }}>
      {/* Header & Controls */}
      <View style={[s.card, isMobile && { padding: 12 }]}>
        <View style={[s.headerRow, isMobile && { flexDirection: 'column', alignItems: 'stretch' }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.title}>📊 Official Association Reports</Text>
            <Text style={s.subtitle}>
              Generate & print Day, Month, or Year wise reports of tournaments, matches, Man of the Match, and points.
            </Text>
          </View>
          <TouchableOpacity
            style={[s.printBtn, isMobile && { alignSelf: 'flex-start' }, (!report || loading) && { opacity: 0.5 }]}
            onPress={handleOpenPrintPreview}
            disabled={!report || loading}
          >
            <Text style={s.printBtnText}>🖨️ Print Report</Text>
          </TouchableOpacity>
        </View>

        {/* Period Selector + Date Input */}
        <View style={s.controlsRow}>
          <View style={s.periodGroup}>
            {(['day', 'month', 'year'] as PeriodType[]).map((p) => (
              <TouchableOpacity
                key={p}
                style={[s.periodBtn, period === p && s.periodBtnActive]}
                onPress={() => handlePeriodChange(p)}
              >
                <Text style={[s.periodBtnText, period === p && s.periodBtnTextActive]}>
                  {p === 'day' ? 'Day Wise' : p === 'month' ? 'Month Wise' : 'Year Wise'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={s.dateControlWrap}>
            {Platform.OS === 'web' && period !== 'year' ? (
              <input
                type={period === 'day' ? 'date' : 'month'}
                value={dateValue}
                onClick={(e: any) => {
                  try { e.currentTarget?.showPicker?.(); } catch {}
                }}
                onChange={(e: any) => {
                  const val = e.target.value;
                  setDateValue(val);
                  if (val) loadReport(period, val);
                }}
                style={{
                  height: 36,
                  padding: '0 10px',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  fontSize: 13,
                  fontWeight: 600,
                  color: '#0f172a',
                  backgroundColor: '#ffffff',
                  cursor: 'pointer'
                }}
              />
            ) : (
              <TextInput
                style={s.dateInput}
                value={dateValue}
                onChangeText={setDateValue}
                placeholder={period === 'day' ? 'YYYY-MM-DD' : period === 'month' ? 'YYYY-MM' : 'YYYY'}
                placeholderTextColor="#94a3b8"
              />
            )}

            <TouchableOpacity
              style={s.generateBtn}
              onPress={() => loadReport(period, dateValue)}
              disabled={loading}
            >
              <Text style={s.generateBtnText}>{loading ? 'Loading...' : 'Generate Report'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {error ? (
        <View style={s.infoBox}>
          <Text style={s.infoText}>ℹ️ Data not found for the selected period.</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={s.loadingBox}>
          <ActivityIndicator size="large" color="#0e184e" />
          <Text style={s.loadingText}>Generating {period} wise report for {dateValue}...</Text>
        </View>
      ) : (
        <>
          {/* Summary KPI Row (Clickable to jump & filter) */}
          <View style={s.kpiGrid}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                setActiveKpi('TOURNAMENTS');
                scrollToSectionY(sectionYRef.current.tournaments);
              }}
              style={[s.kpiCard, { borderLeftColor: '#0e184e' }, activeKpi === 'TOURNAMENTS' && { borderWidth: 1.5, borderColor: '#0e184e', backgroundColor: '#f8fafc' }]}
            >
              <Text style={s.kpiLabel}>TOURNAMENTS</Text>
              <Text style={s.kpiValue}>{summary.totalTournaments}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                setActiveKpi('ALL_MATCHES');
                setReportMatchFilter('ALL');
                scrollToSectionY(sectionYRef.current.matches);
              }}
              style={[s.kpiCard, { borderLeftColor: '#0284c7' }, activeKpi === 'ALL_MATCHES' && { borderWidth: 1.5, borderColor: '#0284c7', backgroundColor: '#f0f9ff' }]}
            >
              <Text style={s.kpiLabel}>TOTAL MATCHES</Text>
              <Text style={s.kpiValue}>{summary.totalMatches}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                setActiveKpi('COMPLETED');
                setReportMatchFilter('COMPLETED');
                scrollToSectionY(sectionYRef.current.matches);
              }}
              style={[s.kpiCard, { borderLeftColor: '#16a34a' }, activeKpi === 'COMPLETED' && { borderWidth: 1.5, borderColor: '#16a34a', backgroundColor: '#f0fdf4' }]}
            >
              <Text style={s.kpiLabel}>COMPLETED</Text>
              <Text style={[s.kpiValue, { color: '#15803d' }]}>{summary.completedMatches}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                setActiveKpi('LIVE_SCHEDULED');
                setReportMatchFilter('LIVE_SCHEDULED');
                scrollToSectionY(sectionYRef.current.matches);
              }}
              style={[s.kpiCard, { borderLeftColor: '#d97706' }, activeKpi === 'LIVE_SCHEDULED' && { borderWidth: 1.5, borderColor: '#d97706', backgroundColor: '#fffbeb' }]}
            >
              <Text style={s.kpiLabel}>LIVE / SCHEDULED</Text>
              <Text style={[s.kpiValue, { color: '#b45309' }]}>
                {(summary.liveMatches || 0) + (summary.scheduledMatches || 0)}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                setActiveKpi('POSTPONED');
                scrollToSectionY(sectionYRef.current.postponed);
              }}
              style={[s.kpiCard, { borderLeftColor: '#dc2626' }, activeKpi === 'POSTPONED' && { borderWidth: 1.5, borderColor: '#dc2626', backgroundColor: '#fef2f2' }]}
            >
              <Text style={s.kpiLabel}>POSTPONED MATCHES</Text>
              <Text style={[s.kpiValue, { color: '#dc2626' }]}>{postponedMatchesCount}</Text>
            </TouchableOpacity>
          </View>

          {/* Tournaments Section */}
          <View
            style={[s.card, isMobile && { padding: 12 }]}
            onLayout={(e) => { sectionYRef.current.tournaments = e.nativeEvent.layout.y; }}
          >
            <Text style={s.sectionTitle}>🏆 Tournaments Conducted ({tournaments.length})</Text>
            {tournaments.length === 0 ? (
              <Text style={s.emptyText}>Data not found for {dateValue}.</Text>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator
                style={{ width: '100%' }}
                contentContainerStyle={{ flexGrow: 1, width: isMobile ? undefined : '100%' }}
              >
                <View style={{ width: '100%', ...(isMobile ? { minWidth: 740 } : {}), paddingBottom: 4 }}>
                  <View style={s.thRow}>
                    <Text style={[s.th, { flex: 1.5, minWidth: 0, flexShrink: 1 }]}>Tournament</Text>
                    <Text style={[s.th, { flex: 1, minWidth: 0, flexShrink: 1 }]}>Format</Text>
                    <Text style={[s.th, { width: 165 }]}>Dates</Text>
                    <Text style={[s.th, { width: 65, textAlign: 'center' }]}>Teams</Text>
                    <Text style={[s.th, { width: 70, textAlign: 'center' }]}>Matches</Text>
                    <Text style={[s.th, { width: 115 }]}>Status</Text>
                    <Text style={[s.th, { flex: 1, minWidth: 0, flexShrink: 1 }]}>Champion</Text>
                  </View>
                  {tournaments.map((t: any, idx: number) => (
                    <View key={t.id || idx} style={[s.tdRow, idx % 2 === 1 && s.tdRowAlt]}>
                      <Text style={[s.tdBold, { flex: 1.5, minWidth: 0, flexShrink: 1 }]} numberOfLines={2}>{t.name}</Text>
                      <Text style={[s.td, { flex: 1, minWidth: 0, flexShrink: 1 }]} numberOfLines={2}>{t.format}</Text>
                      <Text style={[s.td, { width: 165 }]}>{t.start_date} → {t.end_date}</Text>
                      <Text style={[s.td, { width: 65, textAlign: 'center' }]}>{t.teams_count}</Text>
                      <Text style={[s.tdBold, { width: 70, textAlign: 'center' }]}>{t.matches_in_period}</Text>
                      <Text style={[s.td, { width: 115 }]} numberOfLines={2}>{t.status}</Text>
                      <Text style={[s.td, { flex: 1, minWidth: 0, flexShrink: 1, color: '#b45309', fontWeight: '700' }]} numberOfLines={2}>{t.champion}</Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
            )}
          </View>

          {/* Team-Wise Match Result Printout Section */}
          <View style={[s.card, isMobile && { padding: 12 }]}>
            <View style={[s.headerRow, { marginBottom: 12 }, isMobile && { flexDirection: 'column', alignItems: 'stretch' }]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.sectionTitle}>🛡️ Team-Wise Match Result Printout</Text>
                <Text style={s.subtitle}>
                  Select a team (or All Teams) to view and print team-wise match results for this period.
                </Text>
              </View>
              <TouchableOpacity
                style={[s.printBtn, isMobile && { alignSelf: 'flex-start' }, (!report || loading || teamWiseGroups.length === 0) && { opacity: 0.5 }]}
                onPress={() => setTeamPrintModalVisible(true)}
                disabled={!report || loading || teamWiseGroups.length === 0}
              >
                <Text style={s.printBtnText}>🖨️ Print Team-Wise Results</Text>
              </TouchableOpacity>
            </View>

            {/* Team Selector Dropdown */}
            <View style={{ marginBottom: 12, position: 'relative', zIndex: 30, width: '100%', maxWidth: isMobile ? '100%' : 380 }}>
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: '#f8fafc',
                  borderWidth: 1,
                  borderColor: '#cbd5e1',
                  borderRadius: 8,
                  paddingHorizontal: 12,
                  paddingVertical: 9
                }}
                onPress={() => setTeamDropdownOpen((prev) => !prev)}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }} numberOfLines={1}>
                  {selectedTeamName === 'ALL' ? `All Teams (${uniqueTeamNames.length})` : selectedTeamName}
                </Text>
                <Text style={{ fontSize: 12, color: '#64748b' }}>{teamDropdownOpen ? '▲' : '▼'}</Text>
              </TouchableOpacity>
              {teamDropdownOpen && (
                <View
                  style={{
                    position: 'absolute',
                    top: 42,
                    left: 0,
                    right: 0,
                    backgroundColor: '#ffffff',
                    borderWidth: 1,
                    borderColor: '#cbd5e1',
                    borderRadius: 8,
                    maxHeight: 220,
                    zIndex: 50,
                    elevation: 6
                  }}
                >
                  <ScrollView nestedScrollEnabled>
                    <TouchableOpacity
                      style={{ padding: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', backgroundColor: selectedTeamName === 'ALL' ? '#eff6ff' : '#fff' }}
                      onPress={() => {
                        setSelectedTeamName('ALL');
                        setTeamDropdownOpen(false);
                      }}
                    >
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0f172a' }}>All Teams ({uniqueTeamNames.length})</Text>
                    </TouchableOpacity>
                    {uniqueTeamNames.map((tName) => (
                      <TouchableOpacity
                        key={tName}
                        style={{ padding: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', backgroundColor: selectedTeamName === tName ? '#eff6ff' : '#fff' }}
                        onPress={() => {
                          setSelectedTeamName(tName);
                          setTeamDropdownOpen(false);
                        }}
                      >
                        <Text style={{ fontSize: 12.5, fontWeight: '600', color: '#0f172a' }}>{tName}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>

            {teamWiseGroups.length === 0 ? (
              <Text style={s.emptyText}>No team match results found for {dateValue}.</Text>
            ) : (
              <View style={{ gap: 12 }}>
                {teamWiseGroups.map((g) => (
                  <View key={g.teamName} style={{ borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, overflow: 'hidden' }}>
                    <View style={{ backgroundColor: '#0e184e', paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 13 }}>{g.teamName}</Text>
                      <Text style={{ color: '#fcd34d', fontWeight: '700', fontSize: 11.5 }}>
                        Played: {g.total} • Won: {g.won} • Lost: {g.lost} • Tie/Abn/NR: {g.other}
                      </Text>
                    </View>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator
                      style={{ width: '100%' }}
                      contentContainerStyle={{ flexGrow: 1, width: isMobile ? undefined : '100%' }}
                    >
                      <View style={{ width: '100%', ...(isMobile ? { minWidth: 820 } : {}) }}>
                        <View style={s.thRow}>
                          <Text style={[s.th, { width: 92 }]}>Date</Text>
                          <Text style={[s.th, { width: 95 }]}>Tournament</Text>
                          <Text style={[s.th, { flex: 1.1, minWidth: 0, flexShrink: 1 }]}>Opponent</Text>
                          <Text style={[s.th, { width: 90 }]}>Score</Text>
                          <Text style={[s.th, { flex: 1.5, minWidth: 0, flexShrink: 1 }]}>Match Result</Text>
                          <Text style={[s.th, { width: 92 }]}>Status</Text>
                          <Text style={[s.th, { width: 118, textAlign: 'center', paddingRight: 0 }]}>Scorecard</Text>
                        </View>
                        {g.matches.map((m: any, idx: number) => {
                          const isTeamA = String(m.team_a_name || '').trim() === g.teamName;
                          const opponent = isTeamA ? (m.team_b_name || m.team_b_id) : (m.team_a_name || m.team_a_id);
                          return (
                            <View key={`${g.teamName}-${m.id || idx}`} style={[s.tdRow, idx % 2 === 1 && s.tdRowAlt]}>
                              <Text style={[s.tdBold, { width: 92 }]}>{m.match_date}</Text>
                              <Text style={[s.td, { width: 95 }]} numberOfLines={2}>{m.tournament_name || '—'}</Text>
                              <Text style={[s.tdBold, { flex: 1.1, minWidth: 0, flexShrink: 1 }]} numberOfLines={2}>vs {opponent}</Text>
                              <Text style={[s.tdSub, { width: 90 }]} numberOfLines={2}>{m.score_a || '—'} | {m.score_b || '—'}</Text>
                              <Text style={[s.td, { flex: 1.5, minWidth: 0, flexShrink: 1 }]} numberOfLines={2}>{m.result_summary || '—'}</Text>
                              <Text style={[s.tdBold, { width: 92 }]} numberOfLines={1}>{m.status || '—'}</Text>
                              <View style={{ width: 118, alignItems: 'center' }}>
                                <TouchableOpacity
                                  style={s.scorecardRowBtn}
                                  onPress={() => handleOpenMatchScorecard(m)}
                                >
                                  <Text style={s.scorecardRowBtnText} numberOfLines={1}>📊 Scorecard</Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    </ScrollView>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Matches Section */}
          <View
            style={s.card}
            onLayout={(e) => { sectionYRef.current.matches = e.nativeEvent.layout.y; }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
              <Text style={[s.sectionTitle, { marginBottom: 0 }]}>
                🏏 Matches Conducted ({filteredReportMatches.length}{reportMatchFilter !== 'ALL' ? ` • ${reportMatchFilter === 'COMPLETED' ? 'Completed' : 'Live / Scheduled'}` : ''})
              </Text>
              {reportMatchFilter !== 'ALL' && (
                <TouchableOpacity
                  onPress={() => {
                    setReportMatchFilter('ALL');
                    setActiveKpi('ALL_MATCHES');
                  }}
                  style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, backgroundColor: '#e2e8f0' }}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#0f172a' }}>Show All ({matches.length})</Text>
                </TouchableOpacity>
              )}
            </View>
            {filteredReportMatches.length === 0 ? (
              <Text style={s.emptyText}>Data not found for {dateValue}.</Text>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator
                style={{ width: '100%' }}
                contentContainerStyle={{ flexGrow: 1, width: isMobile ? undefined : '100%' }}
              >
                <View style={{ width: '100%', ...(isMobile ? { minWidth: 920 } : {}) }}>
                  <View style={s.thRow}>
                    <Text style={[s.th, { width: 88 }]}>Date</Text>
                    <Text style={[s.th, { width: 86 }]}>Tournament</Text>
                    <Text style={[s.th, { flex: 1.2, minWidth: 0, flexShrink: 1 }]}>Match & Scores</Text>
                    <Text style={[s.th, { flex: 1.5, minWidth: 0, flexShrink: 1 }]}>Result</Text>
                    <Text style={[s.th, { width: 96 }]}>⭐ POTM</Text>
                    <Text style={[s.th, { flex: 1.1, minWidth: 0, flexShrink: 1 }]}>🏆 Points</Text>
                    <Text style={[s.th, { width: 88 }]}>Status</Text>
                    <Text style={[s.th, { width: 118, textAlign: 'center', paddingRight: 0 }]}>Scorecard</Text>
                  </View>
                  {filteredReportMatches.map((m: any, idx: number) => (
                    <View key={m.id || idx} style={[s.tdRow, idx % 2 === 1 && s.tdRowAlt]}>
                      <View style={{ width: 88, paddingRight: 6 }}>
                        <Text style={s.tdBold}>{m.match_date}</Text>
                        <Text style={s.tdSub}>{m.match_time}</Text>
                      </View>
                      <Text style={[s.td, { width: 86 }]} numberOfLines={2}>{m.tournament_name}</Text>
                      <View style={{ flex: 1.2, minWidth: 0, flexShrink: 1, paddingRight: 8 }}>
                        <Text style={s.tdBold} numberOfLines={2}>{m.team_a_name} vs {m.team_b_name}</Text>
                        <Text style={s.tdSub} numberOfLines={1}>{m.score_a} | {m.score_b}</Text>
                      </View>
                      <Text style={[s.td, { flex: 1.5, minWidth: 0, flexShrink: 1 }]} numberOfLines={2}>{m.result_summary}</Text>
                      <Text style={[s.tdBold, { width: 96, color: '#b45309' }]} numberOfLines={2}>
                        {m.potm_player_name || m.player_of_match || m.playerOfTheMatch || '—'}
                      </Text>
                      <Text style={[s.tdBold, { flex: 1.1, minWidth: 0, flexShrink: 1, color: '#0369a1' }]} numberOfLines={2}>
                        {m.points_summary || '—'}
                      </Text>
                      <Text style={[s.td, { width: 88 }]} numberOfLines={1}>{m.status}</Text>
                      <View style={{ width: 118, alignItems: 'center' }}>
                        <TouchableOpacity
                          style={s.scorecardRowBtn}
                          onPress={() => handleOpenMatchScorecard(m)}
                        >
                          <Text style={s.scorecardRowBtnText} numberOfLines={1}>📊 View / Print</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              </ScrollView>
            )}
          </View>
          {/* Postponed Matches Section */}
          <View
            style={s.card}
            onLayout={(e) => { sectionYRef.current.postponed = e.nativeEvent.layout.y; }}
          >
            <Text style={s.sectionTitle}>⏸️ Postponed Matches ({postponedList.length})</Text>
            {postponedList.length === 0 ? (
              <Text style={s.emptyText}>No postponed matches recorded for {dateValue}.</Text>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator
                style={{ width: '100%' }}
                contentContainerStyle={{ flexGrow: 1, width: isMobile ? undefined : '100%' }}
              >
                <View style={{ width: '100%', ...(isMobile ? { minWidth: 740 } : {}) }}>
                  <View style={s.thRow}>
                    <Text style={[s.th, { width: 100 }]}>Date</Text>
                    <Text style={[s.th, { flex: 1, minWidth: 0, flexShrink: 1 }]}>Tournament</Text>
                    <Text style={[s.th, { flex: 1.3, minWidth: 0, flexShrink: 1 }]}>Match</Text>
                    <Text style={[s.th, { flex: 1.5, minWidth: 0, flexShrink: 1 }]}>Postponement Reason</Text>
                    <Text style={[s.th, { width: 120 }]}>Rescheduled To</Text>
                  </View>
                  {postponedList.map((m: any, idx: number) => (
                    <View key={m.id || idx} style={[s.tdRow, idx % 2 === 1 && s.tdRowAlt]}>
                      <View style={{ width: 100, paddingRight: 6 }}>
                        <Text style={s.tdBold}>{m.original_date || m.match_date}</Text>
                        <Text style={s.tdSub}>{m.match_time}</Text>
                      </View>
                      <Text style={[s.td, { flex: 1, minWidth: 0, flexShrink: 1 }]} numberOfLines={2}>{m.tournament_name}</Text>
                      <Text style={[s.tdBold, { flex: 1.3, minWidth: 0, flexShrink: 1 }]} numberOfLines={2}>{m.team_a_name} vs {m.team_b_name}</Text>
                      <View style={{ flex: 1.5, minWidth: 0, flexShrink: 1, paddingRight: 8 }}>
                        <Text style={[s.td, { color: '#b45309' }]} numberOfLines={2}>
                          {m.postponed_reason || 'Weather / Administrative'}
                        </Text>
                        {m.postponed_score_display ? (
                          <Text style={s.tdSub} numberOfLines={2}>{m.postponed_score_display}</Text>
                        ) : null}
                      </View>
                      <Text style={[s.tdBold, { width: 120, color: m.rescheduled_date ? '#15803d' : '#64748b' }]}>
                        {m.rescheduled_date || 'Pending'}
                      </Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
            )}
          </View>
        </>
      )}

      {/* Team-Wise Match Result Print Preview Modal */}
      <Modal
        visible={teamPrintModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTeamPrintModalVisible(false)}
      >
        <View style={[s.printModalOverlay, isMobile && { padding: 8 }]}>
          <View style={[s.printModalSheet, isMobile && { maxWidth: Math.max(280, winWidth - 16), height: '94%', borderRadius: 10 }]}>
            <View style={[s.printModalToolbar, isMobile && { paddingHorizontal: 12, paddingVertical: 10 }]}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.printModalToolbarTitle}>Team-Wise Match Result Printout</Text>
                <Text style={s.printModalToolbarSub}>
                  {selectedTeamName === 'ALL' ? 'All Teams' : selectedTeamName} • {period.toUpperCase()} ({dateValue})
                </Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <TouchableOpacity style={s.printActionBtn} onPress={handleExecuteTeamWisePrint}>
                  <Text style={s.printActionBtnText}>🖨️ Print / Save PDF</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.printCloseBtn}
                  onPress={() => setTeamPrintModalVisible(false)}
                >
                  <Text style={s.printCloseBtnText}>Close</Text>
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: isMobile ? 12 : 20 }}>
              <View style={s.sheetHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                  <View style={s.sheetCrest}>
                    <Text style={s.sheetCrestText}>CFVD</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.sheetOrgTitle}>CRICKET FEDERATION OF VIRUDHUNAGAR DISTRICT</Text>
                    <Text style={s.sheetOrgSub}>
                      Team-Wise Match Result Report • {selectedTeamName === 'ALL' ? 'All Teams' : selectedTeamName}
                    </Text>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <View style={s.sheetPeriodBadge}>
                    <Text style={s.sheetPeriodBadgeText}>{period.toUpperCase()} • {dateValue}</Text>
                  </View>
                  <Text style={{ fontSize: 10.5, color: '#64748b', marginTop: 4 }}>
                    Generated: {new Date().toLocaleDateString()}
                  </Text>
                </View>
              </View>

              <View style={{ gap: 16, marginTop: 16 }}>
                {teamWiseGroups.map((g) => (
                  <View key={`print-${g.teamName}`} style={{ borderWidth: 1.5, borderColor: '#94a3b8', borderRadius: 10, overflow: 'hidden' }}>
                    <View style={{ backgroundColor: '#0e184e', paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                      <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 13 }}>{g.teamName}</Text>
                      <Text style={{ color: '#fcd34d', fontWeight: '700', fontSize: 11.5 }}>
                        Played: {g.total} | Won: {g.won} | Lost: {g.lost} | Tie/Abn/NR: {g.other}
                      </Text>
                    </View>
                    {g.matches.length === 0 ? (
                      <Text style={{ padding: 14, fontSize: 12.5, color: '#64748b' }}>
                        No matches recorded for {g.teamName} in this period.
                      </Text>
                    ) : (
                      <ScrollView horizontal showsHorizontalScrollIndicator style={{ width: '100%' }}>
                        <View style={{ minWidth: 680 }}>
                          <View style={s.thRow}>
                            <Text style={[s.th, { width: 105 }]}>Date</Text>
                            <Text style={[s.th, { width: 170 }]}>Opponent</Text>
                            <Text style={[s.th, { width: 145 }]}>Score</Text>
                            <Text style={[s.th, { width: 175 }]}>Match Result</Text>
                            <Text style={[s.th, { width: 95 }]}>Status</Text>
                          </View>
                          {g.matches.map((m: any, idx: number) => {
                            const isTeamA = String(m.team_a_name || '').trim() === g.teamName;
                            const opponent = isTeamA ? (m.team_b_name || m.team_b_id) : (m.team_a_name || m.team_a_id);
                            return (
                              <View key={`pm-${g.teamName}-${idx}`} style={[s.tdRow, idx % 2 === 1 && s.tdRowAlt]}>
                                <Text style={[s.tdBold, { width: 105 }]}>{m.match_date}</Text>
                                <Text style={[s.tdBold, { width: 170 }]}>vs {opponent}</Text>
                                <Text style={[s.tdSub, { width: 145 }]}>{m.score_a || '—'} | {m.score_b || '—'}</Text>
                                <Text style={[s.td, { width: 175 }]}>{m.result_summary || '—'}</Text>
                                <Text style={[s.tdBold, { width: 95 }]}>{m.status || '—'}</Text>
                              </View>
                            );
                          })}
                        </View>
                      </ScrollView>
                    )}
                  </View>
                ))}
              </View>

              <View style={s.sheetFooter}>
                <Text style={{ fontSize: 11, color: '#64748b' }}>CFVD Official Digital Records • Virudhunagar District</Text>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f172a' }}>Authorized Signatory / District Secretary</Text>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Dedicated Print Preview Modal */}
      <Modal
        visible={printModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPrintModalVisible(false)}
      >
        <View style={[s.printModalOverlay, isMobile && { padding: 8 }]}>
          <View style={[s.printModalSheet, isMobile && { maxWidth: Math.max(280, winWidth - 16), height: '94%', borderRadius: 10 }]}>
            <View style={[s.printModalToolbar, isMobile && { paddingHorizontal: 12, paddingVertical: 10 }]}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.printModalToolbarTitle}>Official Report Print Preview</Text>
                <Text style={s.printModalToolbarSub}>
                  {period.toUpperCase()} Wise • {dateValue}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <TouchableOpacity style={s.printActionBtn} onPress={handleExecutePrint}>
                  <Text style={s.printActionBtnText}>🖨️ Print / Save PDF</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.printCloseBtn}
                  onPress={() => setPrintModalVisible(false)}
                >
                  <Text style={s.printCloseBtnText}>Close</Text>
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: isMobile ? 12 : 20 }}>
              {/* Printable Sheet Header */}
              <View style={s.sheetHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                  <View style={s.sheetCrest}>
                    <Text style={s.sheetCrestText}>CFVD</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.sheetOrgTitle}>CRICKET FEDERATION OF VIRUDHUNAGAR DISTRICT</Text>
                    <Text style={s.sheetOrgSub}>Official Association Activity & Match Operations Report</Text>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <View style={s.sheetPeriodBadge}>
                    <Text style={s.sheetPeriodBadgeText}>{period.toUpperCase()} • {dateValue}</Text>
                  </View>
                  <Text style={{ fontSize: 10.5, color: '#64748b', marginTop: 4 }}>
                    Generated: {new Date().toLocaleDateString()}
                  </Text>
                </View>
              </View>

              {/* Printable KPIs */}
              <View style={[s.kpiGrid, { marginTop: 14 }]}>
                <View style={[s.kpiCard, { borderLeftColor: '#0e184e' }]}>
                  <Text style={s.kpiLabel}>TOURNAMENTS</Text>
                  <Text style={s.kpiValue}>{summary.totalTournaments}</Text>
                </View>
                <View style={[s.kpiCard, { borderLeftColor: '#0284c7' }]}>
                  <Text style={s.kpiLabel}>TOTAL MATCHES</Text>
                  <Text style={s.kpiValue}>{summary.totalMatches}</Text>
                </View>
                <View style={[s.kpiCard, { borderLeftColor: '#16a34a' }]}>
                  <Text style={s.kpiLabel}>COMPLETED</Text>
                  <Text style={[s.kpiValue, { color: '#15803d' }]}>{summary.completedMatches}</Text>
                </View>
                <View style={[s.kpiCard, { borderLeftColor: '#d97706' }]}>
                  <Text style={s.kpiLabel}>LIVE / SCHEDULED</Text>
                  <Text style={[s.kpiValue, { color: '#b45309' }]}>
                    {(summary.liveMatches || 0) + (summary.scheduledMatches || 0)}
                  </Text>
                </View>
                <View style={[s.kpiCard, { borderLeftColor: '#dc2626' }]}>
                  <Text style={s.kpiLabel}>POSTPONED</Text>
                  <Text style={[s.kpiValue, { color: '#dc2626' }]}>{postponedMatchesCount}</Text>
                </View>
              </View>

              {/* Printable Tournaments */}
              <Text style={[s.sectionTitle, { marginTop: 14 }]}>Tournaments Conducted ({tournaments.length})</Text>
              {tournaments.length === 0 ? (
                <Text style={s.emptyText}>No tournaments recorded in this period.</Text>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator style={{ width: '100%', marginBottom: 16 }}>
                  <View style={{ minWidth: 760, borderWidth: 1.5, borderColor: '#cbd5e1', borderRadius: 10, overflow: 'hidden' }}>
                    <View style={s.thRow}>
                      <Text style={[s.th, { width: 210 }]}>Tournament</Text>
                      <Text style={[s.th, { width: 165 }]}>Format</Text>
                      <Text style={[s.th, { width: 185 }]}>Dates</Text>
                      <Text style={[s.th, { width: 115, textAlign: 'center' }]}>Matches (Period / Total)</Text>
                      <Text style={[s.th, { width: 95 }]}>Status</Text>
                    </View>
                    {tournaments.map((t: any, idx: number) => (
                      <View key={t.id || idx} style={[s.tdRow, idx % 2 === 1 && s.tdRowAlt]}>
                        <Text style={[s.tdBold, { width: 210 }]}>{t.name}</Text>
                        <Text style={[s.td, { width: 165 }]}>{t.format}</Text>
                        <Text style={[s.td, { width: 185 }]}>{t.start_date} → {t.end_date}</Text>
                        <Text style={[s.tdBold, { width: 115, textAlign: 'center' }]}>
                          {t.matches_in_period ?? 0} / {t.total_matches ?? t.matches_in_period ?? 0}
                        </Text>
                        <Text style={[s.tdBold, { width: 95 }]}>{t.status}</Text>
                      </View>
                    ))}
                  </View>
                </ScrollView>
              )}

              {/* Printable Matches */}
              <Text style={s.sectionTitle}>Matches Conducted ({matches.length})</Text>
              {matches.length === 0 ? (
                <Text style={s.emptyText}>No matches recorded in this period.</Text>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator style={{ width: '100%', marginBottom: 16 }}>
                  <View style={{ minWidth: 760, borderWidth: 1.5, borderColor: '#cbd5e1', borderRadius: 10, overflow: 'hidden' }}>
                    <View style={s.thRow}>
                      <Text style={[s.th, { width: 105 }]}>Date</Text>
                      <Text style={[s.th, { width: 205 }]}>Match</Text>
                      <Text style={[s.th, { width: 185 }]}>Result</Text>
                      <Text style={[s.th, { width: 155 }]}>MOTM</Text>
                      <Text style={[s.th, { width: 105 }]}>Status</Text>
                    </View>
                    {matches.map((m: any, idx: number) => (
                      <View key={m.id || idx} style={[s.tdRow, idx % 2 === 1 && s.tdRowAlt]}>
                        <Text style={[s.tdBold, { width: 105 }]}>{m.match_date}</Text>
                        <Text style={[s.tdBold, { width: 205 }]}>{m.team_a_name} vs {m.team_b_name}</Text>
                        <Text style={[s.td, { width: 185 }]}>{m.result_summary}</Text>
                        <Text style={[s.td, { width: 155 }]}>{m.potm_player_name || m.player_of_match || '—'}</Text>
                        <Text style={[s.tdBold, { width: 105 }]}>{m.status}</Text>
                      </View>
                    ))}
                  </View>
                </ScrollView>
              )}

              {/* Printable Postponed Matches */}
              {postponedList.length > 0 && (
                <>
                  <Text style={s.sectionTitle}>Postponed Matches ({postponedList.length})</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator style={{ width: '100%', marginBottom: 16 }}>
                    <View style={{ minWidth: 720, borderWidth: 1.5, borderColor: '#cbd5e1', borderRadius: 10, overflow: 'hidden' }}>
                      <View style={s.thRow}>
                        <Text style={[s.th, { width: 110 }]}>Date</Text>
                        <Text style={[s.th, { width: 195 }]}>Match</Text>
                        <Text style={[s.th, { width: 235 }]}>Reason</Text>
                        <Text style={[s.th, { width: 130 }]}>Rescheduled</Text>
                      </View>
                      {postponedList.map((m: any, idx: number) => (
                        <View key={m.id || idx} style={[s.tdRow, idx % 2 === 1 && s.tdRowAlt]}>
                          <Text style={[s.tdBold, { width: 110 }]}>{m.original_date || m.match_date}</Text>
                          <Text style={[s.tdBold, { width: 195 }]}>{m.team_a_name} vs {m.team_b_name}</Text>
                          <Text style={[s.td, { width: 235 }]}>{m.postponed_reason || '—'}</Text>
                          <Text style={[s.td, { width: 130 }]}>{m.rescheduled_date || 'Pending'}</Text>
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                </>
              )}

              <View style={s.sheetFooter}>
                <Text style={{ fontSize: 11, color: '#64748b' }}>
                  CFVD Official Digital Records • Virudhunagar District
                </Text>
                <View style={{ borderTopWidth: 1, borderTopColor: '#334155', paddingTop: 4, minWidth: 190, alignItems: 'center' }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f172a' }}>
                    Authorized Signatory / District Secretary
                  </Text>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Admin-Only Match Scorecard Preview & Print Modal */}
      <Modal
        visible={scorecardModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setScorecardModalVisible(false)}
      >
        <View style={[s.printModalOverlay, isMobile && { padding: 8 }]}>
          <View style={[s.printModalSheet, isMobile && { maxWidth: Math.max(280, winWidth - 16), height: '94%', borderRadius: 10 }]}>
            <View style={[s.printModalToolbar, isMobile && { paddingHorizontal: 12, paddingVertical: 10 }]}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.printModalToolbarTitle}>
                  Official Match Scorecard
                </Text>
                <Text style={s.printModalToolbarSub} numberOfLines={1}>
                  {scorecardMatchRow
                    ? `${scorecardMatchRow.team_a_name || 'Team A'} vs ${scorecardMatchRow.team_b_name || 'Team B'} • ${scorecardMatchRow.match_date || ''}`
                    : 'Match Scorecard'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <TouchableOpacity
                  style={[s.printActionBtn, scorecardLoading && { opacity: 0.6 }]}
                  onPress={handlePrintMatchScorecard}
                  disabled={scorecardLoading}
                >
                  <Text style={s.printActionBtnText}>🖨️ Print Scorecard</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.printCloseBtn}
                  onPress={() => setScorecardModalVisible(false)}
                >
                  <Text style={s.printCloseBtnText}>Close</Text>
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: isMobile ? 12 : 20 }}>
              {scorecardLoading ? (
                <View style={{ padding: 40, alignItems: 'center' }}>
                  <ActivityIndicator size="large" color="#0e184e" />
                  <Text style={{ marginTop: 10, color: '#64748b', fontSize: 13 }}>Loading match scorecard...</Text>
                </View>
              ) : scorecardError ? (
                <View style={{ padding: 20, backgroundColor: '#fef2f2', borderRadius: 10, borderWidth: 1, borderColor: '#fecaca' }}>
                  <Text style={{ color: '#991b1b', fontWeight: '700', fontSize: 13 }}>{scorecardError}</Text>
                  {scorecardMatchRow && (
                    <Text style={{ color: '#475569', fontSize: 12, marginTop: 6 }}>
                      Summary: {scorecardMatchRow.score_a || '—'} | {scorecardMatchRow.score_b || '—'} • {scorecardMatchRow.result_summary || ''}
                    </Text>
                  )}
                </View>
              ) : (
                <View style={{ gap: 16 }}>
                  <View style={s.sheetHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.sheetOrgTitle}>
                        {(scorecardData?.match?.teamA || scorecardMatchRow?.team_a_name || 'Team A')} vs {(scorecardData?.match?.teamB || scorecardMatchRow?.team_b_name || 'Team B')}
                      </Text>
                      <Text style={s.sheetOrgSub}>
                        {scorecardData?.match?.tournamentName || scorecardMatchRow?.tournament_name || 'CFVD Tournament'} • {scorecardData?.match?.date || scorecardMatchRow?.match_date || ''}
                      </Text>
                      {(scorecardData?.match?.result || scorecardMatchRow?.result_summary) ? (
                        <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0369a1', marginTop: 4 }}>
                          {scorecardData?.match?.result || scorecardMatchRow?.result_summary}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {Array.isArray(scorecardData?.innings) && scorecardData.innings.length > 0 ? (
                    scorecardData.innings.map((inn: any, innIdx: number) => {
                      const total = inn.totalRuns ?? inn.runs ?? 0;
                      const wkts = inn.wickets ?? 0;
                      const ov = inn.overs ?? `${inn.oversNum ?? 0}.${inn.balls ?? 0}`;
                      const batters: any[] = Array.isArray(inn.batters) ? inn.batters : [];
                      const bowlers: any[] = Array.isArray(inn.bowlers) ? inn.bowlers : [];
                      const fowList: any[] = Array.isArray(inn.fallOfWickets) ? inn.fallOfWickets : [];

                      return (
                        <View key={`sc-inn-${innIdx}`} style={{ borderWidth: 1.5, borderColor: '#94a3b8', borderRadius: 10, overflow: 'hidden' }}>
                          <View style={{ backgroundColor: '#0e184e', paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.16)' }}>
                            <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 13 }}>
                              Innings {innIdx + 1}: {inn.battingTeam || 'Batting Team'}
                            </Text>
                            <Text style={{ color: '#fcd34d', fontWeight: '800', fontSize: 13 }}>
                              {total}/{wkts} ({ov} ov)
                            </Text>
                          </View>

                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator
                            style={{ width: '100%' }}
                            contentContainerStyle={{ flexGrow: 1, width: isMobile ? undefined : '100%' }}
                          >
                            <View style={{ width: '100%', ...(isMobile ? { minWidth: 600 } : {}) }}>
                              <View style={[s.thRow, { borderTopLeftRadius: 0, borderTopRightRadius: 0, backgroundColor: '#1e293b' }]}>
                                <Text style={[s.th, { flex: 1.2, minWidth: 0, flexShrink: 1 }]}>Batter</Text>
                                <Text style={[s.th, { flex: 1.4, minWidth: 0, flexShrink: 1 }]}>Dismissal</Text>
                                <Text style={[s.th, { width: 52, textAlign: 'center', paddingRight: 0 }]}>R</Text>
                                <Text style={[s.th, { width: 52, textAlign: 'center', paddingRight: 0 }]}>B</Text>
                                <Text style={[s.th, { width: 52, textAlign: 'center', paddingRight: 0 }]}>4s</Text>
                                <Text style={[s.th, { width: 52, textAlign: 'center', paddingRight: 0 }]}>6s</Text>
                                <Text style={[s.th, { width: 72, textAlign: 'center', paddingRight: 0 }]}>SR</Text>
                              </View>
                              {batters.map((b: any, bi: number) => (
                                <View key={`b-${bi}`} style={[s.tdRow, bi % 2 === 1 && s.tdRowAlt]}>
                                  <Text style={[s.tdBold, { flex: 1.2, minWidth: 0, flexShrink: 1 }]} numberOfLines={2}>{b.name || 'Batter'}</Text>
                                  <Text style={[s.tdSub, { flex: 1.4, minWidth: 0, flexShrink: 1 }]} numberOfLines={2}>{b.dismissal || (b.isOut ? 'out' : 'not out')}</Text>
                                  <Text style={[s.tdBold, { width: 52, textAlign: 'center', paddingRight: 0 }]}>{b.runs ?? 0}</Text>
                                  <Text style={[s.td, { width: 52, textAlign: 'center', paddingRight: 0 }]}>{b.balls ?? 0}</Text>
                                  <Text style={[s.td, { width: 52, textAlign: 'center', paddingRight: 0 }]}>{b.fours ?? 0}</Text>
                                  <Text style={[s.td, { width: 52, textAlign: 'center', paddingRight: 0 }]}>{b.sixes ?? 0}</Text>
                                  <Text style={[s.td, { width: 72, textAlign: 'center', paddingRight: 0 }]}>
                                    {typeof b.strikeRate === 'number' ? b.strikeRate.toFixed(1) : (b.strikeRate ?? '0.0')}
                                  </Text>
                                </View>
                              ))}
                              <View style={[s.tdRow, { backgroundColor: '#f8fafc' }]}>
                                <Text style={[s.tdBold, { flex: 2.6, minWidth: 0, flexShrink: 1 }]}>
                                  Extras {inn.extras?.breakdown ? `(${inn.extras.breakdown})` : ''}
                                </Text>
                                <Text style={[s.tdBold, { width: 52, textAlign: 'center', paddingRight: 0 }]}>{inn.extras?.total ?? 0}</Text>
                                <View style={{ width: 228 }} />
                              </View>
                              <View style={[s.tdRow, { backgroundColor: '#eff6ff', borderBottomWidth: 0 }]}>
                                <Text style={[s.tdBold, { flex: 2.6, minWidth: 0, flexShrink: 1, color: '#0e184e' }]}>Total</Text>
                                <Text style={[s.tdBold, { width: 52, textAlign: 'center', paddingRight: 0, color: '#0e184e' }]}>{total}/{wkts}</Text>
                                <Text style={[s.tdSub, { width: 228, textAlign: 'right', paddingRight: 8 }]}>({ov} overs)</Text>
                              </View>
                            </View>
                          </ScrollView>

                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator
                            style={{ width: '100%', borderTopWidth: 1.5, borderTopColor: '#cbd5e1' }}
                            contentContainerStyle={{ flexGrow: 1, width: isMobile ? undefined : '100%' }}
                          >
                            <View style={{ width: '100%', ...(isMobile ? { minWidth: 600 } : {}) }}>
                              <View style={[s.thRow, { borderTopLeftRadius: 0, borderTopRightRadius: 0, backgroundColor: '#1e293b' }]}>
                                <Text style={[s.th, { flex: 1.5, minWidth: 0, flexShrink: 1 }]}>Bowler ({inn.bowlingTeam || 'Opposition'})</Text>
                                <Text style={[s.th, { width: 56, textAlign: 'center', paddingRight: 0 }]}>O</Text>
                                <Text style={[s.th, { width: 52, textAlign: 'center', paddingRight: 0 }]}>M</Text>
                                <Text style={[s.th, { width: 52, textAlign: 'center', paddingRight: 0 }]}>R</Text>
                                <Text style={[s.th, { width: 52, textAlign: 'center', paddingRight: 0 }]}>W</Text>
                                <Text style={[s.th, { width: 52, textAlign: 'center', paddingRight: 0 }]}>NB</Text>
                                <Text style={[s.th, { width: 52, textAlign: 'center', paddingRight: 0 }]}>WD</Text>
                                <Text style={[s.th, { width: 76, textAlign: 'center', paddingRight: 0 }]}>ECO</Text>
                              </View>
                              {bowlers.map((bw: any, bwi: number) => (
                                <View key={`bw-${bwi}`} style={[s.tdRow, bwi % 2 === 1 && s.tdRowAlt, bwi === bowlers.length - 1 && { borderBottomWidth: 0 }]}>
                                  <Text style={[s.tdBold, { flex: 1.5, minWidth: 0, flexShrink: 1 }]} numberOfLines={2}>{bw.name || 'Bowler'}</Text>
                                  <Text style={[s.td, { width: 56, textAlign: 'center', paddingRight: 0 }]}>{bw.overs ?? '0.0'}</Text>
                                  <Text style={[s.td, { width: 52, textAlign: 'center', paddingRight: 0 }]}>{bw.maidens ?? 0}</Text>
                                  <Text style={[s.td, { width: 52, textAlign: 'center', paddingRight: 0 }]}>{bw.runs ?? 0}</Text>
                                  <Text style={[s.tdBold, { width: 52, textAlign: 'center', paddingRight: 0, color: '#0e184e' }]}>{bw.wickets ?? 0}</Text>
                                  <Text style={[s.td, { width: 52, textAlign: 'center', paddingRight: 0 }]}>{bw.noBalls ?? 0}</Text>
                                  <Text style={[s.td, { width: 52, textAlign: 'center', paddingRight: 0 }]}>{bw.wides ?? 0}</Text>
                                  <Text style={[s.td, { width: 76, textAlign: 'center', paddingRight: 0 }]}>
                                    {typeof bw.economy === 'number' ? bw.economy.toFixed(2) : (bw.economy ?? '0.00')}
                                  </Text>
                                </View>
                              ))}
                            </View>
                          </ScrollView>

                          {fowList.length > 0 && (
                            <View style={{ padding: 10, backgroundColor: '#f8fafc', borderTopWidth: 1, borderTopColor: '#e2e8f0' }}>
                              <Text style={{ fontSize: 11.5, color: '#334155' }}>
                                <Text style={{ fontWeight: '800' }}>Fall of Wickets: </Text>
                                {fowList.map((f: any, fi: number) =>
                                  typeof f === 'string'
                                    ? f
                                    : `${f.score ?? '-'}-${f.wicket ?? fi + 1} (${f.batter || 'Batter'}, ${f.over || '-'} ov)`
                                ).join(' • ')}
                              </Text>
                            </View>
                          )}
                        </View>
                      );
                    })
                  ) : (
                    <Text style={s.emptyText}>
                      No ball-by-ball innings scorecard recorded yet. Score Summary: {scorecardMatchRow?.score_a || '—'} | {scorecardMatchRow?.score_b || '—'}
                    </Text>
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 14,
    overflow: 'hidden'
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 14
  },
  title: { fontSize: 17, fontWeight: '900', color: '#0e184e' },
  subtitle: { fontSize: 12, color: '#64748b', marginTop: 3 },
  printBtn: {
    backgroundColor: '#0e184e',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8
  },
  printBtnText: { color: '#ffffff', fontSize: 12.5, fontWeight: '800' },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10
  },
  periodGroup: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 8,
    padding: 3,
    gap: 4
  },
  periodBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 6 },
  periodBtnActive: { backgroundColor: '#0e184e' },
  periodBtnText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  periodBtnTextActive: { color: '#ffffff' },
  dateControlWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  dateInput: {
    height: 36,
    minWidth: 130,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a'
  },
  generateBtn: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8
  },
  generateBtnText: { color: '#0f172a', fontSize: 12.5, fontWeight: '800' },
  infoBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14
  },
  infoText: { color: '#475569', fontSize: 12.5, fontWeight: '700' },
  loadingBox: { padding: 32, alignItems: 'center' },
  loadingText: { marginTop: 10, fontSize: 12.5, color: '#64748b', fontWeight: '600' },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14
  },
  kpiCard: {
    flex: 1,
    minWidth: 140,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderLeftWidth: 4,
    padding: 12
  },
  kpiLabel: { fontSize: 10, fontWeight: '800', color: '#64748b', letterSpacing: 0.4 },
  kpiValue: { fontSize: 22, fontWeight: '900', color: '#0e184e', marginTop: 4 },
  sectionTitle: { fontSize: 14.5, fontWeight: '800', color: '#0e184e', marginBottom: 10 },
  emptyText: { fontSize: 12.5, color: '#64748b', paddingVertical: 12 },
  thRow: {
    flexDirection: 'row',
    backgroundColor: '#0e184e',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8
  },
  th: { color: '#ffffff', fontSize: 12, fontWeight: '800', paddingRight: 10 },
  tdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderBottomWidth: 1.5,
    borderBottomColor: '#cbd5e1',
    backgroundColor: '#ffffff'
  },
  tdRowAlt: { backgroundColor: '#f8fafc' },
  td: { fontSize: 12.5, lineHeight: 18, color: '#334155', paddingRight: 10 },
  tdBold: { fontSize: 12.5, lineHeight: 18, fontWeight: '700', color: '#0f172a', paddingRight: 10 },
  tdSub: { fontSize: 11.5, lineHeight: 16, color: '#64748b', marginTop: 2 },
  printModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  printModalSheet: {
    width: '100%',
    maxWidth: 980,
    height: '90%',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#cbd5e1'
  },
  printModalToolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0e184e',
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexWrap: 'wrap',
    gap: 10
  },
  printModalToolbarTitle: { color: '#ffffff', fontSize: 15, fontWeight: '800' },
  printModalToolbarSub: { color: '#cbd5e1', fontSize: 11.5, marginTop: 2 },
  printActionBtn: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8
  },
  printActionBtnText: { color: '#0f172a', fontSize: 12.5, fontWeight: '800' },
  printCloseBtn: {
    backgroundColor: '#334155',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8
  },
  printCloseBtnText: { color: '#ffffff', fontSize: 12.5, fontWeight: '700' },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: '#0e184e',
    paddingBottom: 14,
    flexWrap: 'wrap',
    gap: 12
  },
  sheetCrest: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#0e184e',
    justifyContent: 'center',
    alignItems: 'center'
  },
  sheetCrestText: { color: '#f59e0b', fontWeight: '900', fontSize: 14 },
  sheetOrgTitle: { fontSize: 15.5, fontWeight: '900', color: '#0e184e' },
  sheetOrgSub: { fontSize: 11.5, color: '#475569', marginTop: 2 },
  sheetPeriodBadge: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fcd34d',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999
  },
  sheetPeriodBadgeText: { fontSize: 10.5, fontWeight: '800', color: '#92400e' },
  sheetFooter: {
    marginTop: 20,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#cbd5e1',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    gap: 12
  },
  scorecardRowBtn: {
    backgroundColor: '#0e184e',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    minWidth: 104,
    alignItems: 'center',
    justifyContent: 'center'
  },
  scorecardRowBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '700'
  }
});
