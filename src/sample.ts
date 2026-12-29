import { DAY } from "./schedule.ts";
import { validateDeck } from "./types.ts";
import type { Library, Attempt } from "./types.ts";

export function sample(zh: boolean, now = Date.now()) {
  const t = (a: string, b: string) => (zh ? b : a);
  const names = zh
    ? ["文本切分", "向量表示", "自注意力", "生成与缓存", "检索与证据", "评测设计"]
    : ["Tokenization", "Embeddings", "Self-attention", "Decoding & cache", "Retrieval", "Evaluation"];
  const chapters = names.map((name, i) => ({
    id: "t" + i,
    name,
    requires: [[], ["t0"], ["t1"], ["t2"], ["t1"], ["t3", "t4"]][i],
  }));
  // The tokenizer, dimensions and distances below belong to this fictional classroom model.
  const content = zh
    ? [
        [
          "Lumen-8 怎样切分 mintleaf？",
          "拆成 mint 和 leaf 两个词元。",
          "词表里只有两个短词。",
          "词表没有 mintleaf，编码器把它切成 mint 和 leaf 两个词元。",
        ],
        [
          "同一段话换一个分词器，长度会变化吗？",
          "会。词表和切分规则会影响词元数量。",
          "想想另一个词表。",
          "分词规则与词表不同，同一段话的词元数量可能不同。",
        ],
        [
          "词元编号如何变成输入向量？",
          "用编号查嵌入矩阵，取对应的行。",
          "它像一张表。",
          "编码器用词元编号索引嵌入矩阵的一行。",
        ],
        [
          "例子里的词向量有多少个分量？",
          "8 个。",
          "从模型名找线索。",
          "课堂模型 Lumen-8 为每个词元分配一个 8 维向量。",
        ],
        [
          "在因果注意力中，第 4 个位置能看到第 5 个吗？",
          "不能。因果掩码挡住了未来的位置。",
          "想一想生成顺序。",
          "因果掩码只允许当前位置看自己与更早的位置。",
        ],
        [
          "查询与键的匹配分数用来做什么？",
          "归一化为权重，然后加权汇总值向量。",
          "想想加权平均。",
          "注意力将缩放后的查询与键的相似度经 softmax 转为权重，用它们汇总值向量。",
        ],
        [
          "KV 缓存保存的是什么？",
          "已处理位置的键向量和值向量。",
          "展开 KV。",
          "KV 缓存保存先前位置的键和值，供后续解码步骤复用。",
        ],
        [
          "开启 KV 缓存，长文本生成要付出什么代价？",
          "减少重复计算，但需要额外的缓存内存。",
          "时间和空间的取舍。",
          "常规 KV 缓存省去部分重复计算，所占内存通常随序列变长而增加。",
        ],
        [
          "召回前两段资料，能保证答案正确吗？",
          "不能。相似的段落未必含有答案，还需核对证据。",
          "相关和支持是两回事。",
          "检索得到相似的段落不代表它们支持答案。",
        ],
        [
          "手册新旧版本冲突，该先核对什么？",
          "核对问题所指的时间、版本和相应原文。",
          "注意适用范围。",
          "手册冲突时，先核对时间、版本和适用的原文，再回答。",
        ],
        [
          "如何检查系统是否会在证据不足时放弃作答？",
          "加入资料没有答案的问题，检查能否明确拒答。",
          "设计一个负例。",
          "测试集包含资料中没有答案的问题，用于检验系统能否在缺少证据时拒答。",
        ],
        [
          "为什么不反复用最终测试题调提示词？",
          "提示词可能适应测试题，导致评估偏乐观。",
          "测试题应代表未见问题。",
          "反复针对测试集调整提示词会削弱它作为独立评估的价值。",
        ],
      ]
    : [
        [
          "How does Lumen-8 split mintleaf?",
          "Into two tokens, mint and leaf.",
          "Two short words are in the vocabulary.",
          "The word mintleaf is absent from the vocabulary, so the encoder emits mint and leaf as two tokens.",
        ],
        [
          "Can another tokenizer change the length of the same note?",
          "Yes. Both the vocabulary and the splitting rules matter.",
          "Imagine a different vocabulary.",
          "Different vocabularies and splitting rules can produce different token counts for the same text.",
        ],
        [
          "How does a token ID become a vector?",
          "Look up its row in the embedding matrix.",
          "Think of a table.",
          "The encoder uses a token ID to index a row of the embedding matrix.",
        ],
        [
          "How many coordinates are in a Lumen-8 embedding?",
          "Eight.",
          "Look at the model name.",
          "Our classroom model Lumen-8 uses an eight-dimensional vector per token.",
        ],
        [
          "Can position four attend to position five in a causal layer?",
          "No. The causal mask hides later positions.",
          "Think of generation order.",
          "A causal mask lets each position attend to itself and earlier positions only.",
        ],
        [
          "What happens to query–key scores?",
          "They become normalized weights used to combine the values.",
          "Recall a weighted average.",
          "Attention applies softmax to scaled query–key scores and uses the resulting weights to combine value vectors.",
        ],
        [
          "What does the KV cache actually store?",
          "Keys and values from previously processed positions.",
          "Expand the two initials.",
          "The KV cache stores keys and values from earlier positions for reuse in later decoding steps.",
        ],
        [
          "What does a KV cache trade for faster generation?",
          "Extra memory in exchange for less repeated computation.",
          "Think about space and time.",
          "A conventional KV cache saves repeated computation while its memory footprint generally grows with sequence length.",
        ],
        [
          "Do two retrieved passages guarantee a correct answer?",
          "No. A similar passage may lack the evidence required to answer.",
          "Consider relevance and support.",
          "Similarity in retrieval does not guarantee that a passage supports the answer.",
        ],
        [
          "Two editions disagree. What do you check first?",
          "Check the date in the question, each edition and the relevant passage.",
          "Look at scope.",
          "When manuals disagree, check dates, editions and the applicable source passage before answering.",
        ],
        [
          "How would you test whether the assistant knows when to abstain?",
          "Add questions the material cannot answer and check for explicit abstention.",
          "Design a negative case.",
          "We test abstention by including questions with no answer in the source material.",
        ],
        [
          "Why keep final test questions out of prompt tuning?",
          "Tuning against them can make the evaluation too optimistic.",
          "Think of unseen questions.",
          "Repeatedly tuning prompts on the test set compromises its independence as an evaluation.",
        ],
      ];
  const cards = content.map(([front, back, hint, quote], i) => ({
    id: "c" + i,
    front,
    back,
    hint,
    quote,
    topic: "t" + Math.floor(i / 2),
    source: "book",
  }));
  const history: Attempt[] = [];
  const add = (
    k: number,
    ago: number,
    grade: Attempt["grade"] = "correct",
    confidence: Attempt["confidence"] = 2,
    answer = "",
  ) =>
    history.push({
      at: now - Math.round(ago * DAY),
      grade,
      confidence,
      answer,
      card: "c" + k,
      mode: "review",
      duration: 18500,
    });
  for (let i = 0; i < 5; i++) {
    add(i, 7 + i, "correct", 2);
    add(i, 3 + i * 0.1, "correct", 3);
    add(i, 0.6 + i * 0.07, "correct", 3);
  }
  add(5, 2, "partial", 2);
  add(6, 4, "miss", 3, t("Next token probabilities", "下一个词元的概率"));
  add(7, 1.5, "correct", 1);
  add(8, 3, "miss", 3, t("Yes, if both are very similar.", "如果两段都很相似就可以。"));
  add(9, 1.4, "partial", 1);
  return validateDeck({
    format: "recallmint/v1",
    id: zh ? "lumen-zh" : "lumen-en",
    title: t("Inside Lumen-8", "拆解 Lumen-8"),
    subtitle: t("An illustrated tour of a tiny language model", "从词元到检索，理解一个微型语言模型"),
    chapters,
    history,
    cards,
    sample: true,
    sources: [
      {
        id: "book",
        title: t("Lumen field notes", "Lumen 课堂笔记"),
        text: chapters
          .map((c, i) => "# " + c.name + "\n" + cards[i * 2].quote + "\n" + cards[i * 2 + 1].quote)
          .join("\n\n"),
      },
    ],
  });
}
export function initial(zh: boolean, now = Date.now()): Library {
  const decks = [sample(zh, now), sample(!zh, now)];
  return { format: "recallmint/library-v1", goal: 10, revision: 0, decks, active: decks[0].id };
}
