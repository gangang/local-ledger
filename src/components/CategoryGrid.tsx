import { FlatList, Pressable, Text, View } from "react-native";
import type { Category } from "@/db/types";
import { softTint } from "@/lib/color";

export function CategoryGrid({
  categories,
  selectedId,
  onSelect,
}: {
  categories: Category[];
  selectedId: number | null;
  onSelect: (c: Category) => void;
}) {
  return (
    <FlatList
      data={categories}
      keyExtractor={(c) => String(c.id)}
      numColumns={4}
      scrollEnabled={false}
      columnWrapperStyle={{ gap: 8 }}
      contentContainerStyle={{ gap: 12 }}
      renderItem={({ item }) => {
        const active = item.id === selectedId;
        return (
          <Pressable onPress={() => onSelect(item)} className="flex-1 items-center" style={{ maxWidth: "25%" }}>
            <View
              className="h-14 w-14 items-center justify-center rounded-2xl"
              style={active ? { backgroundColor: item.color } : { backgroundColor: softTint(item.color) }}
            >
              <Text className="text-2xl">{item.icon}</Text>
            </View>
            <Text
              className={`mt-2 text-xs ${active ? "font-medium" : "text-muted"}`}
              style={active ? { color: item.color } : undefined}
            >
              {item.name}
            </Text>
          </Pressable>
        );
      }}
    />
  );
}
