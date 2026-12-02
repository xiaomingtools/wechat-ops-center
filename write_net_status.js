#!/usr/bin/env node
// D4: refresh 10_运营数据/wx_session/net_sync_status.json after a publish_cloud run.
// publish_cloud.ps1 itself never updated this file, so it stayed stale (e.g. 11-29)
// while local data advanced — causing the 18:00 observation check to trust an old
// "SYNCED". This helper re-verifies (local appdata.json vs cloud raw) and writes a
// current-timestamped net_sync_status.json, using the SAME 4-field biz hash as
// wx_network_retry.py so the recorded biz_hash stays comparable across writers.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT   = path.resolve(__dirname, '..');
const LOCAL  = path.join(__dirname, 'data', 'appdata.json');
const CLOUD  = process.env.NET_STATUS_CLOUD ||
  'https://raw.githubusercontent.com/xiaomingtools/wechat-ops-center/main/data/appdata.json';
const OUT    = process.env.NET_STATUS_OUT ||
  path.join(ROOT, '10_运营数据', 'wx_session', 'net_sync_status.json');

function biz4(d) {
  const o = (d || {}).overview || {};
  const s = JSON.stringify({
    followers: o.followers, readers30d: o.totalReaders30d,
    publishedCount: o.publishedCount, latestCheck: o.latestCheck
  }, null, 0);
  return crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
}

async function fetchCloud() {
  try {
    const r = await fetch(CLOUD, { signal: AbortSignal.timeout(25000) });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) { return null; }
}

(async () => {
  let local = null;
  try { local = JSON.parse(fs.readFileSync(LOCAL, 'utf8')); } catch (e) {}
  const localGen = (local && local.generated_at) || '';
  const localBiz = local ? biz4(local) : null;

  const cloud = await fetchCloud();
  const cloudGen = (cloud && cloud.generated_at) || '';
  const cloudBiz = cloud ? biz4(cloud) : null;

  const now = () => new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }).replace('T', '').slice(0, 16) + '+0700';
  const rec = {
    started_at: now(),
    attempts: [{ i: 0, gh_ok: true, network_error: false, writer: 'publish_cloud.ps1' }]
  };

  if (!local) {
    rec.final_state = 'SYNC_FAIL';
    rec.verify = 'local appdata.json missing, cannot verify';
  } else if (!cloud) {
    rec.final_state = 'CLOUD_READBACK_FAIL';
    rec.verify = 'cloud raw readback failed (network or not published), not judged as synced';
  } else if (localBiz === cloudBiz && localGen === cloudGen) {
    rec.final_state = 'SYNCED';
    rec.verify = `cloud consistent (generated_at=${localGen.slice(0, 19)} biz_hash=${localBiz})`;
  } else {
    rec.final_state = 'STALE_CLOUD';
    rec.verify = `cloud stale: local ${localBiz}/${localGen.slice(0, 10)} vs cloud ${cloudBiz}/${cloudGen.slice(0, 10)} (must not judge stale data as synced)`;
  }
  rec.finished_at = now();
  rec.local_data_preserved = !!local;

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(rec, null, 1), 'utf8');
  console.log(JSON.stringify(rec, null, 1));
  process.exit(rec.final_state === 'SYNCED' ? 0 : 1);
})().catch(e => {
  console.error('write_net_status error:', e.message);
  process.exit(2);
});
