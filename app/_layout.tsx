import "../global.css";
import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { runMigrations } from "@/db";
import { seedIfEmpty } from "@/db/seed";
import { useAiStore } from "@/ai/useAiStore";

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const refreshAi = useAiStore((s) => s.refresh);

  useEffect(() => {
    (async () => {
      try {
        runMigrations();
        seedIfEmpty();
      } catch (e) {
        console.warn("[db init]", e);
      }
      await refreshAi();
      setReady(true);
    })();
  }, [refreshAi]);

  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center bg-white dark:bg-slate-900">
        <Text className="text-3xl">📒</Text>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add" options={{ presentation: "modal" }} />
        <Stack.Screen name="tx/[id]" options={{ presentation: "modal" }} />
      </Stack>
    </SafeAreaProvider>
  );
}
