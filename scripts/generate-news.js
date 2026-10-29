/**
 * 零 Token 新闻总结生成器
 * 流程：orz.ai 抓新闻 → AI 分类+摘要 → 输出结构化 JSON
 * 
 * 用法：
 *   node generate-news.js [--api-key KEY] [--api-base URL] [--model MODEL] [--output FILE]
 * 
 * 默认使用 DeepSeek API（兼容 OpenAI 格式），价格极低
 * 也支持任何 OpenAI 兼容的 API（豆包、通义等）
 */

import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

// ============ 读取统一配置 ============
const __dirname = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = join(__dirname, 'news-config.json');

let userConfig = {};
try {
  userConfig = JSON.parse(readFileSync(CONFIG_PATH, 'utf-8'));
} catch (e) {
  console.error(`⚠️ 配置文件 ${CONFIG_PATH} 读取失败，使用默认配置`);
}

// ============ 工具函数 ============
/** 清除代理环境变量，确保国内 API 走直连 */
function disableProxy() {
  for (const key of ['http_proxy', 'HTTP_PROXY', 'https_proxy', 'HTTPS_PROXY', 'all_proxy', 'ALL_PROXY', 'no_proxy', 'NO_PROXY']) {
    delete process.env[key];
  }
}
// 启动前清除代理
disableProxy();

/** 获取北京时间（UTC+8）的 YYYY-MM-DD 日期字符串 */
function getBeijingDate() {
  return new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }).slice(0, 10);
}

// ============ 配置（优先级：命令行参数 > 环境变量 > news-config.json > 默认值） ============
const CONFIG = {
  // 数据源
  apiBase: 'https://orz.ai/api/v1/dailynews/',
  platforms: userConfig.news?.platforms || ['baidu', 'zhihu', 'douyin'],
  limitPerPlatform: userConfig.news?.limitPerPlatform || 30,

  // AI API（兼容 OpenAI 格式）
  aiBase: process.env.DEEPSEEK_API_BASE || userConfig.ai?.apiBase || 'https://api.deepseek.com',
  aiKey: process.env.DEEPSEEK_API_KEY || userConfig.ai?.apiKey || '',
  aiModel: process.env.AI_MODEL || userConfig.ai?.model || 'deepseek-chat',

  // 输出
  htmlOutputDir: userConfig.output?.htmlDir || 'D:\\Lyra\\Desktop\\小艾子的神奇口袋\\新闻总结',
  dataOutputDir: userConfig.output?.dataDir || 'D:\\AI\\WorkBuddy\\小艾子的缓存\\新闻数据',
};

// ============ 新闻分类标准（对称结构） ============
const CATEGORIES = [
  { id: 'domestic-politics',  emoji: '🏛️', label: '国内 · 政治外交', tabGroup: 'domestic' },
  { id: 'domestic-economy',   emoji: '📈', label: '国内 · 经济财经', tabGroup: 'domestic' },
  { id: 'domestic-tech',      emoji: '🔬', label: '国内 · 科技前沿', tabGroup: 'domestic' },
  { id: 'domestic-industry',  emoji: '🏠', label: '国内 · 产业民生', tabGroup: 'domestic' },
  { id: 'intl-politics',      emoji: '⚔️', label: '国际 · 政治军事', tabGroup: 'intl' },
  { id: 'intl-economy',       emoji: '💹', label: '国际 · 经济市场', tabGroup: 'intl' },
  { id: 'intl-tech',          emoji: '🧪', label: '国际 · 科技产业', tabGroup: 'intl' },
  { id: 'analysis',           emoji: '🔍', label: '深度分析',         tabGroup: 'analysis' },
];

