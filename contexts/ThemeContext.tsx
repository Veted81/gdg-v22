import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeColor = 'negro' | 'offwhite' | 'navy' | 'grafite' | 'pink';

type ThemeColors = {
  background: string;
  text: string;
  textSecondary: string;
  card: string;
};

const THEMES: Record<ThemeColor, ThemeColors> = {
  negro: {
    background: '#0D0D0D',
    text: '#FFFFFF',
    textSecondary: '#888888',
    card: '#1A1A1A',
  },
  offwhite: {
    background: '#F5F5F0',
    text: '#1A1A1A',
    textSecondary: '#666666',
    card: '#FFFFFF',
  },
  navy: {
    background: '#1A1A2E',
    text: '#FFFFFF',
    textSecondary: '#888888',
    card: '#2A2A3E',
  },
  grafite: {
    background: '#2D2D2D',
    text: '#FFFFFF',
    textSecondary: '#AAAAAA',
    card: '#3D3D3D',
  },
  pink: {
    background: '#FFE4EC',
    text: '#1A1A1A',
    textSecondary: '#666666',
    card: '#FFFFFF',
  },
};

const THEME_LABELS: Record<ThemeColor, string> = {
  negro: 'Negro',
  offwhite: 'Off White',
  navy: 'Navy',
  grafite: 'Grafite',
  pink: 'Pink',
};

type ThemeContextType = {
  theme: ThemeColor;
  colors: ThemeColors;
  setTheme: (theme: ThemeColor) => void;
  themeOptions: { key: ThemeColor; label: string; color: string }[];
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeColor>('negro');

  useEffect(() => {
    AsyncStorage.getItem('gdg_theme').then((saved) => {
      if (saved && THEMES[saved as ThemeColor]) {
        setThemeState(saved as ThemeColor);
      }
    });
  }, []);

  const setTheme = (newTheme: ThemeColor) => {
    setThemeState(newTheme);
    AsyncStorage.setItem('gdg_theme', newTheme);
  };

  const themeOptions = Object.keys(THEMES).map((key) => ({
    key: key as ThemeColor,
    label: THEME_LABELS[key as ThemeColor],
    color: THEMES[key as ThemeColor].background,
  }));

  return (
    <ThemeContext.Provider value={{
      theme,
      colors: THEMES[theme],
      setTheme,
      themeOptions,
    }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
