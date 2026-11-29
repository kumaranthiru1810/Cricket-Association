import React from 'react';
import { View, Text } from 'react-native';
import Svg, { Path, Circle, Line, Polygon, Rect, G, Defs, Pattern, Text as SvgText } from 'react-native-svg';
import { OVERVIEW_COLORS, OVERVIEW_FONTS, EstimatedRange } from './overviewTheme';

interface SparklineProps {
  data: number[];
  label: string;
}

export const SparklineChart = React.memo(function SparklineChart({ data, label }: SparklineProps) {
  if (!Array.isArray(data) || data.length < 2) return null;
  const w = 96;
  const h = 26;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * (w - 6) + 3;
    const y = h - 4 - ((v - min) / span) * (h - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const d = `M ${pts.join(' L ')}`;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ flex: 1, maxWidth: 84, minWidth: 36, height: h }}
    >
      <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
        <Path d={d} fill="none" stroke={OVERVIEW_COLORS.accent} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
});

interface GaugeProps {
  rating: number | null;
  range: EstimatedRange | null;
  confidence?: string;
  matchesCount?: number;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy - r * Math.sin(rad) };
}

function describeArc(cx: number, cy: number, r: number, startVal: number, endVal: number) {
  // 0 -> 180 deg (left), 10 -> 0 deg (right)
  const startAngle = 180 - (startVal / 10) * 180;
  const endAngle = 180 - (endVal / 10) * 180;
  const p1 = polarToCartesian(cx, cy, r, startAngle);
  const p2 = polarToCartesian(cx, cy, r, endAngle);
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

export const CareerSemicircleGauge = React.memo(function CareerSemicircleGauge({ rating, range }: GaugeProps) {
  const cx = 120;
  const cy = 112;
  const r = 82;
  const hasScore = rating !== null && rating !== undefined && Number.isFinite(Number(rating));
  const clamped = hasScore ? Math.max(0, Math.min(10, Number(rating))) : 0;
  const markerAngle = 180 - (clamped / 10) * 180;
  const markerPt = polarToCartesian(cx, cy, r, markerAngle);

  const label = hasScore
    ? `Career rating ${clamped.toFixed(1)} out of 10${range ? `, estimated range ${range.low.toFixed(1)} to ${range.high.toFixed(1)}` : ''}`
    : 'Career rating empty gauge, no completed matches yet';

  return (
    <View style={{ alignItems: 'center' }} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={240} height={134} viewBox="0 0 240 134">
        {/* Track */}
        <Path d={describeArc(cx, cy, r, 0, 10)} fill="none" stroke={OVERVIEW_COLORS.trackMuted} strokeWidth={16} strokeLinecap="butt" />

        {/* Ticks 1..9 */}
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((tick) => {
          const ang = 180 - (tick / 10) * 180;
          const inner = polarToCartesian(cx, cy, r - 12, ang);
          const outer = polarToCartesian(cx, cy, r - 6, ang);
          const lbl = polarToCartesian(cx, cy, r + 17, ang);
          return (
            <G key={tick}>
              <Line x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} stroke="#CFC8B4" strokeWidth={1.2} />
              {hasScore && (
                <SvgText
                  x={lbl.x}
                  y={lbl.y + 3}
                  fontSize={9}
                  fill={OVERVIEW_COLORS.grey}
                  textAnchor="middle"
                >
                  {tick === 5 ? '' : String(tick)}
                </SvgText>
              )}
            </G>
          );
        })}

        {/* Estimated Range Band (only when n >= 2) */}
        {hasScore && range && range.high > range.low && (
          <Path
            d={describeArc(cx, cy, r, range.low, range.high)}
            fill="none"
            stroke={OVERVIEW_COLORS.accent}
            strokeOpacity={0.32}
            strokeWidth={18}
            strokeLinecap="butt"
          />
        )}

        {/* Active Marker */}
        {hasScore && (
          <G>
            <Circle cx={markerPt.x} cy={markerPt.y} r={9} fill={OVERVIEW_COLORS.ink} />
            <Circle cx={markerPt.x} cy={markerPt.y} r={4} fill={OVERVIEW_COLORS.accent} />
          </G>
        )}

        {/* Center Value */}
        <SvgText
          x={cx}
          y={cy - 12}
          fontSize={hasScore ? 34 : 26}
          fontWeight="700"
          fill={hasScore ? OVERVIEW_COLORS.ink : '#C7C1B0'}
          textAnchor="middle"
        >
          {hasScore ? clamped.toFixed(1) : '— —'}
        </SvgText>
      </Svg>
      {hasScore && range && (
        <Text style={{ fontSize: 11, color: OVERVIEW_COLORS.grey, marginTop: -12, fontFamily: OVERVIEW_FONTS.body }}>
          estimated range {range.low.toFixed(1)} to {range.high.toFixed(1)}
        </Text>
      )}
    </View>
  );
});

interface TrendProps {
  points: Array<{ label: string; value: number }>;
  districtAvg: number | null;
}

