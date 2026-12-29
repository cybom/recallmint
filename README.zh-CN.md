# RecallMint · 找出那些以为自己会的题

[打开中文工作区](https://cybom.github.io/recallmint/#zh) · [English](README.md) · [运行检查](https://github.com/cybom/recallmint/actions/workflows/checks.yml) · [MIT](LICENSE)

先回忆，选把握程度，再看参考答案和原文。系统会优先安排“很有把握却答错”的题。每张卡都能回到资料里核对，教材改版后，引用失效的题会暂停练习。

![RecallMint 示例课程工作区](docs/workspace.png)

## 两分钟体验

1. 在示例课《拆解 Lumen-8》点 **开始复习**，试着回答 KV 缓存保存了什么。输入自己的答案或口述，再选择把握程度。
2. 看参考答案、高亮引文、上下文和页码。自评后到 **进度** 看三个把握档位的正确率、错题和作答历史。示例卡组内含虚构练习记录。
3. 打开 **卡片 → 修订原文**，改一句资料。预览会显示受影响的题。保存后它们将暂停，直到原文恢复或手动重选引文。
4. 到 **资料库** 新建卡组，导入 Markdown、TXT 或两列 TSV。也可从 [Citewake](https://github.com/cybom/citewake) 笔记本选取当前原文，旧版本和待核实的结论不会导入。制卡前可尝试[样例笔记](examples/notes.md)。

**知识地图**支持设置前置章节，会检查循环依赖。每个前置章节至少有一张有效卡片最近答对且前置关系逐级满足，才会安排后续新卡。已学卡片可以继续复习。也可随时进入章节训练、薄弱项训练或跨章节限时测试。测试交卷后统一看答案，逐题自评后保存，离开会丢失未评分的作答。可导出错题练习卷。

## 本地运行

网页无需登录。也可以下载后打开 `docs/index.html`，或使用 Node.js 24.12 及以上版本在固定地址启动。仓库自带构建结果，运行无需装 npm 包。

```powershell
git clone https://github.com/cybom/recallmint.git
cd recallmint
node bin/recallmint.ts serve --port 4391
# http://127.0.0.1:4391/#zh
```

## 选用 AI

本地规则支持「术语：解释」「问题 :: 答案」、加粗词、重点标记和部分数字填空，单次取前 150 条。版面复杂的长文需要人工整理。静态网页不会连接模型，可手动复制提示词，粘贴模型返回的 JSON 并逐张审阅。

直连模型时，先自行启动兼容 Chat Completions 的服务，再运行以下命令。

```powershell
$env:RECALLMINT_MODEL = "已安装的模型名"
$env:RECALLMINT_BASE_URL = "http://127.0.0.1:11434/v1"
node bin/recallmint.ts
```

只有点击 **发送到模型** 或在命令行使用 `create --ai` 才发送数据。制卡会发送当前笔记，最多 14500 个字符。讲解会发送题目、参考答案、引文和本次作答。远端模型要求 HTTPS 和 `RECALLMINT_ALLOW_REMOTE=1`。可在服务端配置 `RECALLMINT_KEY`。不支持 JSON 模式时设 `RECALLMINT_JSON=0`。更多参数见[英文说明](README.md#local-ai)。

模型生成的问题必须有问号和可逐字定位的引文。匹配引文仍可能得出错误答案，请逐张核实。模型无法替你打分。本机用 llama.cpp 和 Qwen2.5-0.5B-Instruct Q4_K_M 做了两段虚构短文的联调，得到两张英文和一张中文候选卡，过滤了一个重复原题的追问。这仅验证接入流程。

## 排期与数据

- 自信答错后 5 分钟再练，普通答错 12 分钟，部分答对 3 小时。首次答对后隔一天。后续根据把握程度约按 1.35、2、2.35 倍延长，最长 120 天。12 小时内重复答对不会延长间隔。连续两次有效答对才能解除自信误判标记。排期采用启发式规则，尚无学习效果实验。
- 资料库按浏览器和站点存入 IndexedDB，未加密、无云同步。另一个标签页先保存时，系统会要求刷新。无持久存储时会显示警告。**完整备份包含个人作答和全部原文**。便携卡组去除历史，仍含完整原文。更改问题、答案或证据会重置该题历史。清理数据和大改前请先备份。
- 最多 20 个卡组，每组 48 章、48 份原文、1500 张卡、60000 条作答。还受 126 MB 序列化大小及浏览器配额限制。可导出 Anki TSV 文本和带答案的 Markdown 练习卷。TSV 只读取每行前两列，不含复习进度。
- Python 3.10+ 配合 `pypdf` 可将可信文字型 PDF 转成 TXT。用 `python tools/pdf_notes.py course.pdf course.txt` 提取，保留换页符。多栏排版和公式请人工核实，扫描件需另做 OCR。

## 命令行与开发

```sh
node bin/recallmint.ts create examples/notes.md --zh > deck.json
node bin/recallmint.ts check deck.json
node bin/recallmint.ts worksheet deck.json --zh > practice.md
node bin/recallmint.ts anki deck.json > cards.tsv
```

重定向请使用 UTF-8 环境。检查发现失效引文时退出码为 2，输入错误为 1。开发者执行 `npm ci --ignore-scripts`、`npm run check`、`npm run build`、`npm test`、`npm run test:browser`。浏览器测试可通过 `BROWSER_PATH` 指向本机 Chrome 或 Edge。

设计参考 [DeepTutor](https://github.com/HKUDS/DeepTutor)、[Anki](https://github.com/ankitects/anki) 和 [Open Notebook](https://github.com/lfnovo/open-notebook)。示例课程与历史均为原创虚构数据。
