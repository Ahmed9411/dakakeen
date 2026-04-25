import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  Share,
  Modal,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { useAuth } from '../../src/contexts/AuthContext';
import { useLanguage, LANGUAGES, type Language } from '../../src/contexts/LanguageContext';
import { Badge } from '../../src/components/ui/Badge';
import { supabase, isSupabaseConfigured } from '../../src/lib/supabase';
import type { Business } from '../../src/types';

interface MenuItem {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  badge?: string;
  destructive?: boolean;
  comingSoon?: boolean;
}

interface ProfileStats {
  savedShops: number;
  savedProducts: number;
  reviews: number;
}

// ─── Modals ──────────────────────────────────────────────────────────────────

function AboutModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={modal.root} edges={['top', 'bottom']}>
        <View style={modal.header}>
          <Text style={modal.title}>About Dakakeen</Text>
          <TouchableOpacity onPress={onClose} style={modal.closeBtn}>
            <Ionicons name="close" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={modal.body} showsVerticalScrollIndicator={false}>
          <View style={modal.logoRow}>
            <Text style={modal.logoEmoji}>🏪</Text>
            <Text style={modal.logoAr}>دكاكين</Text>
          </View>
          <Text style={modal.version}>Version 1.0.0</Text>

          <View style={modal.section}>
            <Text style={modal.sectionTitle}>Our Mission</Text>
            <Text style={modal.sectionBody}>
              Dakakeen connects Sudanese businesses with the diaspora community across Europe
              and North America — making it easy to discover, support, and stay connected to
              Sudanese culture wherever you are.
            </Text>
          </View>

          <View style={modal.section}>
            <Text style={modal.sectionTitle}>What We Offer</Text>
            {[
              '🏪  Discover Sudanese shops near you',
              '🛍️  Browse & save products',
              '⭐  Leave reviews and ratings',
              '📍  Location-aware business search',
              '🤝  Connect via WhatsApp directly',
            ].map(line => (
              <Text key={line} style={modal.bullet}>{line}</Text>
            ))}
          </View>

          <View style={modal.section}>
            <Text style={modal.sectionTitle}>Contact</Text>
            <TouchableOpacity
              style={modal.contactRow}
              onPress={() => Linking.openURL('mailto:hello@dakakeen.app')}
            >
              <Ionicons name="mail-outline" size={18} color={colors.primary} />
              <Text style={modal.contactText}>hello@dakakeen.app</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={modal.contactRow}
              onPress={() => Linking.openURL('https://dakakeen.app')}
            >
              <Ionicons name="globe-outline" size={18} color={colors.primary} />
              <Text style={modal.contactText}>dakakeen.app</Text>
            </TouchableOpacity>
          </View>

          <Text style={modal.footer}>Made with ❤️ for the Sudanese diaspora</Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function HelpModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const faqs = [
    {
      q: 'How do I list my business?',
      a: 'Sign up as a Business Owner, then go to My Business → Create Shop. Your listing will be reviewed within 24 hours.',
    },
    {
      q: 'Is Dakakeen free to use?',
      a: 'Browsing is always free. Business owners have a free tier with basic listings. Premium plans for featured placement are coming soon.',
    },
    {
      q: 'How do I edit my profile?',
      a: 'Go to Profile → Settings → Edit Profile to update your name and phone number.',
    },
    {
      q: 'Can I use the app without an account?',
      a: 'Yes — tap "Browse without account" on the login screen to explore in guest mode.',
    },
    {
      q: 'How do I report an issue?',
      a: 'Use the Report button on any business or product page, or email us at support@dakakeen.app.',
    },
  ];

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={modal.root} edges={['top', 'bottom']}>
        <View style={modal.header}>
          <Text style={modal.title}>Help & Support</Text>
          <TouchableOpacity onPress={onClose} style={modal.closeBtn}>
            <Ionicons name="close" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={modal.body} showsVerticalScrollIndicator={false}>
          <TouchableOpacity
            style={modal.contactRow}
            onPress={() => Linking.openURL('mailto:support@dakakeen.app')}
          >
            <Ionicons name="mail-outline" size={18} color={colors.primary} />
            <Text style={modal.contactText}>support@dakakeen.app</Text>
          </TouchableOpacity>

          <Text style={[modal.sectionTitle, { marginTop: spacing.xl }]}>FAQ</Text>
          {faqs.map(faq => (
            <View key={faq.q} style={modal.faqCard}>
              <Text style={modal.faqQ}>{faq.q}</Text>
              <Text style={modal.faqA}>{faq.a}</Text>
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

// ─── Language Modal ───────────────────────────────────────────────────────────

function LanguageModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { language, setLanguage } = useLanguage();
  const [saving, setSaving] = useState<LangCode | null>(null);

  const handleSelect = async (lang: Language) => {
    if (lang.code === language.code) { onClose(); return; }
    setSaving(lang.code);
    await setLanguage(lang);
    setSaving(null);
    onClose();
    if (lang.rtl !== (language.rtl)) {
      Alert.alert(
        lang.code === 'ar' ? 'تم تغيير اللغة' : 'Language Changed',
        lang.code === 'ar'
          ? 'سيتم تطبيق اتجاه النص العربي عند إعادة تشغيل التطبيق.'
          : 'Arabic RTL layout will apply after restarting the app.',
      );
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={modal.root} edges={['top', 'bottom']}>
        <View style={modal.header}>
          <Text style={modal.title}>Language · اللغة · Langue</Text>
          <TouchableOpacity onPress={onClose} style={modal.closeBtn}>
            <Ionicons name="close" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <View style={langModal.body}>
          <Text style={langModal.hint}>
            Select your preferred language. Arabic requires an app restart for right-to-left layout.
          </Text>

          {LANGUAGES.map(lang => {
            const active = lang.code === language.code;
            const isLoading = saving === lang.code;
            return (
              <TouchableOpacity
                key={lang.code}
                style={[langModal.row, active && langModal.rowActive]}
                onPress={() => handleSelect(lang)}
                activeOpacity={0.75}
                disabled={saving !== null}
              >
                <Text style={langModal.flag}>{lang.flag}</Text>
                <View style={langModal.labels}>
                  <Text style={[langModal.name, active && langModal.nameActive]}>
                    {lang.name}
                  </Text>
                  <Text style={langModal.nameEn}>{lang.nameEn}</Text>
                </View>
                {isLoading ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : active ? (
                  <View style={langModal.checkCircle}>
                    <Ionicons name="checkmark" size={16} color={colors.white} />
                  </View>
                ) : (
                  <View style={langModal.emptyCircle} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

type LangCode = 'en' | 'ar' | 'fr';

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function ProfileScreen() {
  const { profile, role, isDemoMode, signOut, setDemoRole, user, isAdmin } = useAuth();
  const { language, t } = useLanguage();

  const [aboutVisible, setAboutVisible] = useState(false);
  const [helpVisible, setHelpVisible] = useState(false);
  const [langVisible, setLangVisible] = useState(false);
  const [stats, setStats] = useState<ProfileStats>({ savedShops: 0, savedProducts: 0, reviews: 0 });
  const [statsLoading, setStatsLoading] = useState(true);
  const [myBusiness, setMyBusiness] = useState<Business | null | undefined>(undefined); // undefined = loading
  const [unreadMessages, setUnreadMessages] = useState(0);

  // Load business so we know whether to route to dashboard or create
  useEffect(() => {
    if (!user) { setMyBusiness(null); return; }
    supabase
      .from('businesses')
      .select('*')
      .eq('owner_id', user.id)
      .maybeSingle()
      .then(({ data }) => setMyBusiness(data as Business | null));
  }, [user?.id]);

  // ── Stats: real, per-user counts from Supabase ──────────────────────────────
  // Rules:
  //   1. New users always start at 0/0/0. No hardcoded placeholders.
  //   2. Counts are scoped by user_id = auth.uid(); the favorites/reviews
  //      RLS policies further enforce this on the server.
  //   3. Realtime subscriptions on favorites + reviews refresh the counts
  //      whenever the current user saves/unsaves or posts/deletes a review.
  useEffect(() => {
    const uid = user?.id;

    // Signed-out (or demo with no session) → zeros, not fake data.
    if (!uid || !isSupabaseConfigured) {
      setStats({ savedShops: 0, savedProducts: 0, reviews: 0 });
      setStatsLoading(false);
      return;
    }

    let cancelled = false;

    async function loadStats() {
      setStatsLoading(true);

      const [shopsRes, productsRes, reviewsRes] = await Promise.all([
        supabase
          .from('favorites')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', uid)
          .not('business_id', 'is', null),
        supabase
          .from('favorites')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', uid)
          .not('product_id', 'is', null),
        supabase
          .from('reviews')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', uid),
      ]);

      if (cancelled) return;

      setStats({
        savedShops: shopsRes.count ?? 0,
        savedProducts: productsRes.count ?? 0,
        reviews: reviewsRes.count ?? 0,
      });
      setStatsLoading(false);
    }

    loadStats();

    // Realtime: re-fetch on any insert/update/delete tied to this user.
    // The filter is server-side so we don't receive other users' events.
    const favSub = supabase
      .channel(`profile-stats-favorites-${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'favorites', filter: `user_id=eq.${uid}` },
        () => loadStats(),
      )
      .subscribe();

    const reviewSub = supabase
      .channel(`profile-stats-reviews-${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reviews', filter: `user_id=eq.${uid}` },
        () => loadStats(),
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(favSub);
      supabase.removeChannel(reviewSub);
    };
  }, [user?.id]);

  // ── Unread messages — sum unread counts across the user's conversations ────
  // The conversations row caches per-side unread counters maintained by a DB
  // trigger, so the inbox badge is one tiny query. Realtime sub re-runs the
  // sum whenever any conversation row changes (RLS limits delivery to rows
  // the user participates in).
  useEffect(() => {
    const uid = user?.id;
    if (!uid || !isSupabaseConfigured) {
      setUnreadMessages(0);
      return;
    }

    let cancelled = false;
    const recompute = async () => {
      const { data } = await supabase
        .from('conversations')
        .select('buyer_id, seller_id, buyer_unread_count, seller_unread_count');
      if (cancelled || !data) return;
      const total = data.reduce((sum: number, c: any) => {
        return sum + (c.buyer_id === uid ? c.buyer_unread_count : c.seller_unread_count);
      }, 0);
      setUnreadMessages(total);
    };
    recompute();

    const channel = supabase
      .channel(`profile-unread-${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversations' },
        () => recompute(),
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  const inviteBusiness = () => {
    Share.share({
      title: 'Join Dakakeen',
      message: `Hey! I'm on Dakakeen — the app connecting Sudanese businesses with customers in Europe & North America.\n\nList your shop and reach thousands of Sudanese diaspora customers!\n\nSign up at dakakeen.app/join?ref=${profile?.id ?? ''}`,
    });
  };

  const comingSoon = (label: string) => {
    Alert.alert('Coming Soon', `${label} will be available in the next update.`);
  };

  const customerMenuItems: MenuItem[] = [
    {
      icon: 'chatbubbles-outline',
      label: 'Messages',
      badge: unreadMessages > 0 ? (unreadMessages > 99 ? '99+' : String(unreadMessages)) : undefined,
      onPress: () => router.push('/messages'),
    },
    { icon: 'heart-outline', label: t('myFavorites'), onPress: () => router.push('/(tabs)/favorites') },
    { icon: 'time-outline', label: t('recentViews'), onPress: () => comingSoon(t('recentViews')) },
    { icon: 'notifications-outline', label: t('notifications'), onPress: () => comingSoon(t('notifications')) },
    { icon: 'language-outline', label: t('language'), badge: language.flag + ' ' + language.nameEn, onPress: () => setLangVisible(true) },
  ];

  // A user "has a store" if either their role is business_owner OR we fetched a business record for them.
  // myBusiness === undefined means still loading — use role as fallback in that case.
  const hasStore = myBusiness != null || role === 'business_owner';

  const openStore = () => {
    if (myBusiness) {
      router.push('/business/dashboard');
    } else {
      router.push('/business/create');
    }
  };

  const businessMenuItems: MenuItem[] = hasStore
    ? [
        { icon: 'storefront-outline', label: t('myBusiness'), onPress: () => router.push('/business/dashboard') },
        { icon: 'add-circle-outline', label: t('addProduct'), onPress: () => router.push('/business/add-product') },
        { icon: 'bar-chart-outline', label: t('analytics'), onPress: () => comingSoon(t('analytics')) },
        { icon: 'people-outline', label: t('inviteBusiness'), onPress: inviteBusiness },
        { icon: 'gift-outline', label: 'Free Plan', badge: '✓ Free', onPress: () =>
            Alert.alert('Free Plan', 'Dakakeen is completely free for all businesses. No fees, no commissions.') },
      ]
    : [
        { icon: 'storefront-outline', label: 'Open Your Store', badge: 'Free', onPress: openStore },
        { icon: 'people-outline', label: t('inviteBusiness'), onPress: inviteBusiness },
      ];

  const generalMenuItems: MenuItem[] = [
    { icon: 'person-outline', label: t('editProfile'), onPress: () => router.push('/profile/edit') },
    { icon: 'shield-checkmark-outline', label: t('privacySecurity'), onPress: () => comingSoon(t('privacySecurity')) },
    { icon: 'help-circle-outline', label: t('helpSupport'), onPress: () => setHelpVisible(true) },
    { icon: 'information-circle-outline', label: t('aboutDakakeen'), onPress: () => setAboutVisible(true) },
    { icon: 'log-out-outline', label: t('signOut'), onPress: handleSignOut, destructive: true },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Profile header */}
        <LinearGradient
          colors={[colors.primaryDark, colors.primary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.profileHeader}
        >
          <TouchableOpacity
            style={styles.avatarWrapper}
            onPress={() => router.push('/profile/edit')}
            activeOpacity={0.85}
          >
            {profile?.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitials}>
                  {profile?.full_name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() ?? 'U'}
                </Text>
              </View>
            )}
            <View style={styles.avatarEdit}>
              <Ionicons name="camera" size={14} color={colors.white} />
            </View>
          </TouchableOpacity>
          <Text style={styles.profileName}>{profile?.full_name ?? 'Guest User'}</Text>
          <Text style={styles.profileEmail}>{profile?.email ?? ''}</Text>
          <View style={styles.profileBadges}>
            <Badge
              label={role === 'business_owner' ? '🏪 Business Owner' : role === 'admin' ? '👑 Admin' : '👤 Customer'}
              variant={role === 'business_owner' ? 'warning' : role === 'admin' ? 'error' : 'neutral'}
            />
            {isDemoMode && <Badge label="Demo Mode" variant="info" />}
          </View>
        </LinearGradient>

        {/* Demo role switcher */}
        {isDemoMode && (
          <View style={styles.demoSection}>
            <Text style={styles.demoTitle}>Switch Demo Role</Text>
            <View style={styles.demoRoles}>
              {(['customer', 'business_owner', 'admin'] as const).map(r => (
                <TouchableOpacity
                  key={r}
                  style={[styles.demoRoleBtn, role === r && styles.demoRoleBtnActive]}
                  onPress={() => setDemoRole(r)}
                >
                  <Text style={[styles.demoRoleText, role === r && styles.demoRoleTextActive]}>
                    {r === 'business_owner' ? 'Business' : r.charAt(0).toUpperCase() + r.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Stats */}
        <View style={styles.stats}>
          {[
            { value: stats.savedShops, label: t('savedShops'), icon: '🏪' },
            { value: stats.savedProducts, label: t('savedItems'), icon: '🛍️' },
            { value: stats.reviews, label: t('reviews'), icon: '⭐' },
          ].map(stat => (
            <View key={stat.label} style={styles.stat}>
              <Text style={styles.statEmoji}>{stat.icon}</Text>
              {statsLoading ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Text style={styles.statValue}>{stat.value}</Text>
              )}
              <Text style={styles.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>

        {/* Store section — show whenever the user actually owns a shop
            (admin or not). Non-admins also see it when they don't yet
            own one, so the "Open Your Store" CTA is reachable. Admins
            without a shop don't see the CTA — they're not the target. */}
        {(hasStore || !isAdmin) && (
          <MenuSection
            title={hasStore ? t('myBusiness') : '🏪 My Store'}
            items={businessMenuItems}
          />
        )}

        {/* Admin section — only rendered when both DB role='admin' and the
            email is on the client allowlist. The actual /admin route also
            re-checks both. */}
        {isAdmin && (
          <MenuSection
            title="Admin"
            items={[
              { icon: 'shield-outline', label: 'Admin Dashboard', onPress: () => router.push('/admin') },
            ]}
          />
        )}

        {/* Customer section */}
        <MenuSection title={t('myAccount')} items={customerMenuItems} />
        <MenuSection title={t('settings')} items={generalMenuItems} />

        {/* App version */}
        <Text style={styles.version}>Dakakeen v1.0.0 · Made with ❤️ for the Sudanese diaspora</Text>
        <View style={{ height: 40 }} />
      </ScrollView>

      <AboutModal visible={aboutVisible} onClose={() => setAboutVisible(false)} />
      <HelpModal visible={helpVisible} onClose={() => setHelpVisible(false)} />
      <LanguageModal visible={langVisible} onClose={() => setLangVisible(false)} />
    </SafeAreaView>
  );
}

function MenuSection({ title, items }: { title: string; items: MenuItem[] }) {
  return (
    <View style={menuStyles.section}>
      <Text style={menuStyles.sectionTitle}>{title}</Text>
      <View style={menuStyles.card}>
        {items.map((item, i) => (
          <React.Fragment key={item.label}>
            <TouchableOpacity style={menuStyles.item} onPress={item.onPress} activeOpacity={0.7}>
              <View style={[menuStyles.iconBox, item.destructive && menuStyles.iconBoxDanger]}>
                <Ionicons
                  name={item.icon}
                  size={18}
                  color={item.destructive ? colors.error : colors.primary}
                />
              </View>
              <Text style={[menuStyles.label, item.destructive && menuStyles.labelDanger]}>
                {item.label}
              </Text>
              {item.comingSoon && (
                <View style={menuStyles.soonBadge}>
                  <Text style={menuStyles.soonText}>Soon</Text>
                </View>
              )}
              {item.badge && (
                <View style={menuStyles.badge}>
                  <Text style={menuStyles.badgeText}>{item.badge}</Text>
                </View>
              )}
              <Ionicons name="chevron-forward" size={16} color={colors.border} />
            </TouchableOpacity>
            {i < items.length - 1 && <View style={menuStyles.divider} />}
          </React.Fragment>
        ))}
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  profileHeader: {
    alignItems: 'center',
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  avatarWrapper: { position: 'relative', marginBottom: spacing.xs },
  avatar: { width: 88, height: 88, borderRadius: 44, borderWidth: 3, borderColor: 'rgba(255,255,255,0.4)' },
  avatarPlaceholder: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { fontSize: 30, fontWeight: '700', color: colors.white },
  avatarEdit: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileName: { fontSize: 22, fontWeight: '800', color: colors.white },
  profileEmail: { fontSize: 13, color: 'rgba(255,255,255,0.75)' },
  profileBadges: { flexDirection: 'row', gap: spacing.sm },
  demoSection: {
    marginHorizontal: spacing.xl,
    marginTop: spacing.xl,
    backgroundColor: colors.infoLight,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  demoTitle: { fontSize: 13, fontWeight: '700', color: colors.info },
  demoRoles: { flexDirection: 'row', gap: spacing.sm },
  demoRoleBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  demoRoleBtnActive: { backgroundColor: colors.info, borderColor: colors.info },
  demoRoleText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  demoRoleTextActive: { color: colors.white },
  stats: {
    flexDirection: 'row',
    marginHorizontal: spacing.xl,
    marginTop: spacing.xl,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    ...shadows.sm,
  },
  stat: { flex: 1, alignItems: 'center', paddingVertical: spacing.lg, gap: 4 },
  statEmoji: { fontSize: 22 },
  statValue: { fontSize: 18, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 11, color: colors.textMuted, fontWeight: '500' },
  version: { textAlign: 'center', fontSize: 12, color: colors.textMuted, marginTop: spacing.xxl },
});

const menuStyles = StyleSheet.create({
  section: { marginHorizontal: spacing.xl, marginTop: spacing.xl, gap: spacing.sm },
  sectionTitle: { ...typography.label, color: colors.textMuted, paddingLeft: spacing.xs },
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    ...shadows.sm,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxDanger: { backgroundColor: colors.errorLight },
  label: { flex: 1, fontSize: 15, fontWeight: '500', color: colors.text },
  labelDanger: { color: colors.error },
  soonBadge: {
    backgroundColor: colors.accentLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.full,
  },
  soonText: { fontSize: 10, fontWeight: '700', color: colors.accent },
  badge: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  badgeText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  divider: { height: 1, backgroundColor: colors.borderLight, marginLeft: spacing.lg + 36 + spacing.md },
});

const modal = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  title: { ...typography.h3, color: colors.text },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: spacing.xl, gap: spacing.xl },
  logoRow: { alignItems: 'center', gap: spacing.sm },
  logoEmoji: { fontSize: 48 },
  logoAr: { fontSize: 28, fontWeight: '900', color: colors.primary, letterSpacing: 2 },
  version: { textAlign: 'center', fontSize: 13, color: colors.textMuted },
  section: { gap: spacing.sm },
  sectionTitle: { ...typography.h4, color: colors.text },
  sectionBody: { ...typography.body, color: colors.textSecondary, lineHeight: 22 },
  bullet: { fontSize: 14, color: colors.textSecondary, lineHeight: 26 },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.primaryLight,
    borderRadius: borderRadius.lg,
  },
  contactText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  footer: { textAlign: 'center', fontSize: 13, color: colors.textMuted },
  faqCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  faqQ: { fontSize: 14, fontWeight: '700', color: colors.text },
  faqA: { fontSize: 13, color: colors.textSecondary, lineHeight: 20 },
});

const langModal = StyleSheet.create({
  body: { padding: spacing.xl, gap: spacing.lg },
  hint: { fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: borderRadius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  flag: { fontSize: 36 },
  labels: { flex: 1, gap: 2 },
  name: { fontSize: 18, fontWeight: '700', color: colors.text },
  nameActive: { color: colors.primary },
  nameEn: { fontSize: 12, color: colors.textMuted, fontWeight: '500' },
  checkCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.border,
  },
});
