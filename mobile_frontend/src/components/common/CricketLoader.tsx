import React from 'react';
import CricketPreloader from './CricketPreloader';

export interface CricketLoaderProps {
  /** Fill entire viewport / parent screen (default true) */
  fullScreen?: boolean;
  /** Optional custom subtitle override */
  subtitle?: string;
}

/**
 * Delegates all CricketLoader instances across the app to CricketPreloader
 * so every loading state displays the unified Clean Bowled preloader until loaded.
 */
export default function CricketLoader({ fullScreen = true }: CricketLoaderProps) {
  return <CricketPreloader visible={true} fullscreen={fullScreen} loop={true} />;
}
