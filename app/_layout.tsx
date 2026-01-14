import { useEffect, useCallback, useState, createContext, useContext } from 'react';
import { Stack, useRouter, useSegments, useRootNavigationState } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { useFrameworkReady } from '@/hooks/useFrameworkReady';
import { usePushNotifications, NotificationData } from '@/hooks/usePushNotifications';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { ThemeProvider } from "@/contexts/ThemeContext";
import { SoundProvider } from "@/contexts/SoundContext";
import 'react-native-url-polyfill/auto';

// Hook para verificar se navegação está pronta
function useNavigationReady() {
  const rootNavigationState = useRootNavigationState();
  return rootNavigationState?.key != null;
}

type PendingDeepLink = {
  code: string;
  inviter: string | null;
} | null;

type DeepLinkContextType = {
  pendingLink: PendingDeepLink;
  inviterUsername: string | null;
  clearPendingLink: () => void;
  setInviterUsername: (username: string | null) => void;
};

const DeepLinkContext = createContext<DeepLinkContextType>({
  pendingLink: null,
  inviterUsername: null,
  clearPendingLink: () => {},
  setInviterUsername: () => {},
});

export function useDeepLink() {
  return useContext(DeepLinkContext);
}

function useDeepLinkHandler(
  setPendingLink: (link: PendingDeepLink) => void,
  setInviterUsername: (username: string | null) => void
) {
  const router = useRouter();
  const { user, loading, needsUsername } = useAuth();
  const navigationReady = useNavigationReady();

  const handleDeepLink = useCallback((url: string) => {
    if (!url || loading || !navigationReady) return;

    const parsed = Linking.parse(url);

    if (parsed.path?.startsWith('event/') || parsed.path?.startsWith('e/')) {
      const code = parsed.path.replace('event/', '').replace('e/', '');
      const inviter = parsed.queryParams?.inviter as string | undefined;

      if (code) {
        if (inviter) {
          setInviterUsername(inviter);
        }

        if (user) {
          if (needsUsername) {
            setPendingLink({ code, inviter: inviter || null });
            router.push('/setup-username');
          } else {
            router.push({
              pathname: `/event/${code}`,
              params: inviter ? { inviter } : undefined,
            });
          }
        } else {
          setPendingLink({ code, inviter: inviter || null });
          router.push('/login');
        }
      }
    }
  }, [router, user, loading, needsUsername, navigationReady, setPendingLink, setInviterUsername]);

  useEffect(() => {
    const subscription = Linking.addEventListener('url', (event) => {
      handleDeepLink(event.url);
    });

    Linking.getInitialURL().then((url) => {
      if (url) {
        handleDeepLink(url);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [handleDeepLink]);
}

function usePendingLinkNavigation(
  pendingLink: PendingDeepLink,
  clearPendingLink: () => void
) {
  const router = useRouter();
  const { user, loading, needsUsername } = useAuth();
  const navigationReady = useNavigationReady();

  useEffect(() => {
    if (!loading && navigationReady && user && !needsUsername && pendingLink) {
      const { code, inviter } = pendingLink;
      clearPendingLink();
      router.push({
        pathname: `/event/${code}`,
        params: inviter ? { inviter } : undefined,
      });
    }
  }, [user, loading, needsUsername, pendingLink, clearPendingLink, router, navigationReady]);
}

function RootLayoutNav() {
  const router = useRouter();
  const { user } = useAuth();
  const [pendingLink, setPendingLink] = useState<PendingDeepLink>(null);
  const [inviterUsername, setInviterUsername] = useState<string | null>(null);

  const clearPendingLink = useCallback(() => {
    setPendingLink(null);
  }, []);

  const handleNotificationReceived = useCallback((notification: Notifications.Notification) => {
    console.log('Notification received:', notification);
  }, []);

  const handleNotificationResponse = useCallback((response: Notifications.NotificationResponse) => {
    const data = response.notification.request.content.data as NotificationData;
    if (data?.eventCode) {
      router.push(`/event/${data.eventCode}`);
    }
  }, [router]);

  usePushNotifications({
    userId: user?.id ?? null,
    onNotificationReceived: handleNotificationReceived,
    onNotificationResponse: handleNotificationResponse,
  });

  useDeepLinkHandler(setPendingLink, setInviterUsername);
  usePendingLinkNavigation(pendingLink, clearPendingLink);

  return (
    <DeepLinkContext.Provider
      value={{
        pendingLink,
        inviterUsername,
        clearPendingLink,
        setInviterUsername,
      }}
    >
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="setup-username" options={{ headerShown: false }} />
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="create" options={{ headerShown: false }} />
        <Stack.Screen name="respond" options={{ headerShown: false }} />
        <Stack.Screen name="profile" options={{ headerShown: false }} />
        <Stack.Screen name="event/[code]" options={{ headerShown: false }} />
        <Stack.Screen name="+not-found" />
      </Stack>
      <StatusBar style="light" />
    </DeepLinkContext.Provider>
  );
}

export default function RootLayout() {
  useFrameworkReady();

  return (
    <AuthProvider>
      <LanguageProvider>
        <ThemeProvider>
          <SoundProvider>
            <RootLayoutNav />
          </SoundProvider>
        </ThemeProvider>
      </LanguageProvider>
    </AuthProvider>
  );
}
