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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { colors, spacing, borderRadius, typography, shadows } from '../../src/constants/theme';
import { CATEGORIES, CURRENCIES } from '../../src/constants/categories';
import { Input } from '../../src/components/ui/Input';
import { Button } from '../../src/components/ui/Button';
import { updateProduct, uploadImage } from '../../src/services/api';
import { useAuth } from '../../src/contexts/AuthContext';
import type { Product } from '../../src/types';

const STOCK_OPTIONS: Array<{ value: 'in_stock' | 'limited' | 'out_of_stock'; label: string; color: string }> = [
  { value: 'in_stock', label: 'In Stock', color: colors.success },
  { value: 'limited', label: 'Limited', color: colors.warning },
  { value: 'out_of_stock', label: 'Sold Out', color: colors.error },
];

// Product is passed as a JSON-encoded search param from the dashboard
export default function EditProductScreen() {
  const { user } = useAuth();
  const params = useLocalSearchParams<{ product: string }>();
  const initial: Product = JSON.parse(params.product ?? '{}');

  const [loading, setLoading] = useState(false);
  const [images, setImages] = useState<string[]>(initial.images ?? []);

  // Form state pre-filled from the existing product
  const [name, setName] = useState(initial.name ?? '');
  const [price, setPrice] = useState(initial.price?.toString() ?? '');
  const [currency, setCurrency] = useState(initial.currency ?? 'EUR');
  const [description, setDescription] = useState(initial.description ?? '');
  // Multi-category state — pre-fill from category_ids if present, otherwise
  // fall back to the legacy single category_id.
  const [categoryIds, setCategoryIds] = useState<string[]>(
    Array.isArray(initial.category_ids) && initial.category_ids.length > 0
      ? initial.category_ids
      : initial.category_id ? [initial.category_id] : [],
  );
  const [tags, setTags] = useState((initial.tags ?? []).join(', '));

  const toggleCategory = (id: string) => {
    setCategoryIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  };
  const [stockStatus, setStockStatus] = useState<'in_stock' | 'limited' | 'out_of_stock'>(
    initial.stock_status ?? 'in_stock',
  );
  const [deliveryAvailable, setDeliveryAvailable] = useState(initial.delivery_available ?? true);
  const [pickupAvailable, setPickupAvailable] = useState(initial.pickup_available ?? true);

  const pickImages = async () => {
    if (images.length >= 5) {
      Alert.alert('Max 5 images', 'You can upload up to 5 product images.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images' as const,
      allowsMultipleSelection: true,
      quality: 0.8,
    });
    if (!result.canceled) {
      const newUris = result.assets.map(a => a.uri);
      setImages(prev => [...prev, ...newUris].slice(0, 5));
    }
  };

  const removeImage = (index: number) => {
    setImages(prev => prev.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    if (!name.trim()) { Alert.alert('Required', 'Product name is required.'); return; }
    if (!price || isNaN(parseFloat(price))) { Alert.alert('Required', 'A valid price is required.'); return; }
    if (categoryIds.length === 0) { Alert.alert('Required', 'Please select at least one category.'); return; }

    setLoading(true);
    const uid = user?.id ?? 'demo';

    // Upload any new (local) images — existing remote URLs are kept as-is
    const finalImages: string[] = [];
    for (let i = 0; i < images.length; i++) {
      const uri = images[i];
      if (uri.startsWith('http')) {
        finalImages.push(uri);
      } else {
        const uploaded = await uploadImage('product-images', `${uid}/${initial.id}_${Date.now()}_${i}.jpg`, uri);
        if (uploaded) finalImages.push(uploaded);
      }
    }

    const parsedTags = tags
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);

    const { data, error } = await updateProduct(initial.id, {
      name: name.trim(),
      price: parseFloat(price),
      currency,
      description: description.trim(),
      // First selected becomes the primary; the rest go into the join table.
      category: categoryIds[0] ?? '',
      categoryIds,
      stockStatus,
      deliveryAvailable,
      pickupAvailable,
    });

    setLoading(false);
    if (error) {
      Alert.alert('Error', (error as Error).message ?? 'Failed to save. Please try again.');
      return;
    }
    Alert.alert('Saved!', 'Product has been updated.', [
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
          <Text style={styles.headerTitle}>Edit Product</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}>

          {/* Images */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Product Images</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imageScroll}>
              {images.map((uri, i) => (
                <View key={i} style={styles.imageWrapper}>
                  <Image source={{ uri }} style={styles.imageThumb} />
                  <TouchableOpacity style={styles.removeImgBtn} onPress={() => removeImage(i)}>
                    <Ionicons name="close-circle" size={20} color={colors.error} />
                  </TouchableOpacity>
                </View>
              ))}
              {images.length < 5 && (
                <TouchableOpacity style={styles.addImageBtn} onPress={pickImages} activeOpacity={0.8}>
                  <Ionicons name="camera-outline" size={26} color={colors.primary} />
                  <Text style={styles.addImageHint}>Add photo</Text>
                </TouchableOpacity>
              )}
            </ScrollView>
            <Text style={styles.imageHint}>{images.length}/5 images — tap an image to remove it</Text>
          </View>

          {/* Basic Info */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Product Details</Text>
            <Input
              label="Product Name"
              value={name}
              onChangeText={setName}
              placeholder="e.g. Sudanese Coffee Blend"
              leftIcon="cube-outline"
            />
            <View style={styles.priceRow}>
              <View style={{ flex: 2 }}>
                <Input
                  label="Price"
                  value={price}
                  onChangeText={setPrice}
                  placeholder="0.00"
                  keyboardType="decimal-pad"
                  leftIcon="cash-outline"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Currency</Text>
                <View style={styles.currencyPicker}>
                  {CURRENCIES.map(c => (
                    <TouchableOpacity
                      key={c.code}
                      style={[styles.currencyOption, currency === c.code && styles.currencyOptionSelected]}
                      onPress={() => setCurrency(c.code)}
                    >
                      <Text style={[
                        styles.currencyOptionText,
                        currency === c.code && styles.currencyOptionTextSelected,
                      ]}>
                        {c.code}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
            <Input
              label="Description"
              value={description}
              onChangeText={setDescription}
              placeholder="Describe your product..."
              multiline
              numberOfLines={3}
              style={styles.textArea}
            />
            <Input
              label="Tags (comma-separated)"
              value={tags}
              onChangeText={setTags}
              placeholder="e.g. halal, imported, organic"
              leftIcon="pricetags-outline"
            />
          </View>

          {/* Categories — multi-select */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.cardTitle}>Categories</Text>
              {categoryIds.length > 0 && (
                <Text style={styles.selectedCount}>{categoryIds.length} selected</Text>
              )}
            </View>
            <Text style={styles.cardHint}>
              Pick one or more. ★ marks the primary category.
            </Text>
            <View style={styles.categoryGrid}>
              {CATEGORIES.map(cat => {
                const idx = categoryIds.indexOf(cat.id);
                const active = idx >= 0;
                const primary = idx === 0;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.categoryChip, active && styles.categoryChipSelected]}
                    onPress={() => toggleCategory(cat.id)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.catEmoji}>{cat.icon}</Text>
                    <Text style={[
                      styles.catLabel,
                      active && styles.catLabelSelected,
                    ]}>
                      {cat.name}
                    </Text>
                    {active && (
                      <Ionicons
                        name={primary ? 'star' : 'checkmark-circle'}
                        size={13}
                        color={colors.primary}
                        style={{ marginLeft: 2 }}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Stock & Availability */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Stock & Availability</Text>
            <View style={styles.stockRow}>
              {STOCK_OPTIONS.map(opt => (
                <TouchableOpacity
                  key={opt.value}
                  style={[
                    styles.stockOption,
                    stockStatus === opt.value && { borderColor: opt.color, backgroundColor: `${opt.color}15` },
                  ]}
                  onPress={() => setStockStatus(opt.value)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.stockLabel, stockStatus === opt.value && { color: opt.color }]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.togglesRow}>
              <TouchableOpacity
                style={[styles.toggleChip, deliveryAvailable && styles.toggleChipOn]}
                onPress={() => setDeliveryAvailable(prev => !prev)}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="bicycle-outline"
                  size={16}
                  color={deliveryAvailable ? colors.white : colors.textMuted}
                />
                <Text style={[styles.toggleLabel, deliveryAvailable && styles.toggleLabelOn]}>
                  Delivery
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.toggleChip, pickupAvailable && styles.toggleChipOn]}
                onPress={() => setPickupAvailable(prev => !prev)}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="bag-handle-outline"
                  size={16}
                  color={pickupAvailable ? colors.white : colors.textMuted}
                />
                <Text style={[styles.toggleLabel, pickupAvailable && styles.toggleLabelOn]}>
                  Pickup
                </Text>
              </TouchableOpacity>
            </View>
          </View>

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
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.xl, paddingVertical: spacing.lg,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { ...typography.h3, color: colors.text },
  scroll: { gap: spacing.xl, paddingHorizontal: spacing.xl, paddingBottom: 20 },
  card: {
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.xl,
    padding: spacing.xl, gap: spacing.lg, ...shadows.sm,
  },
  cardTitle: { ...typography.h4, color: colors.text },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardHint: { fontSize: 12, color: colors.textMuted, marginTop: -spacing.sm },
  selectedCount: { fontSize: 12, fontWeight: '700', color: colors.primary },
  imageScroll: { marginHorizontal: -spacing.xl, paddingHorizontal: spacing.xl },
  imageWrapper: { position: 'relative', marginRight: spacing.md },
  imageThumb: {
    width: 90, height: 90, borderRadius: borderRadius.lg,
    backgroundColor: colors.surface,
  },
  removeImgBtn: { position: 'absolute', top: -6, right: -6 },
  addImageBtn: {
    width: 90, height: 90, borderRadius: borderRadius.lg,
    backgroundColor: colors.surface,
    borderWidth: 2, borderColor: colors.border, borderStyle: 'dashed',
    alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  addImageHint: { fontSize: 11, color: colors.primary, fontWeight: '600' },
  imageHint: { fontSize: 12, color: colors.textMuted },
  priceRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 6 },
  currencyPicker: { gap: 6 },
  currencyOption: {
    paddingHorizontal: 10, paddingVertical: 8,
    borderRadius: borderRadius.md, borderWidth: 1.5, borderColor: colors.border,
    alignItems: 'center',
  },
  currencyOptionSelected: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  currencyOptionText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  currencyOptionTextSelected: { color: colors.primary },
  textArea: { minHeight: 80, paddingTop: 14 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  categoryChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: spacing.md, paddingVertical: 8,
    borderRadius: borderRadius.full, borderWidth: 1.5, borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  categoryChipSelected: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  catEmoji: { fontSize: 16 },
  catLabel: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },
  catLabelSelected: { color: colors.primary, fontWeight: '700' },
  stockRow: { flexDirection: 'row', gap: spacing.sm },
  stockOption: {
    flex: 1, paddingVertical: 10, borderRadius: borderRadius.lg,
    borderWidth: 1.5, borderColor: colors.border,
    alignItems: 'center',
  },
  stockLabel: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  togglesRow: { flexDirection: 'row', gap: spacing.md },
  toggleChip: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: 10, borderRadius: borderRadius.lg,
    borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface,
  },
  toggleChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  toggleLabel: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  toggleLabelOn: { color: colors.white },
});