export const RatingTrendLineChart = React.memo(function RatingTrendLineChart({ points, districtAvg }: TrendProps) {
  if (!points || points.length < 2) return null;
  const w = 320;
  const h = 165;
  const padL = 26;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const coords = points.map((p, i) => {
    const x = padL + (i / (points.length - 1)) * plotW;
    const y = padT + (1 - Math.max(0, Math.min(10, p.value)) / 10) * plotH;
    return { x, y, ...p };
  });

  const linePath = `M ${coords.map((c) => `${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' L ')}`;
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${padT + plotH} L ${coords[0].x.toFixed(1)} ${padT + plotH} Z`;
  const distY = districtAvg !== null && Number.isFinite(districtAvg)
    ? padT + (1 - Math.max(0, Math.min(10, districtAvg)) / 10) * plotH
    : null;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Rating per match line chart across ${points.length} matches`}>
      <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`}>
        {[0, 2, 4, 6, 8, 10].map((tick) => {
          const y = padT + (1 - tick / 10) * plotH;
          return (
            <G key={tick}>
              <Line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#EFECE1" strokeWidth={1} />
              <SvgText x={padL - 6} y={y + 3} fontSize={9} fill={OVERVIEW_COLORS.grey} textAnchor="end">
                {tick}
              </SvgText>
            </G>
          );
        })}

        <Path d={areaPath} fill={OVERVIEW_COLORS.accent} fillOpacity={0.14} />

        {distY !== null && (
          <G>
            <Line x1={padL} y1={distY} x2={w - padR} y2={distY} stroke={OVERVIEW_COLORS.ink} strokeWidth={1.2} strokeDasharray="4,3" />
            <SvgText x={w - padR - 2} y={distY - 4} fontSize={9} fill={OVERVIEW_COLORS.ink} textAnchor="end">
              district average {Number(districtAvg).toFixed(1)}
            </SvgText>
          </G>
        )}

        <Path d={linePath} fill="none" stroke={OVERVIEW_COLORS.accent} strokeWidth={2.2} strokeLinejoin="round" />

        {coords.map((c, idx) => (
          <Circle key={idx} cx={c.x} cy={c.y} r={3.5} fill="#FFFFFF" stroke={OVERVIEW_COLORS.ink} strokeWidth={1.6} />
        ))}

        <SvgText x={coords[0].x} y={h - 6} fontSize={9} fill={OVERVIEW_COLORS.grey} textAnchor="start">
          {coords[0].label}
        </SvgText>
        {coords.length >= 3 && (
          <SvgText x={coords[Math.floor(coords.length / 2)].x} y={h - 6} fontSize={9} fill={OVERVIEW_COLORS.grey} textAnchor="middle">
            {coords[Math.floor(coords.length / 2)].label}
          </SvgText>
        )}
        <SvgText x={coords[coords.length - 1].x} y={h - 6} fontSize={9} fill={OVERVIEW_COLORS.grey} textAnchor="end">
          {coords[coords.length - 1].label}
        </SvgText>
      </Svg>
    </View>
  );
});

interface RadarProps {
  player: { batting: number | null; bowling: number | null; fielding: number | null; impact: number | null };
  district: { batting: number | null; bowling: number | null; fielding: number | null; impact: number | null } | null;
}

export const SkillRadarChart = React.memo(function SkillRadarChart({ player, district }: RadarProps) {
  const size = 210;
  const cx = size / 2;
  const cy = size / 2;
  const r = 70;

  const axes = [
    { key: 'batting', label: 'Batting', dx: 0, dy: -1, lx: cx, ly: cy - r - 12, anchor: 'middle' as const },
    { key: 'bowling', label: 'Bowling', dx: 1, dy: 0, lx: cx + r + 8, ly: cy + 3, anchor: 'start' as const },
    { key: 'fielding', label: 'Fielding', dx: 0, dy: 1, lx: cx, ly: cy + r + 16, anchor: 'middle' as const },
    { key: 'impact', label: 'Impact', dx: -1, dy: 0, lx: cx - r - 8, ly: cy + 3, anchor: 'end' as const },
  ];

  const polyPoints = (vals: Record<string, number | null>) =>
    axes
      .map((a) => {
        const v = Math.max(0, Math.min(10, Number(vals[a.key] || 0)));
        const px = cx + a.dx * r * (v / 10);
        const py = cy + a.dy * r * (v / 10);
        return `${px.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(' ');

  const hasDistrict = Boolean(
    district &&
      (district.batting !== null || district.bowling !== null || district.fielding !== null || district.impact !== null)
  );

  return (
    <View
      style={{ alignItems: 'center' }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Skill radar chart: Batting ${player.batting ?? 'N/A'}, Bowling ${player.bowling ?? 'N/A'}, Fielding ${player.fielding ?? 'N/A'}, Impact ${player.impact ?? 'N/A'}`}
    >
      <Svg width={size + 50} height={size} viewBox={`-25 0 ${size + 50} ${size}`}>
        {[0.25, 0.5, 0.75, 1.0].map((lvl) => (
          <Polygon
            key={lvl}
            points={axes.map((a) => `${(cx + a.dx * r * lvl).toFixed(1)},${(cy + a.dy * r * lvl).toFixed(1)}`).join(' ')}
            fill="none"
            stroke="#EFECE1"
            strokeWidth={1}
          />
        ))}
        <Line x1={cx} y1={cy - r} x2={cx} y2={cy + r} stroke="#EFECE1" strokeWidth={1} />
        <Line x1={cx - r} y1={cy} x2={cx + r} y2={cy} stroke="#EFECE1" strokeWidth={1} />

        <Polygon
          points={polyPoints(player)}
          fill={OVERVIEW_COLORS.accent}
          fillOpacity={0.28}
          stroke={OVERVIEW_COLORS.accent}
          strokeWidth={2}
        />

        {hasDistrict && district && (
          <Polygon
            points={polyPoints(district)}
            fill="none"
            stroke={OVERVIEW_COLORS.ink}
            strokeWidth={1.3}
            strokeDasharray="4,3"
          />
        )}

        {axes.map((a) => (
          <SvgText key={a.key} x={a.lx} y={a.ly} fontSize={10} fontWeight="600" fill={OVERVIEW_COLORS.ink} textAnchor={a.anchor}>
            {a.label}
          </SvgText>
        ))}
      </Svg>
    </View>
  );
});

