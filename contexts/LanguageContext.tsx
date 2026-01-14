import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { translations, Language, ORIGINAL_SLOGAN } from '@/lib/translations';

type LanguageContextType = {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: keyof typeof translations.pt) => string;
  keepOriginalSlogan: boolean;
  setKeepOriginalSlogan: (keep: boolean) => void;
  getSlogan: () => string;
  showSloganPrompt: boolean;
  setShowSloganPrompt: (show: boolean) => void;
  pendingLanguage: Language | null;
  confirmLanguageChange: (translateSlogan: boolean) => void;
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('pt');
  const [keepOriginalSlogan, setKeepOriginalSloganState] = useState(true);
  const [showSloganPrompt, setShowSloganPrompt] = useState(false);
  const [pendingLanguage, setPendingLanguage] = useState<Language | null>(null);

  useEffect(() => {
    loadPreferences();
  }, []);

  const loadPreferences = async () => {
    try {
      const savedLang = await AsyncStorage.getItem('gdg_language');
      if (savedLang && (savedLang === 'pt' || savedLang === 'en' || savedLang === 'es')) {
        setLanguageState(savedLang as Language);
      }
      
      const savedSlogan = await AsyncStorage.getItem('gdg_keep_original_slogan');
      if (savedSlogan !== null) {
        setKeepOriginalSloganState(savedSlogan === 'true');
      }
    } catch (err) {
      console.log('Erro ao carregar preferências:', err);
    }
  };

  const setLanguage = async (lang: Language) => {
    // Se está mudando para um idioma diferente, mostrar prompt
    if (lang !== language) {
      setPendingLanguage(lang);
      setShowSloganPrompt(true);
    }
  };

  const confirmLanguageChange = async (translateSlogan: boolean) => {
    if (!pendingLanguage) return;
    
    try {
      await AsyncStorage.setItem('gdg_language', pendingLanguage);
      await AsyncStorage.setItem('gdg_keep_original_slogan', (!translateSlogan).toString());
      
      setLanguageState(pendingLanguage);
      setKeepOriginalSloganState(!translateSlogan);
      setPendingLanguage(null);
      setShowSloganPrompt(false);
    } catch (err) {
      console.log('Erro ao salvar idioma:', err);
    }
  };

  const setKeepOriginalSlogan = async (keep: boolean) => {
    try {
      await AsyncStorage.setItem('gdg_keep_original_slogan', keep.toString());
      setKeepOriginalSloganState(keep);
    } catch (err) {
      console.log('Erro ao salvar preferência de slogan:', err);
    }
  };

  const t = (key: keyof typeof translations.pt): string => {
    return translations[language][key] || translations.pt[key] || key;
  };

  const getSlogan = (): string => {
    if (keepOriginalSlogan) {
      return ORIGINAL_SLOGAN;
    }
    return translations[language].slogan;
  };

  return (
    <LanguageContext.Provider value={{ 
      language, 
      setLanguage, 
      t, 
      keepOriginalSlogan, 
      setKeepOriginalSlogan,
      getSlogan,
      showSloganPrompt,
      setShowSloganPrompt,
      pendingLanguage,
      confirmLanguageChange,
    }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage deve ser usado dentro de LanguageProvider');
  }
  return context;
}
