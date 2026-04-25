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
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { useAuth } from '../../src/contexts/AuthContext';
import { Input } from '../../src/components/ui/Input';
import { Button } from '../../src/components/ui/Button';
import { uploadImage } from '../../src/services/api';

export default function EditProfileScreen() {
  const { profile, user, updateProfile, isDemoMode } = useAuth();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  // Local URI from the picker (not yet uploaded). Falls back to the
  // persisted avatar_url so the preview reflects what's saved on the server.
  const [avatarLocalUri, setAvatarLocalUri] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  const initials =
    fullName.trim().split(/\s+/).map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'U';

  const previewUri = avatarLocalUri ?? profile?.avatar_url ?? null;

  const handlePickAvatar = async () => {
    if (avatarUploading) return;

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Allow photo access to change your avatar.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images' as const,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) return;

    const uri = result.assets[0].uri;
    setAvatarLocalUri(uri);

    // Demo mode has no real bucket — keep the local preview only.
    if (isDemoMode || !user?.id) return;

    setAvatarUploading(true);
    try {
      const path = `${user.id}/avatar_${Date.now()}.jpg`;
      const publicUrl = await uploadImage('avatars', path, uri);
      if (!publicUrl) {
        Alert.alert(
          'Upload failed',
          'Could not upload your avatar. Check your connection and try again.',
        );
        // Roll the preview back so we don't claim success.
        setAvatarLocalUri(null);
        return;
      }
      const { error } = await updateProfile({ avatar_url: publicUrl });
      if (error) {
        Alert.alert('Save failed', error.message ?? 'Could not save the new avatar.');
        setAvatarLocalUri(null);
      }
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSave = async () => {
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      Alert.alert('Validation', 'Full name cannot be empty.');
      return;
    }
    if (bio.trim().length > 500) {
      Alert.alert('Validation', 'Bio must be 500 characters or fewer.');
      return;
    }

    setLoading(true);
    setSaved(false);

    const { error } = await updateProfile({
      full_name: trimmedName,
      phone: phone.trim() || undefined,
      city: city.trim() || undefined,
      bio: bio.trim() || undefined,
    });

    setLoading(false);

    if (error) {
      Alert.alert('Error', error.message ?? 'Failed to update profile. Please try again.');
      return;
    }
    setSaved(true);
    setTimeout(() => router.back(), 600);
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.root} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Edit Profile</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Avatar */}
          <View style={styles.avatarSection}>
            <TouchableOpacity
              style={styles.avatarWrap}
              onPress={handlePickAvatar}
              activeOpacity={0.85}
              disabled={avatarUploading}
            >
              {previewUri ? (
                <Image source={{ uri: previewUri }} style={styles.avatarImg} />
              ) : (
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarInitials}>{initials}</Text>
                </View>
              )}
              <View style={styles.avatarBadge}>
                {avatarUploading ? (
                  <ActivityIndicator size="small" color={colors.white} />
                ) : (
                  <Ionicons name="camera" size={14} color={colors.white} />
                )}
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.changePhotoBtn}
              activeOpacity={0.7}
              onPress={handlePickAvatar}
              disabled={avatarUploading}
            >
              <Ionicons name="camera-outline" size={16} color={colors.primary} />
              <Text style={styles.changePhotoText}>
                {avatarUploading ? 'Uploading…' : 'Change Photo'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Form */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>Personal Information</Text>

            <Input
              label="Full Name"
              value={fullName}
              onChangeText={setFullName}
              placeholder="Your full name"
              leftIcon="person-outline"
              autoCapitalize="words"
              returnKeyType="next"
            />

            <Input
              label="Phone Number"
              value={phone}
              onChangeText={setPhone}
              placeholder="+1 234 567 8900"
              leftIcon="call-outline"
              keyboardType="phone-pad"
              returnKeyType="next"
              hint="Used for businesses to contact you"
            />

            <Input
              label="City"
              value={city}
              onChangeText={setCity}
              placeholder="e.g. London"
              leftIcon="location-outline"
              autoCapitalize="words"
              returnKeyType="next"
            />

            <Input
              label="Bio"
              value={bio}
              onChangeText={setBio}
              placeholder="Tell the community a bit about yourself"
              leftIcon="information-circle-outline"
              multiline
              numberOfLines={4}
              returnKeyType="done"
              maxLength={500}
              hint={`${bio.trim().length}/500`}
              style={styles.textArea}
            />

            <Input
              label="Email"
              value={profile?.email ?? ''}
              placeholder="your@email.com"
              leftIcon="mail-outline"
              editable={false}
              hint="Email cannot be changed here"
              style={styles.disabledInput}
            />

            <Input
              label="Account Type"
              value={
                profile?.role === 'business_owner'
                  ? 'Business Owner'
                  : profile?.role === 'admin'
                  ? 'Administrator'
                  : 'Customer'
              }
              leftIcon="shield-outline"
              editable={false}
              style={styles.disabledInput}
            />
          </View>

          {saved && (
            <View style={styles.successBanner}>
              <Ionicons name="checkmark-circle" size={18} color={colors.success} />
              <Text style={styles.successText}>Profile saved!</Text>
            </View>
          )}

          <Button
            title={loading ? 'Saving…' : 'Save Changes'}
            onPress={handleSave}
            loading={loading}
            fullWidth
            size="lg"
          />

          <View style={{ height: 40 }} />
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { ...typography.h3, color: colors.text },
  scroll: { paddingHorizontal: spacing.xl, gap: spacing.xl },
  avatarSection: { alignItems: 'center', paddingVertical: spacing.lg, gap: spacing.md },
  avatarWrap: { position: 'relative' },
  avatarImg: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: colors.primary,
  },
  avatarCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.primaryLight,
    borderWidth: 3,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { fontSize: 32, fontWeight: '800', color: colors.primary },
  avatarBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  changePhotoText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    gap: spacing.lg,
    ...shadows.sm,
  },
  sectionLabel: {
    ...typography.label,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  textArea: { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' },
  disabledInput: { color: colors.textMuted, backgroundColor: colors.surface },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.successLight,
    padding: spacing.md,
    borderRadius: borderRadius.md,
  },
  successText: { fontSize: 14, fontWeight: '600', color: colors.success },
});
