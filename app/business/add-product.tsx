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
import { colors, spacing, borderRadius, typography } from '../../src/constants/theme';
import { CATEGORIES, CURRENCIES } from '../../src/constants/categories';
import { Input } from '../../src/components/ui/Input';
import { Button } from '../../src/components/ui/Button';
import { createProduct, uploadImage, getMyBusiness, getProductCount } from '../../src/services/api';
import { useAuth } from '../../src/contexts/AuthContext';

export default function AddProductScreen() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [slotsRemaining, setSlotsRemaining] = useState<number | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState('EUR');
  const [description, setDescription] = useState('');
  // Multi-category — first item is treated as the primary category.
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [tags, setTags] = useState('');

  const toggleCategory = (id: string) => {
    setCategoryIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  };
  const [stockStatus, setStockStatus] = useState<'in_stock' | 'limited' | 'out_of_stock'>('in_stock');
  const [deliveryAvailable, setDeliveryAvailable] = useState(true);
  const [pickupAvailable, setPickupAvailable] = useState(true);

  const pickImages = async () => {
    if (images.length >= 5) {
      Alert.alert('Max 5 images', 'You can upload up to 5 product images.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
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

  const handleSubmit = async () => {
    if (!name || !price || categoryIds.length === 0) {
      Alert.alert('Missing fields', 'Please fill in product name, price, and at least one category.');
      return;
    }
    if (!user) {
      Alert.alert('Not logged in', 'Please sign in to add a product.');
      return;
    }
    setLoading(true);

    // Get the owner's business
    const { data: biz } = await getMyBusiness(user.id);
    if (!biz) {
      setLoading(false);
      Alert.alert('No business', 'Create your shop first before adding products.');
      return;
    }

    // Check product limit before uploading images
    const { count, limit } = await getProductCount(biz.id);
    setSlotsRemaining(limit - count);
    if (count >= limit) {
      setLoading(false);
      Alert.alert(
        'Product limit reached',
        `Your store already has ${count} products (maximum ${limit}). Remove a product before adding a new one.`,
      );
      return;
    }

    // Upload images to Supabase Storage
    const imageUrls: string[] = [];
    for (let i = 0; i < images.length; i++) {
      const path = `${biz.id}/product_${Date.now()}_${i}.jpg`;
      const url = await uploadImage('product-images', path, images[i]);
      if (url) imageUrls.push(url);
    }

    // If the user picked images but every upload failed, abort with a clear
    // error rather than silently inserting an image-less product. This is
    // typically a Storage RLS / missing-bucket problem (see migration 008).
    if (images.length > 0 && imageUrls.length === 0) {
      setLoading(false);
      Alert.alert(
        'Image upload failed',
        'Your photos could not be uploaded to storage. Check that the "product-images" bucket exists and that migration 008_public_storage_buckets.sql has been applied. See the console for details.',
      );
      return;
    }

    const { error } = await createProduct(biz.id, {
      name,
      price: parseFloat(price),
      currency,
      description,
      // First selected category becomes the primary; the rest go into the join table.
      category: categoryIds[0] ?? '',
      categoryIds,
      tags: tags.split(',').map(t => t.trim()).filter(Boolean),
      stockStatus,
      deliveryAvailable,
      pickupAvailable,
      city: biz.city,
      country: biz.country,
      imageUrls,
    });

    setLoading(false);

    if (error) {
      Alert.alert('Error', (error as Error)?.message ?? 'Failed to add product. Please try again.');
      return;
    }

    Alert.alert('Product Added! 🎉', 'Your product has been submitted and will appear after review.', [
      {
        text: 'Add Another',
        onPress: () => { setName(''); setPrice(''); setImages([]); setDescription(''); setTags(''); },
      },
      { text: 'Back to Dashboard', onPress: () => router.back() },
    ]);
  };

  const stockOptions: Array<{ value: typeof stockStatus; label: string; color: string }> = [
    { value: 'in_stock', label: 'In Stock', color: colors.success },
    { value: 'limited', label: 'Limited', color: colors.warning },
    { value: 'out_of_stock', label: 'Out of Stock', color: colors.error },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['bottom']}>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.content}>
          {/* Product slot info */}
          {slotsRemaining !== null && (
            <View style={styles.slotBanner}>
              <Ionicons
                name={slotsRemaining === 0 ? 'lock-closed-outline' : 'information-circle-outline'}
                size={15}
                color={slotsRemaining === 0 ? colors.error : colors.primary}
              />
              <Text style={[styles.slotText, slotsRemaining === 0 && { color: colors.error }]}>
                {slotsRemaining === 0
                  ? 'Product limit reached (200/200). Remove a product first.'
                  : `${slotsRemaining} product slots remaining (200 max)`}
              </Text>
            </View>
          )}

          {/* Images */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Product Images</Text>
            <Text style={styles.sectionHint}>Add up to 5 images. First image is the main photo.</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imagesRow}>
              {images.map((uri, i) => (
                <View key={uri} style={styles.imageThumb}>
                  <Image source={{ uri }} style={styles.thumbImg} />
                  {i === 0 && (
                    <View style={styles.mainBadge}>
                      <Text style={styles.mainBadgeText}>Main</Text>
                    </View>
                  )}
                  <TouchableOpacity style={styles.removeImg} onPress={() => removeImage(i)}>
                    <Ionicons name="close" size={14} color={colors.white} />
                  </TouchableOpacity>
                </View>
              ))}
              {images.length < 5 && (
                <TouchableOpacity style={styles.addImageBtn} onPress={pickImages}>
                  <Ionicons name="add" size={28} color={colors.textMuted} />
                  <Text style={styles.addImageText}>Add</Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>

          {/* Basic info */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Product Details</Text>
            <Input label="Product Name *" value={name} onChangeText={setName} placeholder="e.g. Sudanese Oud Perfume Oil" leftIcon="pricetag-outline" />

            <View style={styles.priceRow}>
              <View style={styles.currencySelector}>
                <Text style={styles.formLabel}>CURRENCY</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.currencyList}>
                  {CURRENCIES.map(c => (
                    <TouchableOpacity
                      key={c.code}
                      style={[styles.currencyChip, currency === c.code && styles.currencyChipActive]}
                      onPress={() => setCurrency(c.code)}
                    >
                      <Text style={[styles.currencyText, currency === c.code && styles.currencyTextActive]}>
                        {c.symbol} {c.code}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
              <Input
                label="Price *"
                value={price}
                onChangeText={setPrice}
                placeholder="0.00"
                keyboardType="decimal-pad"
                leftIcon="cash-outline"
                containerStyle={styles.priceInput}
              />
            </View>

            <Input
              label="Description"
              value={description}
              onChangeText={setDescription}
              placeholder="Describe your product — materials, origin, how to use, etc."
              multiline
              numberOfLines={4}
              style={styles.textArea}
            />

            <Input
              label="Tags"
              value={tags}
              onChangeText={setTags}
              placeholder="oud, perfume, sudanese (comma separated)"
              leftIcon="pricetags-outline"
            />
          </View>

          {/* Categories — multi-select */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Categories *</Text>
            <Text style={styles.sectionHint}>
              Pick one or more. The first selection is shown as the primary category.
            </Text>
            <View style={styles.categoryGrid}>
              {CATEGORIES.map(cat => {
                const idx = categoryIds.indexOf(cat.id);
                const active = idx >= 0;
                const primary = idx === 0;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.catChip, active && styles.catChipActive]}
                    onPress={() => toggleCategory(cat.id)}
                  >
                    <Text style={styles.catIcon}>{cat.icon}</Text>
                    <Text style={[styles.catName, active && styles.catNameActive]}>
                      {cat.name}
                    </Text>
                    {active && (
                      <Ionicons
                        name={primary ? 'star' : 'checkmark-circle'}
                        size={12}
                        color={colors.primary}
                        style={{ marginLeft: 4 }}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
            {categoryIds.length > 0 && (
              <Text style={styles.selectedSummary}>
                {categoryIds.length} selected
              </Text>
            )}
          </View>

          {/* Stock status */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Stock Status</Text>
            <View style={styles.stockOptions}>
              {stockOptions.map(opt => (
                <TouchableOpacity
                  key={opt.value}
                  style={[
                    styles.stockBtn,
                    stockStatus === opt.value && { backgroundColor: `${opt.color}15`, borderColor: opt.color },
                  ]}
                  onPress={() => setStockStatus(opt.value)}
                >
                  <View style={[styles.stockDot, { backgroundColor: opt.color }]} />
                  <Text style={[
                    styles.stockLabel,
                    stockStatus === opt.value && { color: opt.color, fontWeight: '700' },
                  ]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Delivery options */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Availability</Text>
            {[
              { value: deliveryAvailable, set: setDeliveryAvailable, label: 'Delivery Available', icon: 'bicycle-outline' },
              { value: pickupAvailable, set: setPickupAvailable, label: 'Pickup Available', icon: 'bag-outline' },
            ].map(opt => (
              <TouchableOpacity
                key={opt.label}
                style={styles.toggleRow}
                onPress={() => opt.set(v => !v)}
              >
                <Ionicons name={opt.icon as any} size={18} color={opt.value ? colors.primary : colors.textMuted} />
                <Text style={[styles.toggleLabel, opt.value && styles.toggleLabelActive]}>{opt.label}</Text>
                <View style={[styles.toggle, opt.value && styles.toggleActive]}>
                  <View style={[styles.knob, opt.value && styles.knobActive]} />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        <Button title="Cancel" variant="outline" onPress={() => router.back()} style={{ flex: 1 }} />
        <Button
          title="Add Product"
          onPress={handleSubmit}
          loading={loading}
          style={{ flex: 2 }}
          icon={<Ionicons name="add-circle-outline" size={18} color={colors.white} />}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, gap: spacing.xl },
  section: { gap: spacing.md },
  sectionTitle: { ...typography.h3, color: colors.text },
  sectionHint: { fontSize: 12, color: colors.textMuted, marginTop: -spacing.sm },
  selectedSummary: { fontSize: 11, color: colors.primary, fontWeight: '700', marginTop: 4 },
  formLabel: { ...typography.label, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.8 },

  // Images
  imagesRow: { gap: spacing.sm },
  imageThumb: {
    width: 100, height: 100, borderRadius: borderRadius.lg, overflow: 'hidden', position: 'relative',
  },
  thumbImg: { width: '100%', height: '100%', backgroundColor: colors.surface },
  mainBadge: {
    position: 'absolute', bottom: 4, left: 4,
    backgroundColor: colors.primary, paddingHorizontal: 6, paddingVertical: 2, borderRadius: borderRadius.full,
  },
  mainBadgeText: { fontSize: 9, fontWeight: '700', color: colors.white },
  removeImg: {
    position: 'absolute', top: 4, right: 4,
    width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center', justifyContent: 'center',
  },
  addImageBtn: {
    width: 100, height: 100, borderRadius: borderRadius.lg,
    backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border,
    borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  addImageText: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },

  // Price
  priceRow: { gap: spacing.md },
  currencySelector: { gap: spacing.sm },
  currencyList: { gap: spacing.sm },
  currencyChip: {
    paddingHorizontal: spacing.md, paddingVertical: 7,
    borderRadius: borderRadius.full, backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.border,
  },
  currencyChipActive: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  currencyText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  currencyTextActive: { color: colors.primary },
  priceInput: {},
  textArea: { minHeight: 100, paddingTop: 14 },

  // Category
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  catChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: spacing.md, paddingVertical: 7,
    borderRadius: borderRadius.full, backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.border,
  },
  catChipActive: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  catIcon: { fontSize: 13 },
  catName: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  catNameActive: { color: colors.primary },

  // Stock
  stockOptions: { flexDirection: 'row', gap: spacing.sm },
  stockBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 10, borderRadius: borderRadius.lg,
    backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border,
  },
  stockDot: { width: 8, height: 8, borderRadius: 4 },
  stockLabel: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },

  // Toggles
  toggleRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surfaceElevated, borderRadius: borderRadius.lg,
    padding: spacing.lg, borderWidth: 1, borderColor: colors.border,
  },
  toggleLabel: { flex: 1, fontSize: 14, fontWeight: '500', color: colors.textSecondary },
  toggleLabelActive: { color: colors.text },
  toggle: { width: 44, height: 26, borderRadius: 13, backgroundColor: colors.border, padding: 2, justifyContent: 'center' },
  toggleActive: { backgroundColor: colors.primary },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white },
  knobActive: { alignSelf: 'flex-end' },

  footer: {
    flexDirection: 'row', gap: spacing.md,
    paddingHorizontal: spacing.xl, paddingVertical: spacing.lg,
    borderTopWidth: 1, borderTopColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },

  // Slot banner
  slotBanner: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    borderRadius: borderRadius.lg, borderWidth: 1, borderColor: colors.primary + '30',
  },
  slotText: { flex: 1, fontSize: 13, color: colors.primary, fontWeight: '500' },
});