interface BuiltBarProps {
  contributions: {
    batting: number;
    bowling: number;
    impact: number;
    fielding_bonus: number;
    synergy: number;
    clamp_adjustment: number;
  };
  shrinkageAdjustment: number | null;
  coverage: number;
  contribCount: number;
  totalMatches: number;
}

export const RatingBuiltStackedBar = React.memo(function RatingBuiltStackedBar({
  contributions,
  shrinkageAdjustment,
  coverage,
  contribCount,
  totalMatches,
}: BuiltBarProps) {
  const bonuses = Math.max(0, Number((contributions.fielding_bonus + contributions.synergy + contributions.clamp_adjustment).toFixed(2)));
  const shrink = Number(shrinkageAdjustment || 0);
  const showShrink = Math.abs(shrink) >= 0.1;

  const segments = [
    { key: 'batting', label: 'Batting', value: Math.max(0, contributions.batting), color: '#F5B800', hatched: false },
    { key: 'bowling', label: 'Bowling', value: Math.max(0, contributions.bowling), color: '#F9CF58', hatched: false },
    { key: 'impact', label: 'Impact', value: Math.max(0, contributions.impact), color: '#FCE7A2', hatched: false },
    { key: 'bonuses', label: 'Bonuses', value: bonuses, color: '#171717', hatched: false },
    ...(showShrink
      ? [{ key: 'shrink', label: 'Early-rating adjustment', value: Math.abs(shrink), rawValue: shrink, color: '#8A6400', hatched: true }]
      : []),
  ].filter((s) => s.value > 0);

  const w = 300;
  const h = 18;
  let cursorX = 0;

  return (
    <View style={{ gap: 8 }}>
      <View accessible accessibilityRole="image" accessibilityLabel="How career rating is built stacked bar">
        <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`}>
          <Defs>
            <Pattern id="diagHatch" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
              <Line x1="0" y1="0" x2="0" y2="6" stroke="#8A6400" strokeWidth={2} />
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} rx={5} fill={OVERVIEW_COLORS.trackMuted} />
          {segments.map((seg) => {
            const segW = Math.min(w - cursorX, (seg.value / 10) * w);
            const x = cursorX;
            cursorX += segW;
            if (segW <= 0) return null;
            return seg.hatched ? (
              <G key={seg.key}>
                <Rect x={x} y={1} width={Math.max(2, segW - 1)} height={h - 2} rx={3} fill="url(#diagHatch)" stroke="#8A6400" strokeWidth={1.2} />
              </G>
            ) : (
              <Rect key={seg.key} x={x} y={0} width={segW} height={h} fill={seg.color} />
            );
          })}
        </Svg>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {segments.map((seg: any) => (
          <View key={seg.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View
              style={{
                width: 9,
                height: 9,
                borderRadius: 2,
                backgroundColor: seg.hatched ? 'transparent' : seg.color,
                borderWidth: seg.hatched ? 1.2 : 0,
                borderColor: seg.color,
              }}
            />
            <Text style={{ fontSize: 11, color: OVERVIEW_COLORS.grey, fontFamily: OVERVIEW_FONTS.body }}>
              {seg.label}{' '}
              <Text style={{ fontWeight: '700', color: OVERVIEW_COLORS.ink, fontVariant: ['tabular-nums'] }}>
                {seg.rawValue !== undefined ? (seg.rawValue > 0 ? `+${seg.rawValue.toFixed(1)}` : seg.rawValue.toFixed(1)) : seg.value.toFixed(1)}
              </Text>
            </Text>
          </View>
        ))}
      </View>

      {coverage < 1 && totalMatches > 0 && (
        <Text style={{ fontSize: 10.5, color: OVERVIEW_COLORS.grey, fontFamily: OVERVIEW_FONTS.body }}>
          Based on {contribCount} of {totalMatches} matches
        </Text>
      )}
    </View>
  );
});

