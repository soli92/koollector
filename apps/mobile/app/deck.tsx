import { useLocalSearchParams, useRouter } from "expo-router";

import { DeckDetails } from "@/components/deck-details";
import { useAuth } from "@/src/auth/AuthContext";

export default function DeckScreen() {
  const { session } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  if (!session) return null;
  return (
    <DeckDetails
      key={id}
      userId={session.user.id}
      id={id}
      onRemoved={() => (router.canGoBack() ? router.back() : router.replace("/decks"))}
    />
  );
}
