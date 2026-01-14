import * as Notifications from 'expo-notifications';
import { Platform, Vibration } from 'react-native';
import { supabase } from './supabase';

// Cores para cada tipo de notificação
export const NOTIFICATION_COLORS = {
  'new-event': '#FFC107',    // Amarelo - novo convite
  'response-go': '#4CAF50',  // Verde - confirmação
  'response-no': '#F44336',  // Vermelho - negação
  'response-maybe': '#FFC107', // Amarelo - talvez
  'quick-message': '#4CAF50', // Verde - mensagem rápida
};

// Configurar comportamento das notificações
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldVibrate: true,
  }),
});

// Atualizar badge do app
export async function updateBadgeCount(count: number) {
  try {
    await Notifications.setBadgeCountAsync(count);
  } catch (error) {
    console.log('Erro ao atualizar badge:', error);
  }
}

// Incrementar badge
export async function incrementBadge() {
  try {
    const currentBadge = await Notifications.getBadgeCountAsync();
    await Notifications.setBadgeCountAsync(currentBadge + 1);
  } catch (error) {
    console.log('Erro ao incrementar badge:', error);
  }
}

// Limpar badge
export async function clearBadge() {
  try {
    await Notifications.setBadgeCountAsync(0);
  } catch (error) {
    console.log('Erro ao limpar badge:', error);
  }
}

// Vibrar o celular
export function vibratePhone(pattern?: number[]) {
  try {
    if (pattern) {
      Vibration.vibrate(pattern);
    } else {
      // Padrão: vibra 3 vezes curtas
      Vibration.vibrate([0, 200, 100, 200, 100, 200]);
    }
  } catch (error) {
    console.log('Erro ao vibrar:', error);
  }
}

export async function registerForPushNotifications(userId: string) {
  try {
    // Pedir permissão
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('Permissão de notificação negada');
      return null;
    }

    // Pegar token
    const token = await Notifications.getExpoPushTokenAsync({
      projectId: 'e0266a7e-83e9-4f0c-9918-068e90e4d551',
    });

    // Salvar token no Supabase
    if (token.data) {
      await supabase.from('devices').upsert({
        user_id: userId,
        push_token: token.data,
        platform: Platform.OS,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id',
      });
    }

    // Configurar canal Android
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'GDG Signals',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#4CAF50',
      });
    }

    return token.data;
  } catch (error) {
    console.log('Push notifications não configuradas');
    return null;
  }
}

export async function sendLocalNotification(
  title: string,
  body: string,
  type: keyof typeof NOTIFICATION_COLORS = 'new-event',
  data?: Record<string, any>
) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data: { ...data, type },
      color: NOTIFICATION_COLORS[type],
      vibrate: [0, 250, 250, 250],
    },
    trigger: null, // Imediato
  });
}
