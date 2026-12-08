import React from "react";
import { View } from "react-native";
import { Tabs } from "expo-router";
import { FloatingTabBar } from "@/components/FloatingTabBar";

export default function TabsLayout() {
  return (
    <View className="flex-1 bg-canvas dark:bg-slate-900">
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={(props) => <FloatingTabBar {...props} />}
      >
        <Tabs.Screen name="index" options={{ title: "明细" }} />
        <Tabs.Screen name="stats" options={{ title: "图表" }} />
        <Tabs.Screen name="ai" options={{ title: "AI" }} />
        <Tabs.Screen name="settings" options={{ title: "我的" }} />
      </Tabs>
    </View>
  );
}
