import { Link, Stack } from "expo-router";
import { Text, View } from "react-native";

export default function NotFound() {
  return (
    <>
      <Stack.Screen options={{ title: "页面不存在" }} />
      <View className="flex-1 items-center justify-center bg-slate-50 dark:bg-slate-900">
        <Text className="text-4xl">🤔</Text>
        <Text className="mt-3 text-sm text-slate-400">这个页面不存在</Text>
        <Link href="/" className="mt-4 rounded-full bg-brand px-4 py-2">
          <Text className="text-sm text-white">回到明细</Text>
        </Link>
      </View>
    </>
  );
}
