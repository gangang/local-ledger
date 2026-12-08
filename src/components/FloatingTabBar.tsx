import React from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type TabKey = "index" | "stats" | "ai" | "settings";

const TABS: Array<{ key: TabKey; route: string; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { key: "index", route: "/", label: "明细", icon: "list" },
  { key: "stats", route: "/stats", label: "图表", icon: "bar-chart" },
  { key: "ai", route: "/ai", label: "AI", icon: "sparkles" },
  { key: "settings", route: "/settings", label: "我的", icon: "person" },
];

// ---- 布局常量：所有元素相对同一个内容容器定位 ----
const TAB_W = 60; // 单个 Tab 宽度
const CENTER_GAP = 64; // 中间凸起按钮占据的额外宽度
const BAR_H = 64; // 胶囊栏高度
const FAB_SIZE = 56; // 凸起 + 按钮尺寸
const CONTENT_W = TAB_W * 4 + CENTER_GAP; // 内容总宽

const ACTIVE_COLOR = "#4f7cff";
const INACTIVE_COLOR = "#94a3b8";

/** 悬浮圆角底部菜单栏：选中项图标与文字变色，中间凸起 + 按钮 */
export function FloatingTabBar(_props?: Record<string, unknown>) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();

  const activeIndex = (() => {
    if (pathname.startsWith("/stats")) return 1;
    if (pathname.startsWith("/ai")) return 2;
    if (pathname.startsWith("/settings")) return 3;
    return 0;
  })();

  const leftTabs = TABS.slice(0, 2);
  const rightTabs = TABS.slice(2);

  return (
    <View
      pointerEvents="box-none"
      className="absolute left-0 right-0 items-center"
      style={{ bottom: Math.max(insets.bottom, 8) + 6 }}
    >
      <View
        className="flex-row items-center rounded-full bg-white dark:bg-slate-800"
        style={{
          height: BAR_H,
          paddingHorizontal: 8,
          shadowColor: "#0f172a",
          shadowOpacity: 0.12,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: 8 },
          elevation: 10,
        }}
      >
        <View className="relative flex-row items-center" style={{ width: CONTENT_W, height: BAR_H }}>
          {leftTabs.map((tab, i) => (
            <TabItem key={tab.key} tab={tab} active={activeIndex === i} />
          ))}

          {/* 中间留白，给凸起按钮 */}
          <View style={{ width: CENTER_GAP }} />

          {rightTabs.map((tab, i) => (
            <TabItem key={tab.key} tab={tab} active={activeIndex === i + 2} />
          ))}

          {/* 凸起 + 按钮：水平精确居中于中间 GAP */}
          <Pressable
            onPress={() => router.push("/add")}
            className="absolute items-center justify-center rounded-full border-4 border-white bg-brand dark:border-slate-800"
            style={{
              width: FAB_SIZE,
              height: FAB_SIZE,
              left: TAB_W * 2 + CENTER_GAP / 2 - FAB_SIZE / 2,
              top: -(FAB_SIZE - BAR_H) / 2 - 4,
              shadowColor: "#4f7cff",
              shadowOpacity: 0.4,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 6 },
              elevation: 8,
            }}
            hitSlop={8}
          >
            <Text className="text-[30px] font-light leading-[38px] text-white">+</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function TabItem({
  tab,
  active,
}: {
  tab: (typeof TABS)[number];
  active: boolean;
}) {
  const color = active ? ACTIVE_COLOR : INACTIVE_COLOR;
  return (
    <Pressable
      onPress={() => router.navigate(tab.route as never)}
      className="items-center justify-center"
      style={{ width: TAB_W, height: BAR_H }}
      hitSlop={4}
    >
      <Ionicons name={tab.icon} size={22} color={color} />
      <Text style={{ color }} className={`mt-0.5 text-[10px] ${active ? "font-semibold" : "font-normal"}`}>
        {tab.label}
      </Text>
    </Pressable>
  );
}
