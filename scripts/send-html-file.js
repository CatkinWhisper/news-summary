const fs = require('fs');
const cp = require('child_process');

const htmlPath = process.argv[2];
const to = process.argv[3];
const subject = process.argv[4];
const sendJsPath = process.argv[5];

if (!htmlPath || !to || !subject || !sendJsPath) {
  console.error('用法: node send-html-file.js <html文件路径> <收件人> <主题> <send.js路径>');
  process.exit(1);
}

const html = fs.readFileSync(htmlPath, 'utf8');

const result = cp.spawnSync('node', [sendJsPath, to, subject, '--stdin', '--html'], {
  input: html,
  encoding: 'utf8',
  env: { ...process.env },
});

if (result.stdout) console.log(result.stdout);
if (result.stderr) console.error(result.stderr);
process.exit(result.status ?? 0);
