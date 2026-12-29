# 日本語 Vocabulary Lab 词库说明

本目录包含 `Czpric/jlt` 站点使用的优化词库、审计记录与构建方法。

- 站点页面：`index.html`（现为多文件电子单词书架构：`styles/book.css`、`js/*.js`、`sw.js`、`manifest.webmanifest`）
- 主数据：`data/vocab.json`（7,939 条，约 9.8 MB）
- 生成脚本：`tools/build_vocab.py`
- 人工补充词：`tools/manual_words.json`（131 条，由 `tools/make_manual.py` 生成）
- 审计文件：`data/audit/summary.json`、`removed.json`、`pending_review.json`

## 1. 本次优化结果

| 项目 | 数量 |
|---|---:|
| OpenJLPT 原始词条 | 7,808 |
| word+reading 完全重复删除 | 0 |
| 人工补充高频生活词 | 131 |
| 总保留词条 | 7,939 |
| 核心词库（A/B/C/一般） | 6,986 |
| 扩展词库（D 类，保留可恢复） | 953 |
| A：考试高 + 生活高 | 1,742 |
| B：备考优先（考试高；或考试中 + 生活非高） | 996 |
| C：生活实用（生活高；或生活中 + 考试非高） | 2,234 |
| 一般保留（考试中 + 生活中） | 2,014 |
| D：考试低 + 生活低 → 扩展词库 | 953 |
| 考试重要度 高 / 中 / 低 | 2,338 / 3,553 / 2,048 |
| 生活重要度 高 / 中 / 低 | 3,158 / 3,426 / 1,355 |
| 待核实清单（重要度接近阈值或缺少语料证据） | 699 |

### N5–N1 分布

| 等级 | 全部保留 | 核心词库 | 扩展词库 |
|---|---:|---:|---:|
| N5 | 674 | 674 | 0 |
| N4 | 646 | 644 | 2 |
| N3 | 1,737 | 1,734 | 3 |
| N2 | 1,812 | 1,509 | 303 |
| N1 | 3,070 | 2,425 | 645 |
| 合计 | 7,939 | 6,986 | 953 |

> 扩展词库并未从数据中物理删除，只是从“核心词库”默认视图中移出；页面可通过“扩展词库 / D 类”筛选查看。

### 删除 / 扩展 / 待核实

- **物理删除：0 条**。没有删除任何原始词条，全部可在 `data/vocab.json` 中恢复。
- **移出核心词库：953 条**（D 类：考试低 + 生活低），记录在 `data/audit/removed.json`，原因均为“考试低 + 生活低（D 类，移入扩展词库）”。
- **完全重复：0 条**（word+reading 检查）。同词形不同读音/词义共 230 条，未当作重复删除，已在 `data_flags` 标记 `variant_reading`，建议人工确认是否合并。
- **待核实：699 条**，记录在 `data/audit/pending_review.json`。原因包括：分数接近分层阈值（考试 306、生活 319）、wordfreq 无记录（15）、书面/小说频率表均未收录（74）。这些词未被删除，仍保留在原分类中。

## 2. 双维度重要度方法（规则初筛，非官方统计）

**重要提示：JLPT 自 2010 年起没有官方词汇表；本词库的等级与重要度均为社区数据 + 规则推断，不是考试机构发布的统计数据。** 考试重要度与生活重要度分别计算，互不替代。

### 数据信号

- **等级**：OpenJLPT 的 N5–N1 社区整理等级（源自 Jonathan Waller 列表体系）。
- **书面语频率**：Kanjium `wikipedia_freq.txt`（Wikipedia 日语词频，取词形/替代写法最大值）。
- **小说频率**：Kanjium `novels_freq.txt`。
- **综合语料频率**：wordfreq 3.x 日语 zipf 值（取词形、读音、替代写法的最大值）。
- **词性**：OpenJLPT / JMdict POS；助词、助动词、接续词、副词、表达等语法相关词性权重较高。
- **生活场景**：12 个场景的关键词/种子词匹配（见 `tools/scenes.json`、`tools/scene_keywords.json`）；覆盖 1,033 条，未匹配的词不强行归类。

### 评分公式

```
exam_score = 0.30*level + 0.25*wikipedia_norm + 0.15*pos
           + 0.15*wordfreq_norm + 0.15*novel_norm
life_score = 0.58*wordfreq_norm + 0.17*novel_norm
           + 0.15*scene_match + 0.10*wikipedia_norm
```

- `level`：N5=1.0、N4=0.95、N3=0.9、N2=0.78、N1=0.66（基础等级权重更高）。
- `wikipedia_norm = min(1, log10(1+count)/5)`；`novel_norm = min(1, log10(1+count)/6.5)`；`wordfreq_norm = zipf/8`。
- `pos`：语法/功能词 1.0、副词 0.9、动词 0.88、形容词 0.85、名词 0.64、接辞/量词/数词 0.55。
- 分层阈值：考试 高 ≥ 0.62，中 ≥ 0.50，否则低；生活 高 ≥ 0.48，中 ≥ 0.36，否则低。
- **保护规则**：wordfreq ≥ 4.5 生活至少为高；≥ 3.5 生活至少为中；N5/N4 且 wordfreq ≥ 3.0 考试/生活至少为中；N3 且有场景匹配且 wordfreq ≥ 2.5 生活至少为中。用于减少假名写法、替代写法在频率表中缺失造成的误判。
- **分类**：
  - A = 考试高 + 生活高
  - B = 考试高（生活非高）；或 考试中 + 生活低
  - C = 生活高（考试非高）；或 考试低 + 生活中
  - D = 考试低 + 生活低 → 扩展词库
  - 一般 = 考试中 + 生活中
  - 完整判定以 `tools/build_vocab.py` 为准
