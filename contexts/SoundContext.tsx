import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Audio } from 'expo-av';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

type SoundType = 'notification' | 'success' | 'message' | 'tap' | 'chime';

type SoundContextType = {
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  playSound: (type: SoundType) => Promise<void>;
};

const SoundContext = createContext<SoundContextType>({
  soundEnabled: true,
  setSoundEnabled: () => {},
  playSound: async () => {},
});

export function SoundProvider({ children }: { children: React.ReactNode }) {
  const [soundEnabled, setSoundEnabledState] = useState(true);
  const [isReady, setIsReady] = useState(false);
  const lastSoundTime = useRef(0);
  const soundRef = useRef<Audio.Sound | null>(null);

  // Carregar preferência salva
  useEffect(() => {
    const loadPreference = async () => {
      try {
        const saved = await AsyncStorage.getItem('sound_enabled');
        if (saved !== null) {
          setSoundEnabledState(saved === 'true');
        }
        
        // Configurar modo de áudio
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          staysActiveInBackground: false,
          shouldDuckAndroid: true,
        });
      } catch (err) {
        // Ignorar
      }
      setIsReady(true);
    };
    loadPreference();
  }, []);

  const setSoundEnabled = useCallback(async (enabled: boolean) => {
    setSoundEnabledState(enabled);
    try {
      await AsyncStorage.setItem('sound_enabled', enabled.toString());
    } catch (err) {
      // Ignorar
    }
  }, []);

  const playSound = useCallback(async (type: SoundType) => {
    // Evitar sons muito frequentes
    const now = Date.now();
    if (now - lastSoundTime.current < 500) return;
    lastSoundTime.current = now;

    // Sempre vibrar primeiro
    try {
      switch (type) {
        case 'notification':
        case 'chime':
        case 'message':
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          break;
        case 'success':
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          break;
        case 'tap':
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          break;
      }
    } catch (err) {
      // Haptics pode falhar em simulador
    }

    // Se som desabilitado ou é tap, parar aqui
    if (!soundEnabled || type === 'tap') return;

    // Tentar tocar som
    try {
      // Limpar som anterior se existir
      if (soundRef.current) {
        await soundRef.current.unloadAsync();
        soundRef.current = null;
      }

      // Som de "ding" curto - uma nota só
      // Usando som bem curto do freesound (domínio público)
      const soundUrl = 'https://freesound.org/data/previews/411/411089_5121236-lq.mp3';
      
      const { sound } = await Audio.Sound.createAsync(
        { uri: soundUrl },
        { shouldPlay: true, volume: 1.0 }
      );
      
      soundRef.current = sound;
      
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          sound.unloadAsync();
          soundRef.current = null;
        }
      });

      console.log('🔔 Ding!');
    } catch (err) {
      console.log('📳 Som falhou, usando apenas vibração');
    }
  }, [soundEnabled]);

  if (!isReady) {
    return null;
  }

  return (
    <SoundContext.Provider value={{ soundEnabled, setSoundEnabled, playSound }}>
      {children}
    </SoundContext.Provider>
  );
}

export function useSound() {
  return useContext(SoundContext);
}
