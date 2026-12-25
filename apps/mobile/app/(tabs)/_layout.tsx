import { Tabs } from "expo-router";

import { BottomBar } from "@/components/navigation";
import { useAuth } from "@/src/auth/AuthContext";
import { SyncProvider } from "@/src/sync/SyncContext";
import { t } from "@/src/i18n/t";

export default function SectionsLayout() {
  const { session } = useAuth();
  if (!session) return null;
  return (
    // La chiave azzera le sezioni se cambia l'account.
    <SyncProvider key={session.user.id} userId={session.user.id}>
      <Tabs screenOptions={{ headerShown: false }} tabBar={() => <BottomBar />}>
        <Tabs.Screen name="index" options={{ title: t`Collezione` }} />
        <Tabs.Screen name="decks" options={{ title: t`Mazzi` }} />
        <Tabs.Screen name="play" options={{ title: t`Partita` }} />
        <Tabs.Screen name="profile" options={{ title: t`Profilo` }} />
        <Tabs.Screen name="settings" options={{ title: t`Impostazioni` }} />
      </Tabs>
    </SyncProvider>
  );
}
