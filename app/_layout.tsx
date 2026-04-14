import 'react-native-gesture-handler';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native';
import { AuthProvider } from '../src/contexts/AuthContext';
import { colors } from '../src/constants/theme';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AuthProvider>
          <StatusBar style="auto" />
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
            <Stack.Screen
              name="business/dashboard"
              options={{
                headerShown: true,
                title: 'My Business',
                headerTintColor: colors.text,
                headerStyle: { backgroundColor: colors.background },
              }}
            />
            <Stack.Screen
              name="admin/index"
              options={{ headerShown: false }}
            />
          </Stack>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
