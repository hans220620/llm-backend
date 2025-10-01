// D:\aifit-llm-backend\server.js
import express from 'express';
import cors from 'cors';
import axios from 'axios';

const app = express();
app.use(cors());
app.use(express.json());

// 可改：用哪個模型
const MODEL = process.env.OLLAMA_MODEL || 'qwen2.5:3b-instruct';
// Ollama API 位置
const OLLAMA = process.env.OLLAMA_BASE || 'http://127.0.0.1:11434';

// 健康檢查
app.get('/health', (_, res) => res.json({ ok: true, model: MODEL }));

// 前端呼叫這個：產生一句回饋
app.post('/llm/encourage', async (req, res) => {
  try {
    const { action, metric, streak, cap = 32, synonyms = [], problemTerms = '' } = req.body;
    const label = metric?.label ?? '';
    const value = metric?.value ?? '';
    const target = metric?.target ?? '';

    // 系統規則（照你原本的語氣與限制）
    const system = [
      `你是復健教練，輸出**一個中文單句**，口語自然、邏輯清楚、精簡、有溫度；長度<=${cap}字。`,
      `句式「先指出目前狀況→再給具體修正」。禁止列點、多句、口號。`,
      `**務必提到【指標】或其同義詞之一**以保持對題。`,
      `比較詞禁止：高/低/大/小/多/少；改用 不穩定/不足/偏快/偏慢/不對稱/過大/過小/未達標 等分類詞；盡量不要寫數字。`
    ].join('');

    // few-shot（簡短示例，幫助模型對題）
    const shots = [
      { u: '動作=sit_to_stand\n指標=上身穩定度\n同義詞=上身,核心,穩定\n問題用詞候選=上身不穩定、核心鬆散',
        a: '上身不夠穩，收緊核心穩住骨盆' },
      { u: '動作=step_in_place\n指標=大腿抬起幅度\n同義詞=大腿,膝蓋,抬高\n問題用詞候選=抬膝不足',
        a: '抬膝不足，抬到腰線附近' },
      { u: '動作=sit_to_stand\n指標=骨盆水平對稱\n同義詞=骨盆,水平,對稱\n問題用詞候選=骨盆不對稱',
        a: '骨盆不對稱，站起時兩側平均用力' },
      { u: '動作=step_in_place\n指標=踏步節奏\n同義詞=節奏,步頻,速度\n問題用詞候選=節奏偏快、節奏不穩',
        a: '節奏偏快，吸吐配合步伐放穩' },
    ];

    const user = [
      `動作=${action}`,
      `指標=${label}`,
      `數值=${value}`,
      `目標=${JSON.stringify(target)}`,
      `連續未達標次數=${streak}`,
      `同義詞=${[label, ...synonyms].filter(Boolean).join('、')}`,
      problemTerms ? `問題用詞候選=${problemTerms}` : '',
      `只輸出單句（<=${cap}字），先指出狀況再給具體修正；禁止使用高/低/大/小/多/少等比較詞；盡量不用數字。`,
    ].filter(Boolean).join('\n');

    const messages = [
      { role: 'system', content: system },
      { role: 'user', content: shots[0].u }, { role: 'assistant', content: shots[0].a },
      { role: 'user', content: shots[1].u }, { role: 'assistant', content: shots[1].a },
      { role: 'user', content: shots[2].u }, { role: 'assistant', content: shots[2].a },
      { role: 'user', content: shots[3].u }, { role: 'assistant', content: shots[3].a },
      { role: 'user', content: user },
    ];

    // 呼叫 Ollama 的 chat API（不使用串流）
    const { data } = await axios.post(
      `${OLLAMA}/api/chat`,
      { model: MODEL, messages, stream: false, options: { temperature: 0.28 } },
      { timeout: 20000 }
    );

    // 整理成單句、砍尾標點
    const text = (data?.message?.content || '').split(/[。！？?!\n]/)[0].trim().replace(/[，。,…!！?？]$/, '');
    res.json({ text });
  } catch (err) {
    console.error('encourage error:', err?.response?.data || err.message);
    res.status(500).json({ error: 'LLM 推論失敗' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(` LLM backend on http://localhost:${PORT} (model=${MODEL})`));
