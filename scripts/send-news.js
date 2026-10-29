/**
 * 新闻总结推送脚本
 * 读取最新生成的 HTML 文件，推送到 QQ邮箱 + 微信文件传输助手
 * 
 * 用法：
 *   node send-news.js [--email] [--wechat] [--all]
 *   node send-news.js              # 默认 --all
 *   node send-news.js --email      # 只发邮件
 *   node send-news.js --wechat     # 只发微信
 *   node send-news.js --html-path  # 指定 HTML 文件路径
 * 
 * 依赖：
 *   - QQ邮箱：send.js + 环境变量 QQ_EMAIL_ACCOUNT / QQ_EMAIL_AUTH_CODE
 *   - 微信：send_wechat_file.py + pyautogui 等
 */

import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { execSync, spawn } from 'child_process';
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
/** 获取北京时间（UTC+8）的 YYYY-MM-DD 日期字符串 */
function getBeijingDate() {
  const now = new Date();
  const bjStr = now.toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' });
  return bjStr.slice(0, 10); // YYYY-MM-DD
}

// ============ 配置（优先级：news-config.json > 默认值） ============
const CONFIG = {
  htmlOutputDir: userConfig.output?.htmlDir || 'D:\\Lyra\\Desktop\\小艾子的神奇口袋\\新闻总结',
  emailEnabled: userConfig.email?.enabled !== false,
  emailRecipient: userConfig.email?.recipient || '',
  wechatEnabled: userConfig.wechat?.enabled !== false,
  wechatContact: userConfig.wechat?.contact || '文件传输助手',
  sendJsPath: join(__dirname, '..', 'skills', 'QQ邮箱', 'scripts', 'send.js'),
  wechatFileScript: join(__dirname, 'send_wechat_file.py'),
  wechatFileScript: 'C:\\Users\\Lyra\\.workbuddy\\scripts\\send_wechat_file.py',
};

// ============ 找到最新的 HTML 文件 ============
function findLatestHtml(customPath) {
  if (customPath && existsSync(customPath)) {
    return customPath;
  }

  // 按日期找今天的文件（北京时间）
  const today = getBeijingDate();
  const year = today.slice(0, 4);
  const month = `${today.slice(5, 7)}月`;
  
  const todayPath = join(CONFIG.htmlOutputDir, year, month, `${today}-新闻总结.html`);
  if (existsSync(todayPath)) {
    return todayPath;
  }

  // 找不到今天的，尝试找最新的（遍历年/月目录）
  console.error(`❌ 找不到今天的 HTML 文件: ${todayPath}`);
  console.error('请先运行 generate-news.js + generate-html.js');
  return null;
}

// ============ QQ邮箱推送 ============
function sendEmail(htmlPath) {
  console.log('\n📧 [QQ邮箱] 开始推送...');
  
  const today = getBeijingDate();
  const subject = `📰 每日新闻总结 ${today}`;
  
  const htmlContent = readFileSync(htmlPath, 'utf-8');
  const sendJs = CONFIG.sendJsPath;

  return new Promise((resolve, reject) => {
    const child = spawn('node', [sendJs, CONFIG.emailRecipient, subject, '--stdin', '--html'], {
      stdio: ['pipe', 'inherit', 'inherit'],
    });

    // 写入 HTML 内容并关闭 stdin
    child.stdin.write(htmlContent, 'utf-8');
    child.stdin.end();

    child.on('close', (code) => {
      if (code === 0) {
        console.log('  ✅ 邮件发送成功！');
        resolve(true);
      } else {
        reject(new Error(`send.js 退出码: ${code}`));
      }
    });

    child.on('error', (err) => {
      reject(err);
    });

    // 30秒超时
    setTimeout(() => {
      child.kill();
      reject(new Error('邮件发送超时(30s)'));
    }, 30000);
  });
}

// ============ 微信推送 ============
function sendWechat(htmlPath) {
  console.log('\n💬 [微信] 开始推送...');
  console.log('  ⚠️ 微信推送会自动操作窗口，请不要移动鼠标/键盘');
  
  try {
    // 直接用 cmd 执行 Python 脚本，避免 PowerShell 包裹导致超时
    const cmd = `python "${CONFIG.wechatFileScript}" "${CONFIG.wechatContact}" "${htmlPath}"`;
    
    execSync(cmd, {
      shell: 'cmd.exe',
      encoding: 'utf-8',
      timeout: 120000,  // 微信操作较慢（启动+登录+搜索+发送），120秒超时
      windowsHide: false,  // 需要窗口可见才能操作
    });
    
    console.log('  ✅ 微信文件发送成功！');
    return true;
  } catch (err) {
    if (err.killed) {
      console.error('  ❌ 微信发送超时（120秒）');
    } else {
      console.error('  ❌ 微信发送失败:', err.message?.substring(0, 200));
    }
    return false;
  }
}

// ============ 主流程 ============
async function main() {
  const args = process.argv.slice(2);
  
  // 解析参数
  let sendEmailFlag = false;
  let sendWechatFlag = false;
  let customHtmlPath = null;
  
  if (args.length === 0 || args.includes('--all')) {
    sendEmailFlag = CONFIG.emailEnabled;
    sendWechatFlag = CONFIG.wechatEnabled;
  }
  if (args.includes('--email')) sendEmailFlag = true;
  if (args.includes('--wechat')) sendWechatFlag = true;
  
  const pathIdx = args.indexOf('--html-path');
  if (pathIdx !== -1 && args[pathIdx + 1]) {
    customHtmlPath = args[pathIdx + 1];
  }

  // 找到 HTML 文件
  const htmlPath = findLatestHtml(customHtmlPath);
  if (!htmlPath) {
    process.exit(1);
  }
  
  console.log(`📂 HTML 文件: ${htmlPath}`);
  
  let results = { email: null, wechat: null };

  // 推送
  if (sendEmailFlag) {
    try {
      results.email = await sendEmail(htmlPath);
    } catch (err) {
      console.error('  ❌ 邮件发送失败:', err.message);
      results.email = false;
    }
  }
  
  if (sendWechatFlag) {
    results.wechat = sendWechat(htmlPath);
  }

  // 汇总
  console.log('\n============================================');
  console.log('  推送结果汇总');
  console.log('============================================');
  if (sendEmailFlag) console.log(`  📧 邮件: ${results.email ? '✅ 成功' : '❌ 失败'}`);
  if (sendWechatFlag) console.log(`  💬 微信: ${results.wechat ? '✅ 成功' : '❌ 失败'}`);
  console.log('============================================\n');

  // 只要有一个成功就不算失败
  const anySuccess = (sendEmailFlag && results.email) || (sendWechatFlag && results.wechat);
  if (!anySuccess) {
    process.exit(1);
  }
}

main();
