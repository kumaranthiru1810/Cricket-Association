/**
 * src/utils/motion.ts
 * Shared Motion System for CFVD Public Portal.
 * - Easing: cubic-bezier(0.22, 1, 0.36, 1)
 * - Animates ONLY transform and opacity (<= 600ms)
 * - Web scroll reveal via IntersectionObserver (no scroll listeners)
 * - Respects prefers-reduced-motion
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { PORTAL_COLORS } from '../theme/portalTheme';

export const MOTION_EASE_CUBIC = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const MOTION_EASING_RN = Easing.bezier(0.22, 1, 0.36, 1);

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((val) => {
        if (mounted && val) setReduced(true);
      })
      .catch(() => {});

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onChange = (e: MediaQueryListEvent) => {
        if (mounted) setReduced(e.matches);
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      return () => {
        mounted = false;
        if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      };
    }
    return () => {
      mounted = false;
    };
  }, []);

  return reduced;
}

export interface UseRevealOptions {
  delay?: number;
  duration?: number;
  distance?: number;
  immediate?: boolean;
}

/**
 * Shared reveal hook:
 * - On web, observes element once via IntersectionObserver (no scroll listeners).
 * - On native, animates smoothly on mount using RN Animated.
 */
export function useReveal(options: UseRevealOptions = {}) {
  const { delay = 0, duration = 480, distance = 24, immediate = false } = options;
  const reducedMotion = useReducedMotion();
  const clampedDuration = Math.min(600, Math.max(120, duration));

  const [visible, setVisible] = useState<boolean>(() => reducedMotion || immediate);
  const nodeRef = useRef<any>(null);

  const opacity = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const translateY = useRef(new Animated.Value(reducedMotion ? 0 : distance)).current;

  useEffect(() => {
    if (reducedMotion) {
      setVisible(true);
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }

    if (immediate) {
      setVisible(true);
      return;
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'IntersectionObserver' in window) {
      const el = nodeRef.current;
      if (!el) {
        setVisible(true);
        return;
      }
      const domNode = el._nativeTag || el;
      if (!(domNode instanceof Element)) {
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
        { threshold: 0.06, rootMargin: '0px 0px -24px 0px' }
      );

      observer.observe(domNode);
      return () => observer.disconnect();
    }

    setVisible(true);
  }, [reducedMotion, immediate, opacity, translateY]);

  useEffect(() => {
    if (!visible) return;
    if (reducedMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: clampedDuration,
        delay,
        easing: MOTION_EASING_RN,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: clampedDuration,
        delay,
        easing: MOTION_EASING_RN,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [visible, reducedMotion, clampedDuration, delay, opacity, translateY]);

  const animatedStyle: any = Platform.OS === 'web'
    ? {
        opacity: visible ? 1 : 0,
        transform: [{ translateY: visible ? 0 : distance }],
        transitionProperty: 'opacity, transform',
        transitionDuration: reducedMotion ? '0ms' : `${clampedDuration}ms`,
        transitionDelay: reducedMotion ? '0ms' : `${delay}ms`,
        transitionTimingFunction: MOTION_EASE_CUBIC,
      }
    : {
        opacity,
        transform: [{ translateY }],
      };

  return { ref: nodeRef, visible, animatedStyle, reducedMotion };
}

export interface RevealProps extends UseRevealOptions {
  children: React.ReactNode;
  style?: ViewStyle | ViewStyle[];
  staggerIndex?: number;
  staggerMs?: number;
  maxStaggerItems?: number;
}

export const Reveal: React.FC<RevealProps> = ({
  children,
  style,
  delay = 0,
  duration = 480,
  distance = 24,
  immediate = false,
  staggerIndex = 0,
  staggerMs = 70,
  maxStaggerItems = 8,
}) => {
  const cappedIndex = Math.min(Math.max(0, staggerIndex), Math.max(0, maxStaggerItems - 1));
  const totalDelay = delay + cappedIndex * staggerMs;
  const { ref, animatedStyle } = useReveal({
    delay: totalDelay,
    duration,
    distance,
    immediate,
  });

  if (Platform.OS === 'web') {
    return (
      <View ref={ref} style={[style, animatedStyle]}>
        {children}
      </View>
    );
  }

  return (
    <Animated.View ref={ref} style={[style, animatedStyle]}>
      {children}
    </Animated.View>
  );
};

/**
 * Word-by-word hero headline reveal (translateY 16px -> 0, 60ms stagger, 450ms)
 */
export const HeroWordReveal: React.FC<{
  text: string;
  style?: TextStyle | TextStyle[];
  wordStaggerMs?: number;
  duration?: number;
}> = ({ text, style, wordStaggerMs = 60, duration = 450 }) => {
  const reducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(reducedMotion);
  const words = text.trim().split(/\s+/);

  useEffect(() => {
    if (reducedMotion) {
      setMounted(true);
      return;
    }
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, [reducedMotion]);

  if (Platform.OS !== 'web' || reducedMotion) {
    return <Text style={style}>{text}</Text>;
  }

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' }}>
      {words.map((word, idx) => (
        <View
          key={`${word}-${idx}`}
          style={{
            marginRight: 8,
            opacity: mounted ? 1 : 0,
            transform: [{ translateY: mounted ? 0 : 16 }],
            transitionProperty: 'opacity, transform',
            transitionDuration: `${duration}ms`,
            transitionDelay: `${idx * wordStaggerMs}ms`,
            transitionTimingFunction: MOTION_EASE_CUBIC,
          } as any}
        >
          <Text style={style}>{word}</Text>
        </View>
      ))}
    </View>
  );
};

/**
 * Count-up number hook (once, 900ms, only when visible and real value > 0)
 */
export function useCountUp(target: number | null, active: boolean, duration = 900): number | null {
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = useState<number | null>(target);
  const hasRun = useRef(false);

  useEffect(() => {
    if (target === null || target === undefined || !Number.isFinite(target)) {
      setDisplay(null);
      return;
    }
    if (reducedMotion || !active || hasRun.current || target <= 0) {
      setDisplay(target);
      return;
    }

    hasRun.current = true;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      // easeOutCubic approximation for smooth tabular count-up
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, active, duration, reducedMotion]);

  return display;
}

/**
 * Yellow/white shimmer skeleton reserving exact height while data loads (zero CLS)
 */
export const ShimmerSkeleton: React.FC<{
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
}> = ({ height, borderRadius = 10, style }) => {
  const reducedMotion = useReducedMotion();

  return (
    <View
      style={[
        {
          height,
          borderRadius,
          backgroundColor: PORTAL_COLORS.accentSoft,
          borderWidth: 1,
          borderColor: PORTAL_COLORS.border,
          overflow: 'hidden',
          position: 'relative',
        },
        style,
      ]}
    >
      {!reducedMotion && Platform.OS === 'web' && (
        <View
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            backgroundImage:
              'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.75) 50%, rgba(255,255,255,0) 100%)',
            animation: 'cfvdShimmer 1.4s ease-in-out infinite',
          } as any}
        />
      )}
    </View>
  );
};
