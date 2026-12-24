import { useLocalSearchParams } from "expo-router";

import { DeckDetails } from "@/components/deck-details";
import { useAuth } from "@/src/auth/AuthContext";

export default function DeckScreen() {
  const { session } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  return session && <DeckDetails key={id} userId={session.user.id} id={id} />;
}
