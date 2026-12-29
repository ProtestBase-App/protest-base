import { getLocales } from 'expo-localization';

interface VersionScreenStrings {
  updateRequired: {
    title: string;
    defaultMessage: string;
    buttonText: string;
  };
  updatePrompt: {
    title: string;
    defaultMessage: string;
    buttonText: string;
    laterText: string;
  };
  maintenance: {
    title: string;
    defaultMessage: string;
  };
}

type SupportedLanguage = 'en' | 'fr' | 'nl';

const translations: Record<SupportedLanguage, VersionScreenStrings> = {
  en: {
    updateRequired: {
      title: 'Update Required',
      defaultMessage:
        'A new version of ProtestBase is available. Please update to continue using the app.',
      buttonText: 'Update Now',
    },
    updatePrompt: {
      title: 'Update Available',
      defaultMessage: 'A new version of ProtestBase is available with improvements and bug fixes.',
      buttonText: 'Update Now',
      laterText: 'Later',
    },
    maintenance: {
      title: 'Under Maintenance',
      defaultMessage: "We're performing scheduled maintenance. Please check back soon.",
    },
  },
  fr: {
    updateRequired: {
      title: 'Mise à jour requise',
      defaultMessage:
        "Une nouvelle version de ProtestBase est disponible. Veuillez mettre à jour pour continuer à utiliser l'application.",
      buttonText: 'Mettre à jour',
    },
    updatePrompt: {
      title: 'Mise à jour disponible',
      defaultMessage:
        'Une nouvelle version de ProtestBase est disponible avec des améliorations et des corrections de bugs.',
      buttonText: 'Mettre à jour',
      laterText: 'Plus tard',
    },
    maintenance: {
      title: 'En maintenance',
      defaultMessage: 'Nous effectuons une maintenance planifiée. Veuillez réessayer plus tard.',
    },
  },
  nl: {
    updateRequired: {
      title: 'Update vereist',
      defaultMessage:
        'Er is een nieuwe versie van ProtestBase beschikbaar. Gelieve te updaten om de app te blijven gebruiken.',
      buttonText: 'Nu updaten',
    },
    updatePrompt: {
      title: 'Update beschikbaar',
      defaultMessage:
        'Er is een nieuwe versie van ProtestBase beschikbaar met verbeteringen en bugfixes.',
      buttonText: 'Nu updaten',
      laterText: 'Later',
    },
    maintenance: {
      title: 'In onderhoud',
      defaultMessage: 'We voeren gepland onderhoud uit. Probeer het later opnieuw.',
    },
  },
};

export function getDeviceLanguage(): SupportedLanguage {
  const supportedLanguages: SupportedLanguage[] = ['en', 'fr', 'nl'];
  const localeCode = getLocales()[0]?.languageCode;

  if (localeCode && supportedLanguages.includes(localeCode as SupportedLanguage)) {
    return localeCode as SupportedLanguage;
  }

  return 'en';
}

export function getVersionScreenStrings(): VersionScreenStrings {
  const language = getDeviceLanguage();
  return translations[language];
}