// ============ AI Prompt ============
const SYSTEM_PROMPT = `你是一个资深财经新闻编辑。你的任务是将原始新闻列表整理成信息密度极高的结构化新闻简报。

## 分类标准（每个分类都必须有内容）

1. domestic-politics：国内政治、外交、政府政策
2. domestic-economy：国内经济数据、A股、金融政策、企业财报
3. domestic-tech：国内科技突破、AI、互联网公司动态
4. domestic-industry：国内房地产、消费、民生、产业政策
5. intl-politics：国际政治、军事冲突、外交事件
6. intl-economy：国际市场、大宗商品、全球经济、美股
7. intl-tech：国际科技、海外公司、全球AI竞赛
8. analysis：深度分析、前瞻展望、跨领域洞察

## 内容要求（非常重要）

1. 摘要要**信息密集**：必须包含具体数字、百分比、金额、日期等硬数据
2. 绝对不要写空话：禁止"引发热议""引起广泛关注""备受瞩目"等无信息量的话
3. 对于经济/财经类新闻，必须提取**核心数据点**放入 points 列表
4. 对于有数据对比的新闻，应提取**数据表格**（data_table）
5. **在摘要中使用 **加粗** 标记关键数据和核心实体**（如：**5.2%**、**宁德时代**、**600亿美元**）

## 输出格式（严格 JSON，不要 markdown 标记）

{
  "categories": [
    {
      "id": "分类ID",
      "title": "分类标题",
      "emoji": "对应emoji",
      "keywords": ["关键词1", "关键词2", "关键词3"],
      "themes": [
        {
          "name": "子主题名",
          "items": [
            {
              "title": "新闻标题",
              "summary": "详细摘要60-120字，**用加粗标记关键数据**",
              "points": ["核心要点1，包含具体数字", "核心要点2"],
              "data_table": {
                "headers": ["指标", "数值", "变化"],
                "rows": [["GDP", "33.4万亿", "+5.0%"], ["CPI", "+0.9%", "核心+1.2%"]]
              }
            }
          ]
        }
      ]
    }
  ],
  "stats": [
    { "emoji": "📊", "label": "指标名", "value": "数值", "color": "green/red/blue/orange" }
  ],
  "weekly_watch": [
    { "event": "事件名", "date": "日期", "importance": "high/medium/low" }
  ]
}

## 字段说明
- points: 数组，每条新闻2-4个要点，经济数据类新闻必须有。非数据类新闻可省略
- data_table: 对象，仅当新闻包含多项可对比数据时添加（如GDP报告、财报数据）。非必要字段
- stats: 顶部统计栏数据，4-6项当日核心指标。color 取值：green（利好）、red（利空/下跌）、blue（中性）、orange（警示）
- summary 和 points 中的 **加粗文本** 会被渲染为彩色关键词标签，颜色规则如下：
  - 🟢 绿色：正面数据（增长、突破、新高、首次、成功）
  - 🔴 红色：负面数据（下跌、损失、裁员、违规、失败）
  - 🟠 橙色：警示/争议（涨价、风险、调查、造假、诈骗）
  - 🟣 紫色：公司/人名/品牌（阿里、马斯克、OpenAI等）+ 纯数字+单位（600亿美元、190元等）
  - 🔵 蓝色：中性信息（日期、地点、通用标签）
  请根据这些颜色语义合理选择加粗内容，确保颜色分布均衡，避免全部加粗同一类型`;

