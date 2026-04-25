import 'react-native-gesture-handler';
import { useEffect, useState } from 'react';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StyleSheet, View, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider, useAuth } from '../src/contexts/AuthContext';
import { LanguageProvider } from '../src/contexts/LanguageContext';
import { colors } from '../src/constants/theme';

const ONBOARDING_KEY = '@dakakeen/onboarding_completed';

// Inner component — can consume AuthContext since it lives inside AuthProvider
function AppNavigator() {
  const { isLoading } = useAuth();
  // Track whether we've checked AsyncStorage for the onboarding flag yet, so
  // we can hold the loader briefly and avoid a flash of the wrong screen.
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  // 1) Read the AsyncStorage flag once on mount.
  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(ONBOARDING_KEY)
      .then(value => {
        if (!mounted) return;
        const completed = value === 'true';
        console.log('[onboarding] flag =', JSON.stringify(value), '→ completed =', completed);
        setNeedsOnboarding(!completed);
        setOnboardingChecked(true);
      })
      .catch(err => {
        // AsyncStorage unavailable — proceed without the gate rather than
        // blocking the app indefinitely.
        console.warn('[onboarding] AsyncStorage read failed:', err);
        if (mounted) setOnboardingChecked(true);
      });
    return () => { mounted = false; };
  }, []);

  // 2) Redirect to onboarding ONLY AFTER the Stack has rendered.
  //    This effect fires post-render once both auth and the flag have
  //    resolved — at that point the root navigator is mounted and ready
  //    to receive the navigation. Calling router.replace before the
  //    Stack mounts is a silent no-op, which is the bug we're fixing.
  useEffect(() => {
    if (isLoading || !onboardingChecked) return;
    if (needsOnboarding) {
      console.log('[onboarding] redirecting to /(auth)/onboarding');
      router.replace('/(auth)/onboarding');
    }
  }, [isLoading, onboardingChecked, needsOnboarding]);

  // Block the navigator until auth resolves AND we've checked the onboarding
  // flag to prevent screen flashes / duplicate navigations on cold start.
  if (isLoading || !onboardingChecked) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen
        name="shop/[id]"
        options={{
          headerShown: true,
          title: '',
          headerTransparent: true,
          headerTintColor: colors.white,
        }}
      />
      <Stack.Screen
        name="product/[id]"
        options={{
          headerShown: true,
          title: '',
          headerTransparent: true,
          headerTintColor: colors.white,
        }}
      />
      <Stack.Screen
        name="business/create"
        options={{
          headerShown: true,
          title: 'Create Shop',
          headerTintColor: colors.text,
          headerStyle: { backgroundColor: colors.background },
        }}
      />
      <Stack.Screen
        name="business/add-product"
        options={{
          headerShown: true,
          title: 'Add Product',
          headerTintColor: colors.text,
          headerStyle: { backgroundColor: colors.background },
        }}
      />
      <Stack.Screen name="business/edit" options={{ headerShown: false }} />
      <Stack.Screen name="business/edit-product" options={{ headerShown: false }} />
      <Stack.Screen name="business/products" options={{ headerShown: false }} />
      <Stack.Screen
        name="business/dashboard"
        options={{
          headerShown: true,
          title: 'My Business',
          headerTintColor: colors.text,
          headerStyle: { backgroundColor: colors.background },
        }}
      />
      <Stack.Screen name="profile/edit" options={{ headerShown: false }} />
      <Stack.Screen name="admin/index" options={{ headerShown: false }} />
      <Stack.Screen name="messages/index" options={{ headerShown: false }} />
      <Stack.Screen name="messages/[conversationId]" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <LanguageProvider>
          <AuthProvider>
            <StatusBar style="auto" />
            <AppNavigator />
          </AuthProvider>
        </LanguageProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
});
