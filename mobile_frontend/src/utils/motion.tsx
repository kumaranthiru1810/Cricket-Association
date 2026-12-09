import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  View,
  Text,
  ViewStyle,
  TextStyle,
  StyleProp,
  AccessibilityInfo,
} from 'react-native';
import { PORTAL_COLORS } from '../theme/portalTheme';

export const MOTION_EASING_CSS = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const MOTION_EASING_NATIVE = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Injects Space Grotesk & Inter fonts (display=swap) and minimal CSS keyframes once on web.
 */
export function usePortalWebStyles(): void {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;

    if (!document.getElementById('cfvd-google-fonts')) {
      const link = document.createElement('link');
      link.id = 'cfvd-google-fonts';
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap';
      document.head.appendChild(link);
    }

    if (!document.getElementById('cfvd-tamil-font')) {
      const tamilLink = document.createElement('link');
      tamilLink.id = 'cfvd-tamil-font';
      tamilLink.rel = 'stylesheet';
      tamilLink.href =
        'https://fonts.googleapis.com/css2?family=Noto+Sans+Tamil:wght@500;600;700;800&display=swap';
      document.head.appendChild(tamilLink);
    }

    if (!document.getElementById('cfvd-ticker-marquee-style')) {
      const tickerStyle = document.createElement('style');
      tickerStyle.id = 'cfvd-ticker-marquee-style';
      tickerStyle.textContent = `
        @keyframes cfvdTickerMarquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-50%); }
        }
        .cfvd-ticker-track {
          display: flex !important;
          flex-direction: row !important;
          align-items: center !important;
          width: max-content !important;
          animation: cfvdTickerMarquee 42s linear infinite;
          will-change: transform;
        }
        .cfvd-ticker-track.cfvd-ticker-paused {
          animation-play-state: paused !important;
        }
      `;
      document.head.appendChild(tickerStyle);
    }

    if (!document.getElementById('cfvd-motion-keyframes')) {
      const style = document.createElement('style');
      style.id = 'cfvd-motion-keyframes';
      style.textContent = `
        @keyframes cfvdShimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        @keyframes cfvdLivePulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.42; }
        }
        @keyframes cfvdTickerMarquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-50%); }
        }
        .cfvd-shimmer-bar {
          position: relative;
          overflow: hidden;
          background-color: #FEF7DF;
        }
        .cfvd-shimmer-bar::after {
          content: "";
          position: absolute;
          inset: 0;
          background: linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.75) 50%, rgba(255,255,255,0) 100%);
          animation: cfvdShimmer 1.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .cfvd-live-pulse {
          animation: cfvdLivePulse 1.6s ease-in-out infinite;
        }
        .cfvd-ticker-track {
          display: flex;
          flex-direction: row;
          align-items: center;
          width: max-content;
          animation: cfvdTickerMarquee 42s linear infinite;
          will-change: transform;
        }
        .cfvd-ticker-track.cfvd-ticker-paused {
          animation-play-state: paused;
        }
        .cfvd-focus-ring:focus-visible {
          outline: 2px solid #8A6400 !important;
          outline-offset: 2px !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .cfvd-shimmer-bar::after,
          .cfvd-live-pulse,
          .cfvd-ticker-track {
            animation: none !important;
          }
        }
      `;
      document.head.appendChild(style);
    }
  }, []);
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then((val) => {
        if (val) setReduced(true);
      })
      .catch(() => {});

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
      if (mq.addEventListener) {
        mq.addEventListener('change', handler);
        return () => mq.removeEventListener('change', handler);
      }
    }
  }, []);

  return reduced;
}

export interface UseRevealOptions {
  delay?: number;
  distance?: number;
  duration?: number;
  immediate?: boolean;
}

/**
 * Shared scroll/mount reveal hook.
 * Uses IntersectionObserver once per element on web (zero scroll listeners) and Animated on native.
 * Animates ONLY transform and opacity (<= 600ms).
 */