- **待核实**：考试或生活分接近阈值 ±0.003，或 wordfreq=0，或维基/小说频率均为 0 且 wordfreq < 4.0。

> 这是可解释的初筛，不是精确的考试频率统计。特别是 `exam_score` 中的等级权重会让 N5–N3 词整体偏“考试高”，请结合“待核实清单”和人工复核使用。

## 3. 数据字段

| 字段 | 说明 |
|---|---|
| `id` | 稳定 ID；人工补充词以 `add-` 开头 |
| `word` / `reading` / `romaji` | 词形、假名、罗马音 |
| `level` | N5–N1；人工补充词等级为人工判定（`level_note` 标注） |
| `pos` | JMdict/OpenJLPT 词性代码 |
| `meanings` | 英文释义（JMdict/OpenJLPT） |
| `zh` / `zh_src` | 中文释义与来源（社区词表 / 机器翻译 / 人工编写 / 人工校对） |
| `exam` / `life` | 考试重要度、生活重要度：高/中/低/待核实 |
| `cls` | A / B / C / D / 一般 / 待核实 |
| `status` | `core` 核心；`extended` 扩展（D 类） |
| `scenes` | 12 个生活场景代码，可多选；空数组表示未归类 |
| `pitch` | Kanjium 声调核标注（如 `0`、`2`、`4,0`）；缺失为 null |
| `examples` | 例句数组：`ja`、`furigana`、`zh`、`zh_src`、`en`、`tatoeba_id` |
| `senses` | JMdict 英文词义细项（最多 3 项在页面展示） |
| `notes` | JMdict 语域/用法注记（部分中文化） |
| `collocations` / `synonyms` | 常见搭配 / 近义词；目前仅人工补充词有搭配，近义词均待补充 |
| `freq` | `{wf, wp, nv}`：wordfreq zipf、Wikipedia 计数、小说计数 |
| `scores` | `{exam, life}` 规则评分 |
| `review` / `review_reasons` | 重要度待核实标记与原因代码 |
| `data_flags` | 数据质量标记：`zh_mt`、`example_mt`、`variant_reading` |
| `source` | `openjlpt` 或 `manual` |
| `level_note` | 人工补充词的等级说明 |

## 4. 数据覆盖与质量

| 项目 | 数量 / 说明 |
|---|---|
| 中文释义覆盖 | 7,939 / 7,939（100%） |
| 中文释义来源 | 社区日汉词表 6,903；机器翻译 796；人工编写 133；人工校对 107 |
| 声调覆盖 | 6,671 / 7,939（84.0%）；来自 Kanjium，多读音可能需人工确认 |
| 例句覆盖 | 7,406 / 7,939（93.3%） |
| 例句中文覆盖 | 7,406 / 7,406；其中机器翻译 13,113 句、Tatoeba 726 句、人工编写 131 句 |
| 常见搭配 | 131 条（人工补充词），其余“待补充” |
| 近义词 / 易混词 | 0 条，全部标为“待补充”（未用模板臆造） |
| 场景覆盖 | 1,033 条；12 个场景 |

### 已知局限

1. **不是官方 JLPT 数据**：等级沿用 OpenJLPT 社区列表；重要度是规则初筛，不能当作官方频率。
2. **中文释义**：`zh-ja-dict` 词表含 LLM 生成内容；796 条为机器翻译初稿，已标“待校对”；同形异义词 230 条已标记，需人工核对。
3. **例句中文**：绝大多数为机器翻译初稿（已逐句标注来源），仅有 726 句来自 Tatoeba 人工译文；可能有个别误译。
4. **声调**：Kanjium 数据覆盖 84%，且一个词可能有多个声调标注；页面仅展示标注值，未做逐词人工核验。
5. **搭配、近义词、语用辨析**：缺少可靠开源数据，当前多数为“待补充”，未自动生成。
6. **频率代理偏差**：假名写法、同形异义词、专有名词可能在频率表中缺失或被高估；已用替代写法与保护规则缓解，但仍有误判可能，见待核实清单。

## 5. 数据来源与许可

| 来源 | 用途 | 许可 |
|---|---|---|
| [OpenJLPT](https://github.com/evanclan/OpenJLPT) | 词条、等级、读音、JMdict senses、Tatoeba 例句 | CC BY-SA 4.0 |
| JMdict / EDRDG | 词义、词性、注记 | CC BY-SA 4.0（EDRDG） |
| [zh-ja-dict](https://github.com/inakaegg/zh-ja-dict) | 日→中释义 | CC BY-SA 4.0 |
| [Kanjium](https://github.com/mifunetoshiro/kanjium) | 声调、Wikipedia/小说词频 | CC BY-SA 4.0 |
| [Tatoeba](https://tatoeba.org) | 例句与中文译文 | CC BY 2.0 FR（句子） |
| wordfreq | 日语综合词频代理 | MIT（代码）；数据来源见其文档 |
| Google Translate 公共接口 | 部分释义/例句机器翻译初稿（已标注） | 仅作待校对草稿，不宣称权威 |

本衍生词库按 **CC BY-SA 4.0** 共享；转载/再分发请保留上述署名与相同许可。

## 6. 重建

```bash
# 在仓库根目录
pip install wordfreq mecab-python3 ipadic
python3 tools/make_manual.py       # 生成 tools/manual_words.json（已提交）
python3 tools/translate_cache.py   # 可选：缓存缺失时重新生成机器翻译初稿
python3 tools/build_vocab.py       # 生成 data/vocab.json 与 data/audit/*
```

原始数据位于 `data/raw/`（OpenJLPT 五级 JSON、zh-ja-dict 词表、Kanjium 声调与词频、Tatoeba 句对、翻译缓存）。
