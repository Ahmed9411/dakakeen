import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Image,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { Input } from '../../src/components/ui/Input';
import { Button } from '../../src/components/ui/Button';
import { updateBusiness, uploadImage } from '../../src/services/api';
import { useAuth } from '../../src/contexts/AuthContext';
import type { Business } from '../../src/types';

// Business is passed as a JSON-encoded search param from the dashboard
export default function EditBusinessScreen() {
  const { user } = useAuth();
  const params = useLocalSearchParams<{ business: string }>();
  const initial: Business = JSON.parse(params.business ?? '{}');

  const [loading, setLoading] = useState(false);
  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [coverUri, setCoverUri] = useState<string | null>(null);

  // Form state pre-filled from the existing business
  const [shopName, setShopName] = useState(initial.shop_name ?? '');
  const [ownerName, setOwnerName] = useState(initial.owner_name ?? '');
  const [description, setDescription] = useState(initial.description ?? '');
  const [phone, setPhone] = useState(initial.phone ?? '');
  const [whatsapp, setWhatsapp] = useState(initial.whatsapp ?? '');
  const [email, setEmail] = useState(initial.email ?? '');
  const [city, setCity] = useState(initial.city ?? '');
  const [address, setAddress] = useState(initial.address ?? '');
  const [instagram, setInstagram] = useState(initial.social_links?.instagram ?? '');
  const [facebook, setFacebook] = useState(initial.social_links?.facebook ?? '');
  const [delivery, setDelivery] = useState(initial.delivery_available ?? false);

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

  const handleSave = async () => {
    if (!shopName.trim()) { Alert.alert('Required', 'Shop name is required.'); return; }
    if (!description.trim()) { Alert.alert('Required', 'Description is required.'); return; }
    if (!city.trim()) { Alert.alert('Required', 'City is required.'); return; }

    setLoading(true);
    const uid = user?.id ?? 'demo';

    let finalLogoUrl = initial.logo_url;
    let finalCoverUrl = initial.cover_url;
    if (logoUri) finalLogoUrl = (await uploadImage('business-logos', `${uid}/logo_${Date.now()}.jpg`, logoUri)) ?? finalLogoUrl;
    if (coverUri) finalCoverUrl = (await uploadImage('business-covers', `${uid}/cover_${Date.now()}.jpg`, coverUri)) ?? finalCoverUrl;

    const { data, error } = await updateBusiness(initial.id, {
      shopName: shopName.trim(),
      ownerName: ownerName.trim(),
      description: description.trim(),
      phone: phone.trim(),
      whatsapp: whatsapp.trim(),
      email: email.trim(),
      city: city.trim(),
      address: address.trim(),
      deliveryAvailable: delivery,
      instagram: instagram.trim(),
      facebook: facebook.trim(),
      logoUrl: finalLogoUrl,
      coverUrl: finalCoverUrl,
    });

    setLoading(false);
    if (error) {
      Alert.alert('Error', (error as Error).message ?? 'Failed to save. Please try again.');
      return;
    }
    Alert.alert('Saved!', 'Your business profile has been updated.', [
      { text: 'OK', onPress: () => router.back() },
    ]);
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.root} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Edit Business</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}>

          {/* Cover photo */}
          <TouchableOpacity style={styles.coverUpload} onPress={() => pickImage('cover')} activeOpacity={0.85}>
            {coverUri || initial.cover_url ? (
              <Image source={{ uri: coverUri ?? initial.cover_url }} style={styles.coverImg} />
            ) : (
              <View style={styles.coverPlaceholder}>
                <Ionicons name="image-outline" size={32} color={colors.textMuted} />
                <Text style={styles.uploadHint}>Tap to add cover photo</Text>
              </View>
            )}
            <View style={styles.coverEditBadge}>
              <Ionicons name="camera" size={14} color={colors.white} />
            </View>
          </TouchableOpacity>

          {/* Logo */}
          <View style={styles.logoRow}>
            <TouchableOpacity style={styles.logoUpload} onPress={() => pickImage('logo')} activeOpacity={0.85}>
              {logoUri || initial.logo_url ? (
                <Image source={{ uri: logoUri ?? initial.logo_url }} style={styles.logoImg} />
              ) : (
                <View style={styles.logoPlaceholder}>
                  <Text style={{ fontSize: 28 }}>🏪</Text>
                </View>
              )}
              <View style={styles.logoEditBadge}>
                <Ionicons name="camera" size={12} color={colors.white} />
              </View>
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionLabel}>Shop Logo & Cover</Text>
              <Text style={styles.sectionHint}>Square logo · 16:9 cover — tap each to change</Text>
            </View>
          </View>

          {/* Basic Info */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Basic Information</Text>
            <Input label="Shop Name" value={shopName} onChangeText={setShopName}
              placeholder="Barakah African Store" leftIcon="storefront-outline" />
            <Input label="Owner Name" value={ownerName} onChangeText={setOwnerName}
              placeholder="Your full name" leftIcon="person-outline" />
            <Input label="Description" value={description} onChangeText={setDescription}
              placeholder="Tell customers what you sell..." multiline numberOfLines={4}
              style={styles.textArea} />
          </View>

          {/* Contact */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Contact Details</Text>
            <Input label="Phone" value={phone} onChangeText={setPhone}
              placeholder="+33 6 12 34 56 78" keyboardType="phone-pad" leftIcon="call-outline" />
            <Input label="WhatsApp" value={whatsapp} onChangeText={setWhatsapp}
              placeholder="+33 6 12 34 56 78" keyboardType="phone-pad" leftIcon="logo-whatsapp" />
            <Input label="Email" value={email} onChangeText={setEmail}
              placeholder="shop@example.com" keyboardType="email-address"
              autoCapitalize="none" leftIcon="mail-outline" />
          </View>

          {/* Location */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Location</Text>
            <Input label="City" value={city} onChangeText={setCity}
              placeholder="Paris" leftIcon="business-outline" />
            <Input label="Full Address" value={address} onChangeText={setAddress}
              placeholder="Street, district, postcode" leftIcon="location-outline" />
          </View>

          {/* Social */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Social & Delivery</Text>
            <Input label="Instagram" value={instagram} onChangeText={setInstagram}
              placeholder="@yourhandle" leftIcon="logo-instagram" autoCapitalize="none" />
            <Input label="Facebook Page" value={facebook} onChangeText={setFacebook}
              placeholder="YourPageName" leftIcon="logo-facebook" autoCapitalize="none" />

            <View style={styles.switchRow}>
              <View style={styles.switchIcon}>
                <Ionicons name="bicycle-outline" size={20}
                  color={delivery ? colors.success : colors.textMuted} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchLabel}>Delivery Available</Text>
                <Text style={styles.switchHint}>Can you deliver to customers?</Text>
              </View>
              <Switch
                value={delivery}
                onValueChange={setDelivery}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.white}
              />
            </View>
          </View>

          <Button title={loading ? 'Saving…' : 'Save Changes'} onPress={handleSave}
            loading={loading} fullWidth size="lg" />

          <View style={{ height: 40 }} />
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.xl, paddingVertical: spacing.lg,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { ...typography.h3, color: colors.text },
  scroll: { gap: spacing.xl, paddingHorizontal: spacing.xl, paddingBottom: 20 },
  coverUpload: {
    height: 160, borderRadius: borderRadius.xl, overflow: 'hidden',
    backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border,
    borderStyle: 'dashed',
  },
  coverImg: { width: '100%', height: '100%' },
  coverPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  uploadHint: { fontSize: 13, color: colors.textMuted },
  coverEditBadge: {
    position: 'absolute', bottom: 10, right: 10,
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  logoUpload: {
    width: 72, height: 72, borderRadius: borderRadius.lg, overflow: 'hidden',
    backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border,
  },
  logoImg: { width: '100%', height: '100%' },
  logoPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logoEditBadge: {
    position: 'absolute', bottom: 0, right: 0,
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  sectionLabel: { ...typography.label, color: colors.text, textTransform: 'uppercase' },
  sectionHint: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  card: {
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.xl,
    padding: spacing.xl, gap: spacing.lg, ...shadows.sm,
  },
  cardTitle: { ...typography.h4, color: colors.text },
  textArea: { minHeight: 90, paddingTop: 14 },
  switchRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    padding: spacing.md, backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
  },
  switchIcon: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center',
  },
  switchLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  switchHint: { fontSize: 12, color: colors.textMuted },
});
