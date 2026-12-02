import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import VideoPreloader from '../components/common/VideoPreloader';
import CricketPreloader from '../components/common/CricketPreloader';

export default function PreloaderPreviewRoute() {
  const [activeMode, setActiveMode] = useState<'cricket' | 'intro' | null>('cricket');

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.kicker}>PRELOADER PREVIEW</Text>
        <Text style={styles.title}>CFVD Preloader &amp; Intro Video</Text>
        <Text style={styles.subtitle}>
          Preview the Cricket Preloader (shown on refresh) or the muted First-Load Intro Video.
        </Text>

        <View style={styles.btnGroup}>
          <TouchableOpacity
            style={styles.primaryBtn}
            activeOpacity={0.8}
            onPress={() => setActiveMode('cricket')}
          >
            <Ionicons name="play-circle-outline" size={18} color="#040a1b" />
            <Text style={styles.primaryBtnText}>Play Cricket Preloader</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryBtn}
            activeOpacity={0.8}
            onPress={() => setActiveMode('intro')}
          >
            <Ionicons name="film-outline" size={18} color="#f5c43d" />
            <Text style={styles.secondaryBtnText}>Play First-Load Intro Video (Muted)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.backBtn}
            activeOpacity={0.8}
            onPress={() => router.replace('/')}
          >
            <Ionicons name="arrow-back" size={16} color="#cbd5e1" />
            <Text style={styles.backBtnText}>Back to Home</Text>
          </TouchableOpacity>
        </View>
      </View>

      {activeMode === 'cricket' && (
        <CricketPreloader
          visible={true}
          fullscreen={true}
          loop={false}
          onComplete={() => setActiveMode(null)}
        />
      )}

      {activeMode === 'intro' && (
        <VideoPreloader
          mode="intro"
          muted={true}
          onComplete={() => setActiveMode(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#020612',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },
  card: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#0b1224',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.35)',
    padding: 24,
    gap: 12,
    alignItems: 'center'
  },
  kicker: {
    color: '#f5c43d',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5
  },
  title: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center'
  },
  subtitle: {
    color: '#94a3b8',
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 8
  },
  btnGroup: {
    width: '100%',
    gap: 10
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#f5c43d',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10
  },
  primaryBtnText: {
    color: '#040a1b',
    fontSize: 14,
    fontWeight: '800'
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(212, 175, 55, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.45)',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10
  },
  secondaryBtnText: {
    color: '#f5c43d',
    fontSize: 14,
    fontWeight: '800'
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    marginTop: 4
  },
  backBtnText: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '700'
  }
});
