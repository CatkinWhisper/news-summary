/**
 * 零 Token 新闻总结 — HTML 生成器
 * 输入：generate-news.js 输出的 JSON 文件
 * 输出：填充好模板的 HTML 文件
 * 
 * 用法：
 *   node generate-html.js [JSON文件路径]
 *   node generate-html.js                    # 默认读取今天的数据
 *   node generate-html.js 2026-04-21-新闻数据.json
 */

import { writeFileSync, readFileSync, existsSync } from 'fs';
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

// ============ 配置 ============
const CONFIG = {
  templatePath: userConfig.template?.path || 'C:\\Users\\Lyra\\.workbuddy\\templates\\news-summary-template.html',
  htmlOutputDir: userConfig.output?.htmlDir || 'D:\\Lyra\\Desktop\\小艾子的神奇口袋\\新闻总结',
  dataOutputDir: userConfig.output?.dataDir || 'D:\\AI\\WorkBuddy\\小艾子的缓存\\新闻数据',
};

// ============ 分类→tab/badge/颜色 映射 ============
const CAT_MAP = {
  'domestic-politics': { tabCats: 'domestic domestic-politics', badge: 'badge-politics', kwColor: 'kw-orange' },
  'domestic-economy':  { tabCats: 'domestic domestic-economy',  badge: 'badge-economy',  kwColor: 'kw-green' },
  'domestic-tech':     { tabCats: 'domestic domestic-tech',     badge: 'badge-tech',     kwColor: 'kw-blue' },
  'domestic-industry': { tabCats: 'domestic domestic-industry', badge: 'badge-economy',  kwColor: 'kw-green' },
  'intl-politics':     { tabCats: 'intl intl-politics',         badge: 'badge-red',      kwColor: 'kw-red' },
  'intl-economy':      { tabCats: 'intl intl-markets',          badge: 'badge-markets',  kwColor: 'kw-purple' },
  'intl-tech':         { tabCats: 'intl intl-tech',             badge: 'badge-purple',   kwColor: 'kw-purple' },
  'analysis':          { tabCats: 'analysis',                   badge: 'badge-analysis', kwColor: 'kw-blue' },
};

// ============ 工具函数 ============
function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function getTodayStr() {
  return new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }).slice(0, 10);
}

// ============ 生成标签栏 ============
function generateTabs(categories) {
  // 收集所有出现的 tab 分组
  const tabGroups = new Set();
  const tabItems = new Map();
  
  for (const cat of categories) {
    const map = CAT_MAP[cat.id];
    if (!map) continue;
    const cats = map.tabCats.split(' ');
    for (const c of cats) {
      tabGroups.add(c);
    }
  }

  const tabOrder = [
    { cat: 'all', emoji: '📋', label: '全部' },
    { cat: 'domestic', emoji: '🇨🇳', label: '国内' },
    { cat: 'domestic-economy', emoji: '📈', label: '经济' },
    { cat: 'domestic-tech', emoji: '🔬', label: '科技' },
    { cat: 'domestic-politics', emoji: '🏛️', label: '政治' },
    { cat: 'domestic-industry', emoji: '🏠', label: '产业' },
    { cat: 'intl', emoji: '🌍', label: '国际' },
    { cat: 'intl-politics', emoji: '⚔️', label: '军事' },
    { cat: 'intl-markets', emoji: '💹', label: '市场' },
    { cat: 'intl-tech', emoji: '🧪', label: '科技' },
    { cat: 'analysis', emoji: '🔍', label: '深度分析' },
  ];

  // 只保留有内容的 tab
  const tabs = tabOrder.filter(t => t.cat === 'all' || tabGroups.has(t.cat));

  return tabs.map((t, i) => 
    `    <div class="tab${i === 0 ? ' active' : ''}" data-cat="${t.cat}" onclick="switchTab(this)">${t.emoji} ${t.label}</div>`
  ).join('\n');
}

