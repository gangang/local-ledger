import React, { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack } from "expo-router";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { exportBackup, importBackup, transactionsToCsv, type BackupPayload } from "@/db/repo/backup";
import { listAccounts } from "@/db/repo/accounts";
import { listCategories } from "@/db/repo/categories";
import { monthSummary } from "@/db/repo/transactions";
import { bumpDataVersion } from "@/lib/dataVersion";
import { seedIfEmpty } from "@/db/seed";
import { thisMonth } from "@/lib/date";

export default function ExportScreen() {
  const [busy, setBusy] = useState<string | null>(null);

  const writeAndShare = useCallback(async (filename: string, content: string, mime: string) => {
    const fileUri = `${FileSystem.cacheDirectory}${filename}`;
    await FileSystem.writeAsStringAsync(fileUri, content, { encoding: FileSystem.EncodingType.UTF8 });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri, { mimeType: mime, dialogTitle: filename });
    }
  }, []);

  const handleExportCsv = useCallback(async () => {
    setBusy("csv");
    try {
      const [accounts, categories] = await Promise.all([listAccounts(), listCategories()]);
      const accMap = new Map(accounts.map((a) => [a.id, a.name]));
      const catMap = new Map(categories.map((c) => [c.id, c.name]));
      // 导出全部：按月查询并拼接
      const rows: Parameters<typeof transactionsToCsv>[0] = [];
      for (let i = 0; i < 36; i++) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const s = await monthSummary(month);
        if (s.incomeCents === 0 && s.expenseCents === 0 && s.transferOutCents === 0) continue;
        const { listByMonth } = await import("@/db/repo/transactions");
        for (const g of await listByMonth(month)) {
          for (const tx of g.items) {
            rows.push({
              id: tx.id,
              type: tx.type,
              amountCents: tx.amountCents,
              date: tx.date,
              note: tx.note,
              categoryName: tx.categoryId ? (catMap.get(tx.categoryId) ?? null) : null,
              accountName: accMap.get(tx.accountId) ?? null,
            });
          }
        }
      }
      if (rows.length === 0) {
        Alert.alert("没有数据", "还没有可导出的记录");
        return;
      }
      await writeAndShare(`ledger-${thisMonth()}.csv`, transactionsToCsv(rows), "text/csv");
    } finally {
      setBusy(null);
    }
  }, [writeAndShare]);

  const handleBackup = useCallback(async () => {
    setBusy("backup");
    try {
      const payload = await exportBackup();
      await writeAndShare(
        `ledger-backup-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(payload, null, 2),
        "application/json",
      );
    } finally {
      setBusy(null);
    }
  }, [writeAndShare]);

  const handleRestore = useCallback(async () => {
    const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (res.canceled || !res.assets[0]) return;
    try {
      const content = await FileSystem.readAsStringAsync(res.assets[0].uri);
      const payload = JSON.parse(content) as BackupPayload;
      if (!payload.version || !Array.isArray(payload.transactions)) {
        Alert.alert("文件无效", "这不是本应用导出的备份文件");
        return;
      }
      Alert.alert(
        "恢复备份？",
        `将用备份中的 ${payload.transactions.length} 笔记录覆盖当前全部数据，此操作不可撤销。`,
        [
          { text: "取消", style: "cancel" },
          {
            text: "覆盖恢复",
            style: "destructive",
            onPress: async () => {
              setBusy("restore");
              try {
                await importBackup(payload);
                seedIfEmpty();
                bumpDataVersion();
                Alert.alert("恢复完成", `共恢复 ${payload.transactions.length} 笔记录`);
              } catch (e) {
                Alert.alert("恢复失败", e instanceof Error ? e.message : "数据写入失败，原有数据未被修改");
              } finally {
                setBusy(null);
              }
            },
          },
        ],
      );
    } catch {
      Alert.alert("读取失败", "无法解析所选文件");
    }
  }, []);

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-slate-900" edges={["top"]}>
      <Stack.Screen options={{ headerShown: true, title: "数据导出与备份", headerBackTitle: "返回" }} />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4 }}>
        <ActionCard
          icon="📄"
          title="导出 CSV"
          desc="全部交易导出为 CSV，可用 Numbers / Excel 打开，中文不乱码"
          onPress={handleExportCsv}
          busy={busy === "csv"}
        />
        <ActionCard
          icon="💾"
          title="备份 JSON"
          desc="全量备份（含账户/分类/预算/设置），可通过「文件」App 存到 iCloud"
          onPress={handleBackup}
          busy={busy === "backup"}
        />
        <ActionCard
          icon="♻️"
          title="从备份恢复"
          desc="选择之前导出的 JSON 备份文件，覆盖当前数据"
          onPress={handleRestore}
          busy={busy === "restore"}
          destructive
        />
        <Text className="mt-5 px-1 text-[11px] leading-5 text-muted">
          提示：恢复会清空当前全部数据，建议先做一次备份。所有数据仅在本设备处理，不会上传。
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function ActionCard({
  icon,
  title,
  desc,
  onPress,
  busy,
  destructive,
}: {
  icon: string;
  title: string;
  desc: string;
  onPress: () => void;
  busy?: boolean;
  destructive?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={!!busy} className="mb-2.5 flex-row items-center rounded-card bg-white p-4 dark:bg-slate-800">
      <View className="mr-3.5 h-11 w-11 items-center justify-center rounded-[14px] bg-canvas dark:bg-slate-700">
        <Text className="text-xl">{icon}</Text>
      </View>
      <View className="flex-1">
        <Text className={`text-[15px] font-medium ${destructive ? "text-expense" : "text-ink dark:text-slate-100"}`}>{title}</Text>
        <Text className="mt-1 text-xs leading-4 text-muted">{desc}</Text>
      </View>
      {busy ? <ActivityIndicator size="small" /> : <Text className="text-line text-lg">›</Text>}
    </Pressable>
  );
}
