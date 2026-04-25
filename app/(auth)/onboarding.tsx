/**
 * Swipeable onboarding flow.
 *
 * - 4 slides; horizontal paged FlatList for swipes (with native scroll
 *   driving the animated dots so they slide between positions in real
 *   time as the user drags).
 * - Skip button is pinned top-right; Next / Get Started in the bottom
 *   action bar.
 * - On completion (Skip OR Get Started on the last slide) we persist a
 *   flag in AsyncStorage so subsequent launches go straight to (auth).
 *   The root layout reads this flag at startup.
 */

import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Animated,
  useWindowDimensions,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';

export const ONBOARDING_KEY = '@dakakeen/onboarding_completed';

type Slide = {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  bg: [string, string];
};

const SLIDES: Slide[] = [
  {
    id: '1',
    emoji: '🏪',
    title: 'Discover Sudanese Businesses',
    subtitle:
      'Find authentic Sudanese shops, restaurants, groceries, fashion & more across Europe, USA, and Canada.',
    bg: [colors.primaryDark, colors.primary],
  },
  {
    id: '2',
    emoji: '🗺️',
    title: 'Find Shops Near You',
    subtitle:
      'Browse businesses on the map, see distance, and find what you need in your city.',
    bg: ['#1D4ED8', '#2563EB'],
  },
  {
    id: '3',
    emoji: '💬',
    title: 'Connect Directly',
    subtitle:
      'Contact business owners via WhatsApp, call, or email — no middlemen, just community.',
    bg: ['#047857', '#059669'],
  },
  {
    id: '4',
    emoji: '🏢',
    title: 'List Your Business',
    subtitle:
      'Are you a Sudanese business owner? Create a free profile and reach thousands of customers.',
    bg: ['#92400E', '#B45309'],
  },
];

const AnimatedFlatList = Animated.createAnimatedComponent(FlatList<Slide>);

export default function OnboardingScreen() {
  const { width: W } = useWindowDimensions();
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList<Slide>>(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  const finishOnboarding = async () => {
    try {
      await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
      console.log('[onboarding] saved completion flag → /(auth)/login');
    } catch (err) {
      // Non-fatal — worst case we re-show onboarding next launch.
      console.warn('[onboarding] failed to persist completion flag:', err);
    }
    router.replace('/(auth)/login');
  };

  const goNext = () => {
    if (activeIndex < SLIDES.length - 1) {
      const nextIdx = activeIndex + 1;
      flatListRef.current?.scrollToIndex({ index: nextIdx, animated: true });
      setActiveIndex(nextIdx);
    } else {
      finishOnboarding();
    }
  };

  const skip = () => finishOnboarding();

  const isLast = activeIndex === SLIDES.length - 1;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />

      <AnimatedFlatList
        ref={flatListRef as any}
        data={SLIDES}
        keyExtractor={(item: Slide) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        getItemLayout={(_, index) => ({ length: W, offset: W * index, index })}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { x: scrollX } } }],
          { useNativeDriver: false },
        )}
        scrollEventThrottle={16}
        onMomentumScrollEnd={e => {
          setActiveIndex(Math.round(e.nativeEvent.contentOffset.x / W));
        }}
        renderItem={({ item }: { item: Slide }) => (
          <LinearGradient colors={item.bg} style={[styles.slide, { width: W }]}>
            <SafeAreaView style={styles.slideContent} edges={['top']}>
              <View style={styles.slideTop}>
                {/* Soft outer glow + inner card so the emoji feels like a
                    crafted hero image, not just an icon. */}
                <View style={styles.heroOuter}>
                  <View style={styles.heroCard}>
                    <Text style={styles.emoji}>{item.emoji}</Text>
                  </View>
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

      {/* Top-right Skip — hidden on the last slide */}
      <SafeAreaView style={styles.topBar} edges={['top']} pointerEvents="box-none">
        {!isLast && (
          <TouchableOpacity onPress={skip} style={styles.skipTop} activeOpacity={0.7}>
            <Text style={styles.skipTopText}>Skip</Text>
            <Ionicons name="arrow-forward" size={14} color={colors.white} />
          </TouchableOpacity>
        )}
      </SafeAreaView>

      {/* Bottom controls — animated dots + Next / Get Started */}
      <SafeAreaView style={styles.controls} edges={['bottom']}>
        <View style={styles.dots}>
          {SLIDES.map((_, i) => {
            const inputRange = [(i - 1) * W, i * W, (i + 1) * W];
            // Active dot stretches from 8 → 28 px and fully opaque.
            const dotWidth = scrollX.interpolate({
              inputRange,
              outputRange: [8, 28, 8],
              extrapolate: 'clamp',
            });
            const dotOpacity = scrollX.interpolate({
              inputRange,
              outputRange: [0.35, 1, 0.35],
              extrapolate: 'clamp',
            });
            return (
              <Animated.View
                key={i}
                style={[
                  styles.dot,
                  { width: dotWidth, opacity: dotOpacity },
                ]}
              />
            );
          })}
        </View>

        <TouchableOpacity onPress={goNext} style={styles.nextBtn} activeOpacity={0.88}>
          <Text style={styles.nextText}>
            {isLast ? 'Get Started' : 'Next'}
          </Text>
          <Ionicons
            name={isLast ? 'rocket' : 'arrow-forward'}
            size={18}
            color={colors.white}
          />
        </TouchableOpacity>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.primaryDark },
  slide: { flex: 1 },
  slideContent: { flex: 1, justifyContent: 'space-between', paddingTop: 60 },

  slideTop: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  heroOuter: {
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.lg,
  },
  emoji: { fontSize: 80 },

  slideBottom: {
    backgroundColor: 'rgba(0,0,0,0.22)',
    padding: spacing.xxxl,
    gap: spacing.lg,
    borderTopLeftRadius: borderRadius.xxl,
    borderTopRightRadius: borderRadius.xxl,
    paddingBottom: 160,
  },
  appLogo: { alignItems: 'center', gap: 2 },
  appLogoText: { fontSize: 28, fontWeight: '900', color: colors.white, letterSpacing: 1 },
  appLogoSubText: { fontSize: 13, color: 'rgba(255,255,255,0.7)', fontWeight: '500', letterSpacing: 3 },
  title: { ...typography.h2, color: colors.white, textAlign: 'center' },
  subtitle: { ...typography.bodyLarge, color: 'rgba(255,255,255,0.85)', textAlign: 'center', lineHeight: 26 },

  // Top-right Skip pill
  topBar: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    alignItems: 'flex-end',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xs,
  },
  skipTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(0,0,0,0.28)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  skipTopText: { fontSize: 13, fontWeight: '700', color: colors.white, letterSpacing: 0.3 },

  // Bottom controls — frosted card with rounded top
  controls: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(255,255,255,0.97)',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    borderTopLeftRadius: borderRadius.xxl,
    borderTopRightRadius: borderRadius.xxl,
    gap: spacing.xl,
    ...shadows.lg,
  },

  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.sm, height: 12 },
  dot: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },

  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: 14,
    borderRadius: borderRadius.full,
    backgroundColor: colors.primary,
    ...shadows.md,
  },
  nextText: { fontSize: 16, fontWeight: '700', color: colors.white, letterSpacing: 0.3 },
});