export function useReveal(options: UseRevealOptions = {}) {
  const { delay = 0, distance = 24, duration = 450, immediate = false } = options;
  const clampedDuration = Math.min(600, Math.max(150, duration));
  const reducedMotion = useReducedMotion();

  const [visible, setVisible] = useState<boolean>(immediate || reducedMotion);
  const nodeRef = useRef<any>(null);
  const animOpacity = useRef(new Animated.Value(immediate || reducedMotion ? 1 : 0)).current;
  const animY = useRef(new Animated.Value(immediate || reducedMotion ? 0 : distance)).current;

  useEffect(() => {
    if (reducedMotion || immediate) {
      setVisible(true);
      animOpacity.setValue(1);
      animY.setValue(0);
      return;
    }

    if (Platform.OS === 'web' && typeof IntersectionObserver !== 'undefined') {
      const el = nodeRef.current;
      if (!el || typeof el.getBoundingClientRect !== 'function') {
        setVisible(true);
        return;
      }
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              setVisible(true);
              observer.disconnect();
              break;
            }
          }
        },
        { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
      );
      observer.observe(el);
      return () => observer.disconnect();
    } else {
      setVisible(true);
    }
  }, [reducedMotion, immediate, animOpacity, animY]);

  useEffect(() => {
    if (Platform.OS === 'web' || !visible || reducedMotion) return;
    Animated.parallel([
      Animated.timing(animOpacity, {
        toValue: 1,
        duration: clampedDuration,
        delay,
        easing: MOTION_EASING_NATIVE,
        useNativeDriver: true,
      }),
      Animated.timing(animY, {
        toValue: 0,
        duration: clampedDuration,
        delay,
        easing: MOTION_EASING_NATIVE,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, reducedMotion, delay, clampedDuration, animOpacity, animY]);

  const webStyle: any =
    Platform.OS === 'web'
      ? reducedMotion
        ? { opacity: 1 }
        : {
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0px)' : `translateY(${distance}px)`,
            transitionProperty: 'opacity, transform',
            transitionDuration: `${clampedDuration}ms`,
            transitionDelay: `${delay}ms`,
            transitionTimingFunction: MOTION_EASING_CSS,
            willChange: visible ? 'auto' : 'opacity, transform',
          }
      : {
          opacity: animOpacity,
          transform: [{ translateY: animY }],
        };

  return { ref: nodeRef, visible, webStyle, reducedMotion };
}

export const Reveal: React.FC<{
  children: React.ReactNode;
  delay?: number;
  distance?: number;
  duration?: number;
  immediate?: boolean;
  style?: StyleProp<ViewStyle>;
}> = ({ children, delay = 0, distance = 24, duration = 450, immediate = false, style }) => {
  const { ref, webStyle } = useReveal({ delay, distance, duration, immediate });
  const Container: any = Platform.OS === 'web' ? View : Animated.View;
  return (
    <Container ref={ref} style={[style, webStyle]}>
      {children}
    </Container>
  );
};

/**
 * Hero word-by-word reveal (translateY 16px -> 0, 60ms stagger, 450ms).
 * Renders immediately on mount (no blank screen).
 */
export const HeroWordReveal: React.FC<{
  lines: Array<{ text: string; highlight?: boolean }>;
  textStyle?: StyleProp<TextStyle>;
  highlightStyle?: StyleProp<TextStyle>;
}> = ({ lines, textStyle, highlightStyle }) => {
  const reducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(Platform.OS !== 'web');

  useEffect(() => {
    if (Platform.OS === 'web') {
      const id = requestAnimationFrame(() => setMounted(true));
      return () => cancelAnimationFrame(id);
    }
  }, []);

  let wordIndex = 0;

  return (
    <View style={{ flexDirection: 'column', gap: 2 }}>
      {lines.map((line, lIdx) => {
        const words = line.text.trim().split(/\s+/);
        return (
          <View key={lIdx} style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 }}>
            {words.map((word, wIdx) => {
              const delay = wordIndex * 60;
              wordIndex += 1;
              const styleObj: any =
                Platform.OS === 'web' && !reducedMotion
                  ? {
                      opacity: mounted ? 1 : 0.01,
                      transform: mounted ? 'translateY(0px)' : 'translateY(16px)',
                      transitionProperty: 'opacity, transform',
                      transitionDuration: '450ms',
                      transitionDelay: `${delay}ms`,
                      transitionTimingFunction: MOTION_EASING_CSS,
                    }
                  : {};
              return (
                <Text
                  key={`${lIdx}-${wIdx}`}
                  style={[textStyle, line.highlight && highlightStyle, styleObj]}
                >
                  {word}
                </Text>
              );
            })}
          </View>
        );
      })}
    </View>
  );
};

/**
 * Count-up number hook for headline stats (once, 900ms, visible + real data only).
 */
export function useCountUp(
  target: number | null | undefined,
  active: boolean,
  reducedMotion: boolean,
  duration = 900
): number | null {
  const valid = typeof target === 'number' && Number.isFinite(target);
  const [val, setVal] = useState<number | null>(valid ? (reducedMotion ? target! : 0) : null);
  const hasAnimated = useRef(false);

  useEffect(() => {
    if (!valid) {
      setVal(null);
      return;
    }
    if (reducedMotion) {
      setVal(target!);
      hasAnimated.current = true;
      return;
    }
    if (!active || hasAnimated.current) return;

    hasAnimated.current = true;
    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let rafId: number;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(eased * target!));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setVal(target!);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [valid, target, active, reducedMotion, duration]);

  return val;
}

/**
 * Yellow/White shimmer skeleton reserving final height to prevent CLS.
 */
export const ShimmerSkeleton: React.FC<{
  height: number;
  width?: number | `${number}%`;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}> = ({ height, width = '100%', borderRadius = 10, style }) => {
  return (
    <View
      {...(Platform.OS === 'web' ? ({ className: 'cfvd-shimmer-bar' } as any) : {})}
      style={[
        {
          height,
          width,
          borderRadius,
          backgroundColor: PORTAL_COLORS.yellowSoft,
          borderWidth: 1,
          borderColor: PORTAL_COLORS.border,
        },
        style,
      ]}
    />
  );
};

/**
 * Left-to-right animated progress/form bar (scaleX 0 -> 1 once).
 */
export const AnimatedProgressBar: React.FC<{
  progress: number;
  color?: string;
  height?: number;
}> = ({ progress, color = PORTAL_COLORS.yellow, height = 6 }) => {
  const clamped = Math.max(0, Math.min(1, progress));
  const { ref, visible, reducedMotion } = useReveal({ distance: 0, duration: 480 });

  const webBarStyle: any =
    Platform.OS === 'web'
      ? {
          transform: visible || reducedMotion ? `scaleX(${clamped})` : 'scaleX(0)',
          transformOrigin: 'left center',
          transitionProperty: 'transform',
          transitionDuration: reducedMotion ? '0ms' : '520ms',
          transitionTimingFunction: MOTION_EASING_CSS,
        }
      : {
          width: `${Math.round(clamped * 100)}%`,
        };

  return (
    <View
      ref={ref}
      style={{
        width: '100%',
        height,
        borderRadius: height / 2,
        backgroundColor: PORTAL_COLORS.trackMuted,
        overflow: 'hidden',
      }}
    >
      <View
        style={[
          {
            width: '100%',
            height: '100%',
            borderRadius: height / 2,
            backgroundColor: color,
          },
          webBarStyle,
        ]}
      />
    </View>
  );
};
