#!/usr/bin/env node
/**
 * 开源发布通用安全红线审计脚本（零外部依赖）
 * 在提交或推送前拦截私钥、常见云/平台 Token、本地绝对路径、生产配置与禁止提交的敏感文件。
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const FORBIDDEN_PATHS = [
  '.env',
  '.env.local',
  '.env.guestbook',
  '.guestbook-admin.txt',
  'Commonality.md',
  '.agents',
  '.claude',
  'codex_plan',
  'data',
];

const TEXT_RULES = [
  {
    name: '私钥块',
    re: /BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY/,
  },
  {
    name: '常见 API Token / 云访问密钥',
    re: /\b(?:ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9]{24,}|AKIA[0-9A-Z]{16})\b/,
  },
  {
    name: '本机 macOS/Linux 绝对路径',
    re: /(?:\/Users\/[A-Za-z0-9._-]+\/|file:\/\/\/Users\/|\/Applications\/ServBay)/,
  },
  {
    name: '疑似真实 scrypt 密码哈希',
    re: /scrypt\$[a-f0-9]{16,}\$[a-f0-9]{32,}/i,
  },
];

const BINARY_EXT = /\.(?:woff2?|png|webp|jpe?g|gif|ico|sqlite|db|zip|tar|gz|pyc)$/i;

const findings = [];

for (const rel of FORBIDDEN_PATHS) {
  if (existsSync(join(ROOT, rel))) {
    findings.push({ file: rel, line: 0, rule: '禁止提交的敏感文件或目录', snippet: rel });
  }
}

function scanDir(dir) {
  for (const entry of readdirSync(dir)) {
    if (entry === '.git' || entry === 'node_modules' || entry === 'dist' || entry === '.ssr-temp' || entry === '__pycache__') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      scanDir(full);
      continue;
    }
    const rel = relative(ROOT, full);
    if (rel === 'scripts/audit-secrets.mjs' || rel === 'package-lock.json' || BINARY_EXT.test(rel)) continue;
    if (rel.startsWith('server/data/geoip-')) continue;
    const content = readFileSync(full, 'utf8');
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const rule of TEXT_RULES) {
        if (rule.re.test(line)) {
          findings.push({
            file: rel,
            line: i + 1,
            rule: rule.name,
            snippet: line.trim().slice(0, 120),
          });
        }
      }
    }
  }
}

scanDir(ROOT);

if (findings.length > 0) {
  console.error(`[audit:secrets] 检测到 ${findings.length} 处高危敏感信息或禁止提交文件，已阻止操作：`);
  for (const f of findings.slice(0, 50)) {
    console.error(`  - [${f.rule}] ${f.file}${f.line ? ':' + f.line : ''} -> ${f.snippet}`);
  }
  if (findings.length > 50) {
    console.error(`  ... 其余 ${findings.length - 50} 处已省略`);
  }
  process.exit(1);
}

console.log('[audit:secrets] PASS — 通用密钥、私钥、本地路径与禁止文件扫描 0 命中。');