// ============ 第一步：抓取新闻 ============
async function fetchNews() {
  console.log('📡 正在从 orz.ai 抓取新闻...');
  const allItems = [];

  // 逐平台抓取，每个平台最多重试 2 次，单次 15 秒超时
  for (const platform of CONFIG.platforms) {
    let success = false;
    for (let attempt = 1; attempt <= 2 && !success; attempt++) {
      try {
        if (attempt > 1) console.log(`  🔄 ${platform} 重试 (${attempt}/2)...`);
        const url = `${CONFIG.apiBase}?platform=${encodeURIComponent(platform)}`;
        const resp = await Promise.race([
          fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('超时(45s)')), 45000)),
        ]);
        if (!resp.ok) throw new Error(`${platform} HTTP ${resp.status}`);
        const json = await resp.json();
        if (json.status !== '200' || !Array.isArray(json.data)) {
          throw new Error(`${platform} API error`);
        }
        const items = json.data.slice(0, CONFIG.limitPerPlatform).map(item => ({
          title: item.title || '',
          content: item.content || '',
          source: item.source || platform,
          url: item.url || '',
        }));
        allItems.push(...items);
        console.log(`  ✅ ${platform}: ${items.length} 条`);
        success = true;
      } catch (err) {
        console.log(`  ❌ ${platform} (尝试${attempt}): ${err.message}`);
      }
    }
  }

  // 去重（同一标题可能出现在多个平台）
  const seen = new Set();
  const deduped = allItems.filter(item => {
    if (seen.has(item.title)) return false;
    seen.add(item.title);
    return true;
  });

  if (deduped.length === 0) {
    console.error('❌ 所有平台均抓取失败，请检查网络或关闭 VPN/代理后重试');
    process.exit(1);
  }

  console.log(`📊 去重后共 ${deduped.length} 条新闻`);
  return deduped;
}