// ============ 语义感知的颜色选择 ============
function classifyKwColor(text) {
  const t = text.trim();
  
  // 1. 百分比/涨跌幅：绿涨红跌
  if (/^[\+\-]?\d+\.?\d*%$/.test(t)) {
    return t.startsWith('-') ? 'kw-red' : t.startsWith('+') ? 'kw-green' : 'kw-blue';
  }
  
  // 2. 纯数字+单位（金额/数量）：紫色
  if (/^\d+[\.,\d]*\s*(亿|万|千|百|元|美元|吨|个|条|项|人|次|岁|月|日|年|架|辆|座|家|所)$/.test(t)) {
    return 'kw-purple';
  }
  
  // 3. 正面语义词：绿色
  const greenWords = /增长|上涨|突破|新高|首次|成功|升级|提升|增长|获批|开工|开通|上线|创新|丰收|涨|增|扩|超|夺冠|领先|回暖|反弹/;
  if (greenWords.test(t)) return 'kw-green';
  
  // 4. 负面语义词：红色
  const redWords = /下跌|下降|暴跌|损失|裁员|关闭|破产|退市|违规|处罚|失败|跌|降|减|缩|崩|违约|亏损|倒闭|查封/;
  if (redWords.test(t)) return 'kw-red';
  
  // 5. 警示/争议词：橙色
  const orangeWords = /涨价|风险|警告|争议|质疑|调查|涉嫌|罚款|造假|诈骗|逃漏|偷逃|走私|假|隐患|危机|紧张|冲突|纠纷|抗议|违规|违法|超标|通胀|制裁/;
  if (orangeWords.test(t)) return 'kw-orange';
  
  // 6. 公司/人名/品牌（包含常见公司后缀或大写英文名）：紫色
  const entityPattern = /(公司|集团|资本|银行|汽车|科技|股份|有限)|^(阿里|腾讯|字节|华为|苹果|OpenAI|SpaceX|Cursor|DeepSeek|英伟达|特斯拉|马斯克|苹果|理想|福耀|曹德旺|奥特曼|诺基亚|茶颜悦色|肯德基|蓝莓|宁德时代|微软|谷歌|Meta|亚马逊)$/;
  if (entityPattern.test(t)) return 'kw-purple';
  
  // 7. 默认：蓝色（中性信息：日期、地点、通用标签）
  return 'kw-blue';
}

// ============ 生成单个新闻条目 ============
function generateNewsItem(item, index) {
  let html = `            <div class="news-item">\n`;
  html += `                <div class="news-title">${index}. ${escapeHtml(item.title)}</div>\n`;
  
  if (item.summary) {
    // 将摘要中的 **关键词** 转为彩色 kw 标签（语义感知自动选色）
    const summaryHtml = escapeHtml(item.summary)
      .replace(/\*\*([^*]+)\*\*/g, (_, text) => {
        const color = classifyKwColor(text);
        return `<span class="kw ${color}">${text}</span>`;
      });
    html += `                <div class="news-desc">${summaryHtml}</div>\n`;
  }
  
  // 数据表格
  if (item.data_table && item.data_table.headers && item.data_table.rows) {
    html += `                <table class="mini-table">\n`;
    html += `                    <tr>`;
    for (const h of item.data_table.headers) {
      html += `<th>${escapeHtml(h)}</th>`;
    }
    html += `</tr>\n`;
    for (const row of item.data_table.rows) {
      html += `                    <tr>`;
      for (const cell of row) {
        // 对数字类内容上色
        const escaped = escapeHtml(String(cell));
        if (/^[\+\-]?\d+\.?\d*%$/.test(cell)) {
          const color = cell.startsWith('-') ? 'kw-red' : cell.startsWith('+') ? 'kw-green' : 'kw-blue';
          html += `<td><span class="kw ${color}">${escaped}</span></td>`;
        } else {
          html += `<td>${escaped}</td>`;
        }
      }
      html += `</tr>\n`;
    }
    html += `                </table>\n`;
  }
  
  // 要点列表
  if (item.points && item.points.length > 0) {
    html += `                <ul class="news-list">\n`;
    for (const point of item.points) {
      const pointHtml = escapeHtml(String(point))
        .replace(/\*\*([^*]+)\*\*/g, (_, text) => {
          const color = classifyKwColor(text);
          return `<span class="kw ${color}">${text}</span>`;
        });
      html += `                    <li>${pointHtml}</li>\n`;
    }
    html += `                </ul>\n`;
  }
  
  html += `            </div>`;
  return html;
}

