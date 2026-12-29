# 日本語 Vocabulary Lab

JLPT N5–N1 词汇学习静态站点（GitHub Pages）。

- 在线站点：https://czpric.github.io/jlt/
- 词库说明与方法：`data/README.md`
- 数据署名：`NOTICE.md`

## 功能

- 7,939 条词条（OpenJLPT 7,808 + 人工补充 131 条高频生活词）
- 考试重要度 × 生活重要度双维度分层：A 重合 / B 备考 / C 生活 / D 扩展 / 一般保留
- 按 N5–N1、考试重要度、生活重要度、生活场景、分类、核心/扩展/收藏筛选
- 搜索（日语、假名、罗马音、中文、英文）、收藏、随机测试、日语 TTS 发音
- 词条详情：中文释义、词性、例句（含中文翻译）、声调、场景、搭配、数据来源与待核实提示
- 数据审计：`data/audit/removed.json`、`pending_review.json`、`summary.json`

## 本地预览

```bash
python3 -m http.server 8000
# 打开 http://127.0.0.1:8000/
```

> 页面通过 `fetch('data/vocab.json')` 加载数据，请通过 HTTP 服务器访问，不要直接用 file:// 打开。
