import React, { useState } from 'react';
import {
  View,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, borderRadius, spacing, shadows } from '../constants/theme';

interface SearchBarProps {
  value?: string;
  onChangeText?: (text: string) => void;
  placeholder?: string;
  onPress?: () => void;
  onFilterPress?: () => void;
  readonly?: boolean;
  style?: ViewStyle;
  autoFocus?: boolean;
}

export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search shops, products...',
  onPress,
  onFilterPress,
  readonly = false,
  style,
  autoFocus,
}: SearchBarProps) {
  const [focused, setFocused] = useState(false);

  if (readonly) {
    return (
      <TouchableOpacity onPress={onPress} style={[styles.container, style]} activeOpacity={0.8}>
        <View style={styles.inputWrapper}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.input}
            placeholder={placeholder}
            placeholderTextColor={colors.textMuted}
            editable={false}
            pointerEvents="none"
          />
          {onFilterPress && (
            <TouchableOpacity onPress={onFilterPress} style={styles.filterBtn}>
              <Ionicons name="options-outline" size={18} color={colors.primary} />
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <View style={[styles.inputWrapper, focused && styles.focused]}>
        <Ionicons name="search" size={18} color={focused ? colors.primary : colors.textMuted} />
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          returnKeyType="search"
          autoFocus={autoFocus}
          clearButtonMode="while-editing"
        />
        {value ? (
          <TouchableOpacity onPress={() => onChangeText?.('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        ) : onFilterPress ? (
          <TouchableOpacity onPress={onFilterPress} style={styles.filterBtn}>
            <Ionicons name="options-outline" size={18} color={colors.primary} />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {},
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceElevated,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    ...shadows.sm,
  },
  focused: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
    padding: 0,
  },
  filterBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