// ============ 生成卡片 ============
function generateCard(category) {
  const map = CAT_MAP[category.id] || { tabCats: category.id, badge: 'badge-analysis', kwColor: 'kw-blue' };
  
  // 计算总条目数
  let totalItems = 0;
  for (const theme of category.themes || []) {
    totalItems += (theme.items || []).length;
  }
  
  // 关键词
  const keywords = (category.keywords || []).join(' ');
  
  let html = `\n    <!-- ===== ${category.title} ===== -->\n`;
  html += `    <div class="card" data-cat="${map.tabCats}" data-keywords="${escapeHtml(keywords)}">\n`;
  html += `        <div class="card-header" onclick="toggleCard(this)">\n`;
  html += `            <div class="card-header-left">\n`;
  html += `                <span class="card-emoji">${category.emoji}</span>\n`;
  html += `                <span class="card-title">${escapeHtml(category.title)}</span>\n`;
  html += `                <span class="card-badge ${map.badge}">${totalItems}条</span>\n`;
  html += `            </div>\n`;
  html += `            <span class="card-toggle">▼</span>\n`;
  html += `        </div>\n`;
  html += `        <div class="card-body">\n`;
  
  let itemIndex = 1;
  for (const theme of category.themes || []) {
    // 如果有多个子主题，添加子主题标题
    if (category.themes.length > 1 && theme.name && theme.name !== category.title) {
      html += `            <div style="font-weight:600;font-size:0.92rem;margin:12px 0 8px;color:var(--text-primary);border-left:3px solid var(--accent-blue);padding-left:8px;">${escapeHtml(theme.name)}</div>\n`;
    }
    
    for (const item of theme.items || []) {
      html += generateNewsItem(item, itemIndex++) + '\n';
    }
  }
  
  html += `        </div>\n`;
  html += `    </div>`;
  
  return html;
}

// ============ 生成关注清单 ============
function generateWatchlist(weeklyWatch) {
  if (!weeklyWatch || weeklyWatch.length === 0) return '';
  
  const importanceColors = {
    high: 'var(--accent-red)',
    medium: 'var(--accent-orange)',
    low: 'var(--accent-blue)',
  };
  
  let html = `\n    <!-- ===== 关注清单 ===== -->\n`;
  html += `    <div class="card" data-cat="analysis domestic-economy intl" data-keywords="关注 清单 预告 财报 事件">\n`;
  html += `        <div class="card-header" onclick="toggleCard(this)">\n`;
  html += `            <div class="card-header-left">\n`;
  html += `                <span class="card-emoji">📌</span>\n`;
  html += `                <span class="card-title">本周关注清单</span>\n`;
  html += `                <span class="card-badge badge-analysis">${weeklyWatch.length}项</span>\n`;
  html += `            </div>\n`;
  html += `            <span class="card-toggle">▼</span>\n`;
  html += `        </div>\n`;
  html += `        <div class="card-body">\n`;
  html += `            <div class="watchlist">\n`;
  
  for (const item of weeklyWatch) {
    const color = importanceColors[item.importance] || importanceColors.medium;
    html += `                <div class="watch-item">\n`;
    html += `                    <strong style="color:${color};">${escapeHtml(item.event)}</strong>\n`;
    if (item.date) html += `                    <span style="font-size:0.8rem;color:var(--text-muted);">${escapeHtml(item.date)}</span>\n`;
    html += `                </div>\n`;
  }
  
  html += `            </div>\n`;
  html += `        </div>\n`;
  html += `    </div>`;
  
  return html;
}

// ============ 生成统计栏 ============
function generateStatsBar(result) {
  // 优先使用 AI 返回的 stats 数据
  if (result.stats && result.stats.length > 0) {
    return '    <div class="stats-bar" id="statsBar">\n' +
      result.stats.map(s => {
        const validColors = ['green', 'red', 'blue', 'orange'];
        const color = validColors.includes(s.color) ? s.color : 'blue';
        return `        <div class="stat-chip">${escapeHtml(s.emoji || '📊')} ${escapeHtml(s.label)} <span class="stat-num ${color}">${escapeHtml(s.value)}</span></div>`;
      }).join('\n') +
      '\n    </div>';
  }
  
  // Fallback：从分类中提取关键数据指标（旧逻辑）
  const stats = [];
  
  for (const cat of result.categories || []) {
    for (const theme of cat.themes || []) {
      for (const item of theme.items || []) {
        const title = item.title || '';
        const summary = item.summary || '';
        const text = title + ' ' + summary;
        
        const gdpMatch = text.match(/GDP[^\d]*([+-]?\d+\.?\d*%)/);
        if (gdpMatch && stats.length < 6) {
          stats.push({ emoji: '🇨🇳', label: 'GDP', value: gdpMatch[1], color: 'green' });
        }
        const lprMatch = text.match(/LPR[^\d]*(\d+\.\d+%)/);
        if (lprMatch && stats.length < 6) {
          stats.push({ emoji: '📉', label: 'LPR', value: lprMatch[1], color: 'blue' });
        }
        const oilMatch = text.match(/原油|WTI[^\$]*\$?(\d+\.?\d*)/);
        if (oilMatch && stats.length < 6 && oilMatch[1]) {
          stats.push({ emoji: '🛢️', label: 'WTI', value: `$${oilMatch[1]}`, color: 'red' });
        }
        const goldMatch = text.match(/黄金|金价[^\d$]*(\d+\.?\d*)/);
        if (goldMatch && stats.length < 6 && goldMatch[1]) {
          stats.push({ emoji: '🥇', label: '黄金', value: `$${goldMatch[1]}`, color: 'orange' });
        }
      }
    }
  }
  
  if (stats.length === 0) return '';
  
  return '    <div class="stats-bar" id="statsBar">\n' +
    stats.map(s => `        <div class="stat-chip">${s.emoji} ${s.label} <span class="stat-num ${s.color}">${s.value}</span></div>`).join('\n') +
    '\n    </div>';
}

