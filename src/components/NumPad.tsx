import { Pressable, Text, View } from "react-native";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"];

export function NumPad({
  onKey,
}: {
  onKey: (key: string) => void;
}) {
  return (
    <View className="gap-2">
      {[0, 1, 2, 3].map((row) => (
        <View key={row} className="flex-row gap-2">
          {KEYS.slice(row * 3, row * 3 + 3).map((k) => (
            <Key key={k} label={k} onPress={() => onKey(k)} />
          ))}
        </View>
      ))}
    </View>
  );
}

function Key({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className="h-14 flex-1 items-center justify-center rounded-2xl bg-white active:bg-brand-soft dark:bg-slate-800 dark:active:bg-slate-700"
    >
      <Text className="text-2xl font-normal text-ink dark:text-slate-100">{label === "del" ? "⌫" : label}</Text>
    </Pressable>
  );
}

/** 计算器式金额输入（字符串处理，最多两位小数） */
export function applyNumKey(current: string, key: string): string {
  if (key === "del") return current.slice(0, -1);
  if (key === ".") {
    if (current.includes(".")) return current;
    return current === "" ? "0." : current + ".";
  }
  if (current.includes(".") && current.split(".")[1].length >= 2) return current;
  if (current === "0" && key !== ".") return key;
  const next = current + key;
  if (next.replace(".", "").length > 9) return current;
  return next;
}
