# 本地记账 (local-ledger)

纯本地的个人记账 App：所有数据只存在你的手机上，AI 能力（自然语言记账、消费洞察、票据识别）全部在设备端完成，不上传任何数据。

## 功能

- 📒 **明细**：按日分组的收支流水、月度概览、月度预算进度
- ➕ **记一笔**：数字键盘 + 分类宫格，支持支出 / 收入 / 转账，支持 AI 一句话记账
- 📊 **图表**：近 6 月收支柱状图、分类占比饼图、近 30 天趋势、TOP 消费
- ✨ **AI 助手**：对话式记账（解析结果确认后才入账）、月度消费洞察报告、小票 OCR 识别
- ⚙️ **我的**：账户 / 分类 / 预算管理、端侧模型管理（下载 / 导入 / 切换）、CSV 导出与 JSON 备份恢复

## AI 架构（全部本地）

| 能力 | 方案 |
|---|---|
| 自然语言记账 | 端侧 LLM（llama.rn + Qwen2.5 GGUF，JSON 约束解码）→ zod 校验 → 正则规则兜底 |
| 消费洞察 | 数字全部由 SQL 计算，模型只负责叙事；无模型时输出本地模板报告 |
| 票据识别 | ML Kit 本地 OCR（iOS/Android），识别文本走同一条记账抽取管线 |
| 模型分发 | App 内下载（支持镜像源）或从文件导入 .gguf |

开发模式下可用局域网 Ollama 作为后备 Provider（`设置 → AI 模型管理` 里配置地址）。

## 开发

```bash
npm install
# 生成原生项目（首次 + 更新原生依赖后）
npx expo prebuild
# iOS（需 Xcode）
npx expo run:ios
# Android（需 Android Studio）
npx expo run:android
```

日常开发可用 dev client：

```bash
npx expo start --dev-client
```

> 注意：端侧 LLM（llama.rn）与本地 OCR（ML Kit）是原生模块，Expo Go 不支持，必须用 dev client 或 release 构建。

## 数据与隐私

- 账本数据存于设备本地 SQLite（drizzle-orm 管理 schema 与查询）
- 模型推理与 OCR 全部在设备端完成
- 支持导出 CSV / JSON 备份到「文件」App，恢复用 JSON 备份覆盖