// ============ 主流程 ============
function main() {
  // 解析参数
  const args = process.argv.slice(2);
  let jsonPath = args[0];
  
  if (!jsonPath) {
    // 默认使用今天的数据
    const today = getTodayStr();
    const year = today.slice(0, 4);
    const month = `${today.slice(5, 7)}月`;
    jsonPath = join(CONFIG.dataOutputDir, year, month, `${today}-新闻数据.json`);
  }
  
  if (!existsSync(jsonPath)) {
    console.error(`❌ JSON 文件不存在: ${jsonPath}`);
    console.error('请先运行 generate-news.js 生成数据');
    process.exit(1);
  }
  
  console.log(`📂 读取数据: ${jsonPath}`);
  const result = JSON.parse(readFileSync(jsonPath, 'utf-8'));
  
  // 读取模板
  if (!existsSync(CONFIG.templatePath)) {
    console.error(`❌ 模板文件不存在: ${CONFIG.templatePath}`);
    process.exit(1);
  }
  
  const template = readFileSync(CONFIG.templatePath, 'utf-8');
  
  // 确定日期
  const dateStr = result.meta?.generated_at 
    ? result.meta.generated_at.slice(0, 10)  // 已经是北京时间 YYYY-MM-DD 格式
    : getTodayStr();
  
  // 生成标签栏
  const tabsHtml = generateTabs(result.categories || []);
  
  // 生成统计栏
  const statsHtml = generateStatsBar(result);
  
  // 生成卡片
  const cardsHtml = (result.categories || []).map(cat => generateCard(cat)).join('\n');
  
  // 生成关注清单
  const watchlistHtml = generateWatchlist(result.weekly_watch);
  
  // 组合内容
  const contentHtml = [statsHtml, cardsHtml, watchlistHtml].filter(Boolean).join('\n');
  
  // 填充模板
  let html = template
    .replace(/\{\{DATE\}\}/g, dateStr)
    .replace(/\{\{CONTENT\}\}/g, contentHtml);
  
  // 替换标签栏（动态生成）
  const tabsBlockMatch = html.match(/<div class="tabs" id="tabs">[\s\S]*?<\/div>\s*<!--/);
  if (tabsBlockMatch) {
    html = html.replace(tabsBlockMatch[0], `<div class="tabs" id="tabs">\n${tabsHtml}\n</div>\n\n<!--`);
  }
  
  // 添加 intl-tech tab 的 CSS（模板中可能没有）
  if (!html.includes('intl-tech')) {
    html = html.replace(
      '.tab.active[data-cat="analysis"]',
      '.tab.active[data-cat="intl-tech"] { background: var(--accent-purple); }\n.tab.active[data-cat="analysis"]'
    );
  }
  if (!html.includes('domestic-industry')) {
    html = html.replace(
      '.tab.active[data-cat="domestic-politics"]',
      '.tab.active[data-cat="domestic-industry"] { background: var(--accent-cyan); }\n.tab.active[data-cat="domestic-politics"]'
    );
  }
  
  // 输出
  const year = dateStr.slice(0, 4);
  const month = `${dateStr.slice(5, 7)}月`;
  const outputDir = join(CONFIG.htmlOutputDir, year, month);
  const outputPath = join(outputDir, `${dateStr}-新闻总结.html`);
  
  writeFileSync(outputPath, html, 'utf-8');
  console.log(`\n✅ HTML 已生成: ${outputPath}`);
  
  // 统计
  let totalItems = 0;
  for (const cat of result.categories || []) {
    for (const theme of cat.themes || []) {
      totalItems += (theme.items || []).length;
    }
  }
  console.log(`📊 ${result.categories?.length || 0} 个分类，共 ${totalItems} 条新闻`);
  
  return outputPath;
}

main();
