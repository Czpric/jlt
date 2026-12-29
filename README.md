# 日本語単語帳｜日语电子单词书

GitHub Pages 静态站点：https://czpric.github.io/jlt/

把原来的单页词库查询站升级为「电子单词书」：以日语单词为核心、中文只作释义与说明，包含首页学习仪表盘、完整单词目录、单词详情、日语发音、SM-2 间隔复习、五种训练模式、错词复习、学习进度、本地备份与 PWA 离线缓存。

## 页面与功能

- **书架首页**：今日学习、待复习、总学习进度、收藏；N5–N1 等级卡片与进度条；最近学习与收藏单词。
- **单词目录**：搜索（日语/假名/罗马音/中文）；按 JLPT 等级、A/B/C/D/一般分类、考试重要度、生活重要度、12 个生活场景、核心/扩展词库、学习状态、排序组合筛选；分页浏览全部 7,939 条；点击词条行内展开手风琴详情（同一时间只展开一个），点击词条主体播放日语发音，右侧「展开/收起」「收藏」为独立按钮不触发发音；手机端展开超出可视区时平滑滚动到词条顶部附近。
- **单词详情**：假名、罗马音（可切换）、声调核、中文释义、考试/生活重要度、待核实提示、例句（ruby 注音 + 中文翻译）、场景、搭配、近义词、其他写法、使用注意与数据说明。
- **学习训练**：浏览学习、卡片记忆、默写测试、听音辨词、例句理解、错词复习；SM-2 评分与到期复习队列。
- **词库管理**：JSON 导入/导出、IndexedDB 本地备份（含进度与自定义词条）与恢复；词库概览与来源说明。
- **语音**：Web Speech API 严格匹配 ja-JP，等待 `voiceschanged`、取消重叠播放；无日语语音时顶部横幅提示，不会回退到中文/英文。
- **PWA**：`manifest.webmanifest` + `sw.js`；页面与词库优先走网络，离线回退缓存，静态资源缓存优先。

## 目录

```
index.html              页面骨架
styles/book.css         纸感浅色 / 护眼深色主题
js/schema.js            词库数据规范化（适配 data/vocab.json）
js/storage.js           localStorage + IndexedDB 备份
js/audio.js             日语语音管理
js/srs.js               SM-2 复习算法
js/study.js             训练模式与队列
js/views.js             首页 / 目录 / 详情 / 训练 / 管理视图
js/app.js               应用状态与事件
manifest.webmanifest    PWA manifest
sw.js                   Service Worker
data/vocab.json         优化后的 7,939 条词库（方法见 data/README.md）
tools/                  词库构建、人工补充与审计脚本
```

## 本地预览

```bash
python3 -m http.server 8000
# 打开 http://127.0.0.1:8000/
```

页面使用 ES Module 与 `fetch('data/vocab.json')`，必须通过 HTTP 服务访问；直接 file:// 打开会失败。GitHub Pages 无需构建步骤，直接部署 main 分支根目录。

## 数据与许可

词库数据与审计文件不变：7,939 条（OpenJLPT 7,808 + 人工补充 131），考试/生活重要度为规则初筛，非 JLPT 官方统计。详见 `data/README.md`、`NOTICE.md`。中文释义中机器翻译/LLM 生成内容与例句中文机器翻译初稿均已标注“待校对”。
