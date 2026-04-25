import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { CATEGORIES, COUNTRIES } from '../../src/constants/categories';
import { Input } from '../../src/components/ui/Input';
import { Button } from '../../src/components/ui/Button';
import { createBusiness, uploadImage } from '../../src/services/api';
import { useAuth } from '../../src/contexts/AuthContext';
import { supabase } from '../../src/lib/supabase';


type Step = 1 | 2 | 3;

export default function CreateShopScreen() {
  const { user, isDemoMode, refreshProfile } = useAuth();
  const [step, setStep] = useState<Step>(1);
  const [loading, setLoading] = useState(false);
  const [checkingExisting, setCheckingExisting] = useState(false);

  // On mount: if the user already has a store, redirect to dashboard
  React.useEffect(() => {
    if (!user) return;
    setCheckingExisting(true);
    supabase
      .from('businesses')
      .select('id, is_approved')
      .eq('owner_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        setCheckingExisting(false);
        if (data) {
          Alert.alert(
            'Store already exists',
            data.is_approved
              ? 'You already have an active store. Go to your dashboard to manage it.'
              : 'Your store is pending admin approval. You will be notified when it goes live.',
            [{ text: 'Go to Dashboard', onPress: () => router.replace('/business/dashboard') }],
          );
        }
      });
  }, [user]);
  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [coverUri, setCoverUri] = useState<string | null>(null);

  // Step 1 - Basic info
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');

  // Step 2 - Contact & location
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');

  // Step 3 - Social & extras
  const [instagram, setInstagram] = useState('');
  const [facebook, setFacebook] = useState('');
  const [deliveryAvailable, setDeliveryAvailable] = useState(false);

  const pickImage = async (type: 'logo' | 'cover') => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images' as const,
      allowsEditing: true,
      aspect: type === 'logo' ? [1, 1] : [16, 9],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      if (type === 'logo') setLogoUri(result.assets[0].uri);
      else setCoverUri(result.assets[0].uri);
    }
  };

  const validateStep = (s: Step): boolean => {
    if (s === 1) {
      if (!shopName.trim()) { Alert.alert('Missing field', 'Please enter your shop name.'); return false; }
      if (!category) { Alert.alert('Missing field', 'Please select a business category.'); return false; }
      if (!description.trim()) { Alert.alert('Missing field', 'Please enter a description for your shop.'); return false; }
    }
    if (s === 2) {
      if (!country) { Alert.alert('Missing field', 'Please select your country.'); return false; }
      if (!city.trim()) { Alert.alert('Missing field', 'Please enter your city.'); return false; }
    }
    return true;
  };

  const handleContinue = () => {
    if (!validateStep(step)) return;
    setStep(s => (s + 1) as Step);
  };

  const handleSubmit = async () => {
    // Re-validate all steps in case something was cleared
    if (!validateStep(1) || !validateStep(2)) return;

    // In real (non-demo) mode we need a valid session.
    // Explicitly refresh so we always have a fresh access token.
    if (!isDemoMode) {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        Alert.alert(
          'Session Expired',
          'Your login session has expired. Please sign in again.',
          [{ text: 'Sign In', onPress: () => router.replace('/(auth)/login') }],
        );
        return;
      }
    }

    setLoading(true);

    // Upload images if provided
    const uid = user?.id ?? 'demo';
    let finalLogoUrl: string | undefined;
    let finalCoverUrl: string | undefined;
    if (logoUri) {
      const path = `${uid}/logo_${Date.now()}.jpg`;
      finalLogoUrl = (await uploadImage('business-logos', path, logoUri)) ?? undefined;
    }
    if (coverUri) {
      const path = `${uid}/cover_${Date.now()}.jpg`;
      finalCoverUrl = (await uploadImage('business-covers', path, coverUri)) ?? undefined;
    }

    // Geocode the address so the shop shows on the map. Falls back to
    // city + country when the full address can't be resolved. If both fail
    // the shop is still created (the map can re-geocode later), we just
    // log it so we can spot patterns of bad input.
    let latitude:  number | null = null;
    let longitude: number | null = null;
    const countryName = COUNTRIES.find(c => c.code === country)?.name ?? country;
    const candidates = [
      address ? `${address}, ${city}, ${countryName}` : null,
      `${city}, ${countryName}`,
      countryName,
    ].filter(Boolean) as string[];
    for (const q of candidates) {
      try {
        const hits = await Location.geocodeAsync(q);
        if (hits[0]) {
          latitude  = hits[0].latitude;
          longitude = hits[0].longitude;
          break;
        }
      } catch (e) {
        console.warn('[createShop] geocodeAsync failed for', q, e);
      }
    }
    if (latitude == null || longitude == null) {
      console.warn(
        `[createShop] no coordinates resolved for "${city}, ${countryName}". ` +
        'Shop will be created without lat/lng — the map will geocode on demand.',
      );
    }

    const { error } = await createBusiness(uid, {
      shopName,
      ownerName,
      category,
      description,
      phone,
      whatsapp,
      email,
      countryCode: country,
      city,
      address,
      deliveryAvailable,
      instagram,
      facebook,
      logoUrl: finalLogoUrl,
      coverUrl: finalCoverUrl,
      latitude,
      longitude,
    });

    setLoading(false);

    if (error) {
      const msg = (error as Error)?.message ?? '';
      if (msg.includes('already have a store')) {
        Alert.alert(
          'Store already exists',
          msg,
          [{ text: 'Go to Dashboard', onPress: () => router.replace('/business/dashboard') }],
        );
      } else if (msg.toLowerCase().includes('session') || msg.toLowerCase().includes('expired') || msg.toLowerCase().includes('sign in')) {
        Alert.alert(
          'Session Expired',
          'Your login session has expired. Please sign in again.',
          [{ text: 'Sign In', onPress: () => router.replace('/(auth)/login') }],
        );
      } else {
        Alert.alert('Submission Failed', msg || 'Failed to submit. Please try again.');
      }
      return;
    }

    // Refresh profile so role updates from 'customer' → 'business_owner' immediately
    await refreshProfile();

    Alert.alert(
      'Shop Submitted! 🎉',
      'Your business profile has been submitted for review. Our team will approve it within 24-48 hours. You can track its status in My Business.',
      [{ text: 'Go to Dashboard', onPress: () => router.replace('/business/dashboard') }],
    );
  };

  const steps = [
    { number: 1, label: 'Basic Info' },
    { number: 2, label: 'Location' },
    { number: 3, label: 'Photos' },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      {/* Progress */}
      <View style={styles.progress}>
        {steps.map((s, i) => (
          <React.Fragment key={s.number}>
            <View style={styles.stepItem}>
              <View style={[styles.stepCircle, step >= s.number && styles.stepCircleActive]}>
                {step > s.number ? (
                  <Ionicons name="checkmark" size={14} color={colors.white} />
                ) : (
                  <Text style={[styles.stepNumber, step >= s.number && styles.stepNumberActive]}>
                    {s.number}
                  </Text>
                )}
              </View>
              <Text style={[styles.stepLabel, step === s.number && styles.stepLabelActive]}>
                {s.label}
              </Text>
            </View>
            {i < steps.length - 1 && (
              <View style={[styles.stepLine, step > s.number && styles.stepLineActive]} />
            )}
          </React.Fragment>
        ))}
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {step === 1 && (
          <View style={styles.stepContent}>
            <Text style={styles.stepTitle}>Basic Information</Text>
            <Text style={styles.stepSubtitle}>Tell us about your business</Text>

            <Input label="Shop Name *" value={shopName} onChangeText={setShopName} placeholder="e.g. Barakah African Store" leftIcon="storefront-outline" />
            <Input label="Owner Name *" value={ownerName} onChangeText={setOwnerName} placeholder="Your full name" leftIcon="person-outline" />

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>BUSINESS CATEGORY *</Text>
              <View style={styles.categoryGrid}>
                {CATEGORIES.map(cat => (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.catChip, category === cat.id && styles.catChipActive]}
                    onPress={() => setCategory(cat.id)}
                  >
                    <Text style={styles.catChipIcon}>{cat.icon}</Text>
                    <Text style={[styles.catChipText, category === cat.id && styles.catChipTextActive]}>
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <Input
              label="Description *"
              value={description}
              onChangeText={setDescription}
              placeholder="Tell customers what you sell and what makes your shop special..."
              multiline
              numberOfLines={4}
              style={styles.textArea}
            />
          </View>
        )}

        {step === 2 && (
          <View style={styles.stepContent}>
            <Text style={styles.stepTitle}>Contact & Location</Text>
            <Text style={styles.stepSubtitle}>Help customers find and reach you</Text>

            <Input label="Phone Number" value={phone} onChangeText={setPhone} placeholder="+33612345678" keyboardType="phone-pad" leftIcon="call-outline" />
            <Input label="WhatsApp Number" value={whatsapp} onChangeText={setWhatsapp} placeholder="+33612345678" keyboardType="phone-pad" leftIcon="logo-whatsapp" />
            <Input label="Email" value={email} onChangeText={setEmail} placeholder="shop@example.com" keyboardType="email-address" autoCapitalize="none" leftIcon="mail-outline" />

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>COUNTRY *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.countryList}>
                {COUNTRIES.map(c => (
                  <TouchableOpacity
                    key={c.code}
                    style={[styles.countryChip, country === c.code && styles.countryChipActive]}
                    onPress={() => setCountry(c.code)}
                  >
                    <Text style={styles.countryFlag}>{c.flag}</Text>
                    <Text style={[styles.countryName, country === c.code && styles.countryNameActive]}>
                      {c.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <Input label="City *" value={city} onChangeText={setCity} placeholder="e.g. Paris" leftIcon="business-outline" />
            <Input label="Full Address" value={address} onChangeText={setAddress} placeholder="Street, district, postcode" leftIcon="location-outline" />

            <TouchableOpacity style={styles.deliveryToggle} onPress={() => setDeliveryAvailable(v => !v)}>
              <View style={styles.deliveryIcon}>
                <Ionicons name="bicycle-outline" size={20} color={deliveryAvailable ? colors.success : colors.textMuted} />
              </View>
              <View style={styles.deliveryText}>
                <Text style={styles.deliveryTitle}>Delivery Available</Text>
                <Text style={styles.deliverySubtitle}>Can you deliver to customers?</Text>
              </View>
              <View style={[styles.toggle, deliveryAvailable && styles.toggleActive]}>
                <View style={[styles.toggleKnob, deliveryAvailable && styles.toggleKnobActive]} />
              </View>
            </TouchableOpacity>
          </View>
        )}

        {step === 3 && (
          <View style={styles.stepContent}>
            <Text style={styles.stepTitle}>Photos & Social</Text>
            <Text style={styles.stepSubtitle}>Make your profile look great</Text>

            {/* Logo */}
            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>SHOP LOGO</Text>
              <TouchableOpacity style={styles.logoUpload} onPress={() => pickImage('logo')}>
                {logoUri ? (
                  <Image source={{ uri: logoUri }} style={styles.logoPreview} />
                ) : (
                  <>
                    <Ionicons name="camera-outline" size={28} color={colors.textMuted} />
                    <Text style={styles.uploadText}>Upload Logo</Text>
                    <Text style={styles.uploadHint}>Square image, min 200×200px</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* Cover */}
            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>COVER IMAGE</Text>
              <TouchableOpacity style={styles.coverUpload} onPress={() => pickImage('cover')}>
                {coverUri ? (
                  <Image source={{ uri: coverUri }} style={styles.coverPreview} />
                ) : (
                  <>
                    <Ionicons name="image-outline" size={28} color={colors.textMuted} />
                    <Text style={styles.uploadText}>Upload Cover Photo</Text>
                    <Text style={styles.uploadHint}>Landscape image, min 800×400px</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <Input label="Instagram" value={instagram} onChangeText={setInstagram} placeholder="@yourhandle" leftIcon="logo-instagram" autoCapitalize="none" />
            <Input label="Facebook Page" value={facebook} onChangeText={setFacebook} placeholder="YourPageName" leftIcon="logo-facebook" autoCapitalize="none" />

            {/* Summary */}
            <View style={styles.summary}>
              <Text style={styles.summaryTitle}>Review Your Submission</Text>
              <View style={styles.summaryItem}>
                <Ionicons name="storefront-outline" size={14} color={colors.textMuted} />
                <Text style={styles.summaryText}>{shopName || '(Shop name)'}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Ionicons name="location-outline" size={14} color={colors.textMuted} />
                <Text style={styles.summaryText}>{city || '(City)'}, {COUNTRIES.find(c => c.code === country)?.name || '(Country)'}</Text>
              </View>
              <View style={styles.summaryItem}>
                <Ionicons name="information-circle-outline" size={14} color={colors.info} />
                <Text style={[styles.summaryText, { color: colors.info }]}>
                  Your shop will be reviewed within 24-48 hours before going live.
                </Text>
              </View>
            </View>
          </View>
        )}

        <View style={{ height: 20 }} />
      </ScrollView>

      {/* Footer navigation */}
      <View style={styles.footer}>
        {step > 1 && (
          <Button
            title="Back"
            variant="outline"
            onPress={() => setStep(s => (s - 1) as Step)}
            style={styles.backBtn}
          />
        )}
        {step < 3 ? (
          <Button
            title="Continue"
            onPress={handleContinue}
            fullWidth={step === 1}
            style={styles.nextBtn}
          />
        ) : (
          <Button
            title="Submit Shop"
            onPress={handleSubmit}
            loading={loading}
            style={styles.nextBtn}
            icon={<Ionicons name="checkmark-circle-outline" size={18} color={colors.white} />}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    backgroundColor: colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  stepItem: { alignItems: 'center', gap: 4 },
  stepCircle: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: colors.border,
  },
  stepCircleActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  stepNumber: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  stepNumberActive: { color: colors.white },
  stepLabel: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
  stepLabelActive: { color: colors.primary },
  stepLine: { flex: 1, height: 2, backgroundColor: colors.border, marginBottom: 18 },
  stepLineActive: { backgroundColor: colors.primary },
  scroll: { flex: 1 },
  stepContent: { padding: spacing.xl, gap: spacing.xl },
  stepTitle: { ...typography.h2, color: colors.text },
  stepSubtitle: { ...typography.body, color: colors.textMuted, marginTop: -spacing.lg },
  formGroup: { gap: spacing.md },
  formLabel: { ...typography.label, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.8 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  catChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: spacing.md, paddingVertical: 7,
    borderRadius: borderRadius.full, backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.border,
  },
  catChipActive: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  catChipIcon: { fontSize: 13 },
  catChipText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  catChipTextActive: { color: colors.primary },
  textArea: { minHeight: 100, paddingTop: 14 },
  countryList: { gap: spacing.sm },
  countryChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: spacing.md, paddingVertical: 8,
    borderRadius: borderRadius.full, backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.border,
  },
  countryChipActive: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  countryFlag: { fontSize: 16 },
  countryName: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  countryNameActive: { color: colors.primary },
  deliveryToggle: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.lg,
    padding: spacing.lg, borderWidth: 1, borderColor: colors.border,
  },
  deliveryIcon: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  deliveryText: { flex: 1 },
  deliveryTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
  deliverySubtitle: { fontSize: 12, color: colors.textMuted },
  toggle: {
    width: 48, height: 28, borderRadius: 14, backgroundColor: colors.border,
    padding: 2, justifyContent: 'center',
  },
  toggleActive: { backgroundColor: colors.success },
  toggleKnob: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.white },
  toggleKnobActive: { alignSelf: 'flex-end' },
  logoUpload: {
    width: 120, height: 120, borderRadius: borderRadius.xl,
    backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border,
    borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 4, overflow: 'hidden',
  },
  logoPreview: { width: '100%', height: '100%' },
  coverUpload: {
    height: 140, borderRadius: borderRadius.xl,
    backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border,
    borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 4, overflow: 'hidden',
  },
  coverPreview: { width: '100%', height: '100%' },
  uploadText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  uploadHint: { fontSize: 11, color: colors.textMuted },
  summary: {
    backgroundColor: colors.surface, borderRadius: borderRadius.xl, padding: spacing.lg, gap: spacing.sm,
  },
  summaryTitle: { ...typography.h4, color: colors.text, marginBottom: spacing.xs },
  summaryItem: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  summaryText: { fontSize: 13, color: colors.textSecondary, flex: 1, lineHeight: 20 },
  footer: {
    flexDirection: 'row', gap: spacing.md,
    paddingHorizontal: spacing.xl, paddingVertical: spacing.lg,
    borderTopWidth: 1, borderTopColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  backBtn: { flex: 1 },
  nextBtn: { flex: 2 },
});
