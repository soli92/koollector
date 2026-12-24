import { Stack, useLocalSearchParams } from "expo-router";

import { CardDetails } from "@/components/card-details";
import { useAuth } from "@/src/auth/AuthContext";

export default function CardScreen() {
  const { session } = useAuth();
  const { oracleId, cardId, name } = useLocalSearchParams<Record<string, string>>();
  if (!session || !oracleId) return null;
  return (
    <>
      <Stack.Screen options={{ title: name }} />
      <CardDetails userId={session.user.id} oracleId={oracleId} cardId={cardId} name={name} />
    </>
  );
}
