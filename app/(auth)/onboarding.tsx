import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Dimensions,
  TouchableOpacity,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { colors, spacing, borderRadius, typography } from '../../src/constants/theme';

const { width: W, height: H } = Dimensions.get('window');

const SLIDES = [
  {
    id: '1',
    emoji: '🏪',
    title: 'Discover Sudanese Businesses',
    subtitle: 'Find authentic Sudanese shops, restaurants, groceries, fashion & more across Europe, USA, and Canada.',
    bg: [colors.primaryDark, colors.primary] as [string, string],
  },
  {
    id: '2',
    emoji: '🗺️',
    title: 'Find Shops Near You',
    subtitle: 'Browse businesses on the map, see distance, and find what you need in your city.',
    bg: ['#1D4ED8', '#2563EB'] as [string, string],
  },
  {
    id: '3',
    emoji: '💬',
    title: 'Connect Directly',
    subtitle: 'Contact business owners via WhatsApp, call, or email — no middlemen, just community.',
    bg: ['#047857', '#059669'] as [string, string],
  },
  {
    id: '4',
    emoji: '🏢',
    title: 'List Your Business',
    subtitle: 'Are you a Sudanese business owner? Create a free profile and reach thousands of customers.',
    bg: ['#92400E', '#B45309'] as [string, string],
  },
];

export default function OnboardingScreen() {
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);

  const goNext = () => {
    if (activeIndex < SLIDES.length - 1) {
      flatListRef.current?.scrollToIndex({ index: activeIndex + 1, animated: true });
      setActiveIndex(i => i + 1);
    } else {
      router.replace('/(auth)/login');
    }
  };

  const skip = () => router.replace('/(auth)/login');

  return (
    <View style={styles.root}>
      <FlatList
        ref={flatListRef}
        data={SLIDES}
        keyExtractor={item => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={e => {
          setActiveIndex(Math.round(e.nativeEvent.contentOffset.x / W));
        }}
        renderItem={({ item }) => (
          <LinearGradient colors={item.bg} style={styles.slide}>
            <SafeAreaView style={styles.slideContent}>
              <View style={styles.slideTop}>
                <View style={styles.emojiContainer}>
                  <Text style={styles.emoji}>{item.emoji}</Text>
                </View>
              </View>
              <View style={styles.slideBottom}>
                <View style={styles.appLogo}>
                  <Text style={styles.appLogoText}>دكاكين</Text>
                  <Text style={styles.appLogoSubText}>Dakakeen</Text>
                </View>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.subtitle}>{item.subtitle}</Text>
              </View>
            </SafeAreaView>
          </LinearGradient>
        )}
      />

      {/* Controls */}
      <SafeAreaView style={styles.controls} edges={['bottom']}>
        {/* Dots */}
        <View style={styles.dots}>
          {SLIDES.map((_, i) => (
            <View
              key={i}
              style={[styles.dot, i === activeIndex && styles.dotActive]}
            />
          ))}
        </View>

        {/* Buttons */}
        <View style={styles.buttons}>
          <TouchableOpacity onPress={skip} style={styles.skipBtn}>
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={goNext} style={styles.nextBtn}>
            <Text style={styles.nextText}>
              {activeIndex === SLIDES.length - 1 ? 'Get Started' : 'Next'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.primaryDark },
  slide: { width: W, height: H },
  slideContent: { flex: 1, justifyContent: 'space-between' },
  slideTop: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emojiContainer: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 80 },
  slideBottom: {
    backgroundColor: 'rgba(0,0,0,0.2)',
    padding: spacing.xxxl,
    gap: spacing.lg,
    borderTopLeftRadius: borderRadius.xxl,
    borderTopRightRadius: borderRadius.xxl,
    paddingBottom: 120,
  },
  appLogo: { alignItems: 'center', gap: 2 },
  appLogoText: { fontSize: 28, fontWeight: '900', color: colors.white, letterSpacing: 1 },
  appLogoSubText: { fontSize: 13, color: 'rgba(255,255,255,0.7)', fontWeight: '500', letterSpacing: 3 },
  title: { ...typography.h2, color: colors.white, textAlign: 'center' },
  subtitle: { ...typography.bodyLarge, color: 'rgba(255,255,255,0.85)', textAlign: 'center', lineHeight: 26 },
  controls: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    borderTopLeftRadius: borderRadius.xxl,
    borderTopRightRadius: borderRadius.xxl,
    gap: spacing.xl,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotActive: { width: 24, backgroundColor: colors.primary },
  buttons: { flexDirection: 'row', gap: spacing.md },
  skipBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: borderRadius.full,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  skipText: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
  nextBtn: {
    flex: 2,
    paddingVertical: 14,
    borderRadius: borderRadius.full,
    alignItems: 'center',
    backgroundColor: colors.primary,
  },
  nextText: { fontSize: 15, fontWeight: '700', color: colors.white },
});
