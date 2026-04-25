import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { I18nManager } from 'react-native';

export type LangCode = 'en' | 'ar' | 'fr';

export interface Language {
  code: LangCode;
  name: string;         // display name in its own language
  nameEn: string;       // display name in English
  flag: string;
  rtl: boolean;
}

export const LANGUAGES: Language[] = [
  { code: 'en', name: 'English',  nameEn: 'English', flag: '🇬🇧', rtl: false },
  { code: 'ar', name: 'العربية', nameEn: 'Arabic',  flag: '🇸🇩', rtl: true  },
  { code: 'fr', name: 'Français', nameEn: 'French',  flag: '🇫🇷', rtl: false },
];

// ── Translations ──────────────────────────────────────────────────────────────
// Add more keys here as the app grows.
type TranslationKey =
  | 'home' | 'search' | 'map' | 'saved' | 'profile'
  | 'myAccount' | 'settings' | 'myFavorites' | 'recentViews'
  | 'notifications' | 'language' | 'editProfile' | 'privacySecurity'
  | 'helpSupport' | 'aboutDakakeen' | 'signOut'
  | 'myBusiness' | 'addProduct' | 'analytics' | 'inviteBusiness' | 'subscription'
  | 'savedShops' | 'savedItems' | 'reviews'
  | 'following' | 'shops' | 'products';

type Translations = Record<TranslationKey, string>;

const translations: Record<LangCode, Translations> = {
  en: {
    home: 'Home', search: 'Search', map: 'Map', saved: 'Saved', profile: 'Profile',
    myAccount: 'My Account', settings: 'Settings',
    myFavorites: 'My Favorites', recentViews: 'Recent Views',
    notifications: 'Notifications', language: 'Language',
    editProfile: 'Edit Profile', privacySecurity: 'Privacy & Security',
    helpSupport: 'Help & Support', aboutDakakeen: 'About Dakakeen', signOut: 'Sign Out',
    myBusiness: 'My Business', addProduct: 'Add Product', analytics: 'Analytics',
    inviteBusiness: 'Invite a Business', subscription: 'Subscription',
    savedShops: 'Saved Shops', savedItems: 'Saved Items', reviews: 'Reviews',
    following: 'Following', shops: 'Shops', products: 'Products',
  },
  ar: {
    home: 'الرئيسية', search: 'بحث', map: 'الخريطة', saved: 'المحفوظة', profile: 'الحساب',
    myAccount: 'حسابي', settings: 'الإعدادات',
    myFavorites: 'المفضلة', recentViews: 'المشاهدات الأخيرة',
    notifications: 'الإشعارات', language: 'اللغة',
    editProfile: 'تعديل الملف الشخصي', privacySecurity: 'الخصوصية والأمان',
    helpSupport: 'المساعدة والدعم', aboutDakakeen: 'عن دكاكين', signOut: 'تسجيل الخروج',
    myBusiness: 'متجري', addProduct: 'إضافة منتج', analytics: 'الإحصائيات',
    inviteBusiness: 'دعوة متجر', subscription: 'الاشتراك',
    savedShops: 'المتاجر المحفوظة', savedItems: 'العناصر المحفوظة', reviews: 'التقييمات',
    following: 'المتابَعون', shops: 'المتاجر', products: 'المنتجات',
  },
  fr: {
    home: 'Accueil', search: 'Recherche', map: 'Carte', saved: 'Sauvegardés', profile: 'Profil',
    myAccount: 'Mon compte', settings: 'Paramètres',
    myFavorites: 'Mes favoris', recentViews: 'Vus récemment',
    notifications: 'Notifications', language: 'Langue',
    editProfile: 'Modifier le profil', privacySecurity: 'Confidentialité et sécurité',
    helpSupport: 'Aide et assistance', aboutDakakeen: 'À propos de Dakakeen', signOut: 'Se déconnecter',
    myBusiness: 'Mon commerce', addProduct: 'Ajouter un produit', analytics: 'Statistiques',
    inviteBusiness: 'Inviter un commerce', subscription: 'Abonnement',
    savedShops: 'Boutiques sauvegardées', savedItems: 'Articles sauvegardés', reviews: 'Avis',
    following: 'Abonnements', shops: 'Boutiques', products: 'Produits',
  },
};

// ── Context ───────────────────────────────────────────────────────────────────
interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => Promise<void>;
  t: (key: TranslationKey) => string;
}

const STORAGE_KEY = '@dakakeen_language';

const LanguageContext = createContext<LanguageContextType | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLang] = useState<Language>(LANGUAGES[0]); // default English

  // Load saved preference on mount
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then(code => {
      if (code) {
        const found = LANGUAGES.find(l => l.code === code);
        if (found) {
          setLang(found);
          // Apply RTL layout direction if needed
          if (I18nManager.isRTL !== found.rtl) {
            I18nManager.forceRTL(found.rtl);
          }
        }
      }
    });
  }, []);

  const setLanguage = useCallback(async (lang: Language) => {
    setLang(lang);
    await AsyncStorage.setItem(STORAGE_KEY, lang.code);
    // RTL requires an app restart to take effect properly;
    // we set the flag here so it applies on next launch.
    if (I18nManager.isRTL !== lang.rtl) {
      I18nManager.forceRTL(lang.rtl);
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey) => translations[language.code][key] ?? key,
    [language.code],
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
