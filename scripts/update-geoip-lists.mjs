#!/usr/bin/env node
/**
 * Sync official open-source IPv4 + IPv6 CIDR lists from Loyalsoldier/geoip
 * (combining MaxMind GeoLite2, IPIP.net, and APNIC allocations) into server/data/.
 * Usage: node scripts/update-geoip-lists.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'server/data');
mkdirSync(outDir, { recursive: true });

const BASE_URL = 'https://raw.githubusercontent.com/Loyalsoldier/geoip/release/text';
const REGIONS = ['cn', 'hk', 'mo', 'tw'];

for (const cc of REGIONS) {
  const url = `${BASE_URL}/${cc}.txt`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  }
  const text = (await res.text()).trim() + '\n';
  const count = text.split('\n').filter(Boolean).length;
  const target = resolve(outDir, `geoip-${cc}.txt`);
  writeFileSync(target, text, 'utf8');
  console.log(`Synced ${cc.toUpperCase()} -> ${target} (${count} IPv4+IPv6 CIDRs, ${(Buffer.byteLength(text) / 1024).toFixed(1)} KB)`);
}
