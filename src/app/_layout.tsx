import {
    DarkTheme,
    DefaultTheme,
    ThemeProvider,
} from "@react-navigation/native";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import { MaterialIcons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import "react-native-reanimated";

import { ConfirmDialogProvider } from "@/components/ConfirmDialogProvider";
import { UpdateHandler } from "@/components/UpdateHandler";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { AuthProvider, useAuth } from "@/hooks/useAuth";

// Impede que a Splash Screen feche sozinha antes de estarmos prontos
SplashScreen.preventAutoHideAsync().catch(() => {
  /* ignore */
});

export const unstable_settings = {
  anchor: "(tabs)",
};

export function getAuthRedirect(
  loading: boolean,
  hasUser: boolean,
  firstSegment: string | undefined,
  allowGuestTestAccess = false,
  secondSegment?: string,
): string | null {
  if (loading) return null;

  const publicRoutes = ["auth", "privacy", "delete-account", "legal", "help"];
  const isPublicRoute = firstSegment
    ? publicRoutes.includes(firstSegment)
    : false;
  const inAuthGroup = firstSegment === "auth";
  // A tela de redefinição é aberta pelo link do e-mail já com uma sessão
  // de recuperação ativa; ela não pode ser redirecionada para a área
  // logada antes de a nova senha ser definida.
  const isResetPasswordRoute =
    inAuthGroup && secondSegment === "reset-password";

  if (!hasUser && !isPublicRoute && !allowGuestTestAccess) return "/auth/login";
  if (hasUser && inAuthGroup && !isResetPasswordRoute) return "/(tabs)";

  return null;
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const [appIsReady, setAppIsReady] = useState(false);
  const allowGuestTestAccess =
    __DEV__ && process.env.EXPO_PUBLIC_ALLOW_GUEST_TEST_ACCESS === "true";

  useEffect(() => {
    // useSegments tipa o retorno como tupla de comprimento fixo; tratar
    // como lista permite acessar o segundo segmento com segurança.
    const routeSegments: readonly string[] = segments;
    const redirectTo = getAuthRedirect(
      loading,
      Boolean(user),
      routeSegments[0],
      allowGuestTestAccess,
      routeSegments[1],
    );

    if (redirectTo) {
      router.replace(redirectTo);
    }

    // Sinaliza que a lógica de auth terminou
    setAppIsReady(!loading);
  }, [user, loading, segments, router, allowGuestTestAccess]);

  useEffect(() => {
    if (appIsReady) {
      // Oculta a splash screen quando o roteamento inicial estiver decidido
      SplashScreen.hideAsync().catch(() => {
        /* ignore */
      });
    }
  }, [appIsReady]);

  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="auth/login" options={{ headerShown: false }} />
        <Stack.Screen name="auth/register" options={{ headerShown: false }} />
        <Stack.Screen name="auth/reset-password" options={{ headerShown: false }} />
        <Stack.Screen name="donate/new" options={{ headerShown: false }} />
        <Stack.Screen name="donate/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="legal/terms" options={{ headerShown: false }} />
        <Stack.Screen name="legal/privacy" options={{ headerShown: false }} />
        <Stack.Screen name="privacy" options={{ headerShown: false }} />
        <Stack.Screen name="delete-account" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ headerShown: false }} />
        <Stack.Screen name="help" options={{ headerShown: false }} />
        <Stack.Screen
          name="admin/warehouses"
          options={{ title: "Galpões", headerShown: false }}
        />
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  // Precarrega a fonte da familia de icones antes de exibir a UI web/PWA.
  // Sem isso, o browser pode renderizar quadrados em lugar dos glifos.
  const [iconsLoaded, iconsError] = useFonts(MaterialIcons.font);
  if (!iconsLoaded && !iconsError) return null;

  return (
    <AuthProvider>
      <ConfirmDialogProvider>
        <UpdateHandler />
        <RootLayoutNav />
      </ConfirmDialogProvider>
    </AuthProvider>
  );
}
