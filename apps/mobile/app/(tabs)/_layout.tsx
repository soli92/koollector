import { Tabs } from "expo-router";

import { BottomBar } from "@/components/navigation";
import { useAuth } from "@/src/auth/AuthContext";
import { SyncProvider } from "@/src/sync/SyncContext";

export default function SectionsLayout() {
  const { session } = useAuth();
  if (!session) return null;
  return (
    // La chiave azzera le sezioni se cambia l'account.
    <SyncProvider key={session.user.id} userId={session.user.id}>
      <Tabs screenOptions={{ headerShown: false }} tabBar={() => <BottomBar />}>
        <Tabs.Screen name="index" options={{ title: "Collezione" }} />
        <Tabs.Screen name="decks" options={{ title: "Mazzi" }} />
        <Tabs.Screen name="profile" options={{ title: "Profilo" }} />
        <Tabs.Screen name="settings" options={{ title: "Impostazioni" }} />
      </Tabs>
    </SyncProvider>
  );
}