// ============ 第二步：AI 分析 ============
async function analyzeNews(newsItems) {
  if (!CONFIG.aiKey) {
    console.log('⚠️ 未设置 AI API Key，使用本地规则分类（不生成摘要）');
    return localClassify(newsItems);
  }

  console.log(`🤖 正在调用 ${CONFIG.aiModel} 分析新闻...`);

  // 限制发送的新闻数量，避免 token 过多
  const maxNews = 40;
  const itemsToSend = newsItems.length > maxNews ? newsItems.slice(0, maxNews) : newsItems;

  // 构造用户消息：只传标题列表（省 token）
  const newsList = itemsToSend.map((item, i) => {
    const content = item.content ? ` | ${item.content}` : '';
    return `${i + 1}. [${item.source}] ${item.title}${content}`;
  }).join('\n');

  const userMessage = `以下是今日新闻列表（含来源和摘要），请按照分类标准整理成结构化新闻简报：

${newsList}

注意：
1. 尽量利用新闻摘要中的具体数据来丰富你的输出
2. 经济数据类新闻必须有 points 要点列表，重要数据放入 data_table
3. 摘要中用 **加粗** 标记所有关键数字和核心实体
4. 顶部 stats 数组给出4-6个当日最重要的市场/经济指标

请严格按照 JSON 格式输出，不要包含任何 markdown 代码块标记。`;

  const requestBody = {
    model: CONFIG.aiModel,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userMessage },
    ],
    temperature: 0.3,
    max_tokens: 8000,
  };

  // 60 秒超时保护
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  const startTime = Date.now();

  try {
  const resp = await fetch(`${CONFIG.aiBase}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${CONFIG.aiKey}`,
    },
    body: JSON.stringify(requestBody),
    signal: controller.signal,
  });

  clearTimeout(timer);
  const elapsed = Math.round((Date.now() - startTime) / 1000);
  console.log(`  ⏱️ AI 响应耗时: ${elapsed}秒`);

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`AI API error: HTTP ${resp.status} - ${errText.substring(0, 200)}`);
  }

  const data = await resp.json();
  const content = data.choices?.[0]?.message?.content || '';

  // 解析 JSON（处理可能的 markdown 代码块包裹）
  let jsonStr = content.trim();
  if (jsonStr.startsWith('```')) {
    jsonStr = jsonStr.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```\s*$/, '');
  }

  try {
    const result = JSON.parse(jsonStr);
    console.log('✅ AI 分析完成');
    return result;
  } catch (e) {
    console.error('❌ AI 返回的 JSON 解析失败，原始内容前500字符：');
    console.error(jsonStr.substring(0, 500));
    throw e;
  }
  } catch (err) {
    if (err.name === 'AbortError') {
      console.log('⏰ AI 响应超时(>60秒)，回退本地规则分类');
    } else {
      console.log(`❌ AI 分析失败(${err.message})，回退本地规则分类`);
    }
    return localClassify(newsItems);
  }
}

// ============ 本地规则分类（无 AI 时的 fallback） ============
function localClassify(newsItems) {
  // 简单关键词匹配分类
  const rules = {
    'domestic-politics': /习近平|国务院|政策|外交|两会|人大|政协|中央|纪检|巡视/,
    'domestic-economy': /A股|沪指|深证|创业板|LPR|GDP|经济|金融|央行|证券|基金|银行|减持|上市/,
    'domestic-tech': /AI|人工智能|芯片|华为|小米|6G|机器人|脑机|大模型|宁德时代|鸿蒙/,
    'domestic-industry': /楼市|房地产|房价|消费|民生|保障房|以旧换新|广交会|就业/,
    'intl-politics': /美伊|伊朗|特朗普|停火|中东|地震|霍尔木兹|沙特|乌克兰|俄罗斯/,
    'intl-economy': /美股|纳指|标普|原油|黄金|油价|美联储|比特币|期货|大宗商品/,
    'intl-tech': /苹果|OpenAI|GPT|英伟达|Tesla|马斯克|Grok|Claude|Anthropic|库克/,
    'analysis': /前瞻|预测|趋势|分析|展望|关注|日历|提醒/,
  };

  const result = { categories: [], weekly_watch: [] };

  for (const cat of CATEGORIES) {
    const regex = rules[cat.id] || /.*/;
    const matched = newsItems.filter(item => regex.test(item.title + item.content));

    result.categories.push({
      id: cat.id,
      title: cat.label,
      emoji: cat.emoji,
      keywords: matched.slice(0, 5).map(m => m.title.substring(0, 6)),
      themes: [{
        name: cat.label,
        items: matched.slice(0, 5).map(m => ({
          title: m.title,
          summary: m.content || m.title,
        })),
      }],
    });
  }

  return result;
}

// ============ 第三步：保存 JSON ============
function saveResult(result) {
  const dateStr = getBeijingDate(); // 北京时间
  const year = dateStr.slice(0, 4);
  const month = `${dateStr.slice(5, 7)}月`;

  const outputDir = join(CONFIG.dataOutputDir, year, month);
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }

  const outputPath = join(outputDir, `${dateStr}-新闻数据.json`);
  writeFileSync(outputPath, JSON.stringify(result, null, 2), 'utf-8');
  console.log(`💾 已保存到 ${outputPath}`);
  return outputPath;
}

// ============ 主流程 ============
async function main() {
  console.log('🚀 零 Token 新闻总结生成器\n');

  // 解析命令行参数
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--api-key' && args[i + 1]) CONFIG.aiKey = args[++i];
    if (args[i] === '--api-base' && args[i + 1]) CONFIG.aiBase = args[++i];
    if (args[i] === '--model' && args[i + 1]) CONFIG.aiModel = args[++i];
  }

  try {
    // 1. 抓数据
    const news = await fetchNews();
    if (news.length === 0) {
      console.error('❌ 没有抓到任何新闻，退出');
      process.exit(1);
    }

    // 2. AI 分析
    const result = await analyzeNews(news);

    // 3. 添加元信息
    result.meta = {
      generated_at: new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }),
      sources: CONFIG.platforms,
      news_count: news.length,
      ai_model: CONFIG.aiKey ? CONFIG.aiModel : 'local-rules',
    };

    // 4. 保存
    const outputPath = saveResult(result);

    // 5. 输出摘要
    console.log('\n📋 新闻分类概览：');
    for (const cat of result.categories || []) {
      const itemCount = (cat.themes || []).reduce((sum, t) => sum + (t.items || []).length, 0);
      console.log(`  ${cat.emoji} ${cat.title}: ${itemCount} 条`);
    }

    console.log(`\n✅ 完成！下一步：运行 generate-html.js 将 JSON 转为 HTML`);
  } catch (error) {
    console.error('❌ 错误：', error.message);
    process.exit(1);
  }
}

main();
