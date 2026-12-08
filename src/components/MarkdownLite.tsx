// 极简 Markdown 渲染：支持 ## 标题、- 列表、**加粗**
import { Text, View } from "react-native";
import React from "react";

export function MarkdownLite({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <View className="gap-1">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <View key={i} className="h-1" />;
        if (trimmed.startsWith("## ")) {
          return (
            <Text key={i} className="mt-3 text-[15px] font-medium text-ink dark:text-slate-100">
              {trimmed.slice(3)}
            </Text>
          );
        }
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          return (
            <View key={i} className="flex-row pl-1">
              <Text className="mr-1.5 text-brand">•</Text>
              <Text className="flex-1 text-sm leading-6 text-ink-soft dark:text-slate-300">
                {renderBold(trimmed.slice(2))}
              </Text>
            </View>
          );
        }
        return (
          <Text key={i} className="text-sm leading-6 text-ink-soft dark:text-slate-300">
            {renderBold(trimmed)}
          </Text>
        );
      })}
    </View>
  );
}

function renderBold(text: string): React.ReactNode {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  if (parts.length === 1) return text;
  return parts.map((p, i) =>
    i % 2 === 1 ? (
      <Text key={i} className="font-medium text-ink dark:text-slate-100">
        {p}
      </Text>
    ) : (
      <Text key={i}>{p}</Text>
    ),
  );
}
