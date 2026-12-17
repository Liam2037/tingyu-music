'use strict';

const os = require('node:os');
const net = require('node:net');
const http = require('node:http');

function privateSubnetHosts() {
  const hosts = [];
  const seen = new Set();
  for (const list of Object.values(os.networkInterfaces())) {
    for (const address of list || []) {
      if (address.family !== 'IPv4' || address.internal) continue;
      const octets = address.address.split('.').map(Number);
      if (octets[0] === 10 || (octets[0] === 192 && octets[1] === 168) || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)) {
        const prefix = octets.slice(0, 3).join('.');
        if (seen.has(prefix)) continue;
        seen.add(prefix);
        for (let i = 1; i <= 254; i++) hosts.push(`${prefix}.${i}`);
      }
    }
  }
  return hosts;
}

function portOpen(host, port, timeout = 280) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    let done = false;
    const finish = (open) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(timeout, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });
}

function probeFnOS(host, port = 5666) {
  return new Promise((resolve) => {
    const req = http.get({ host, port, path: '/', timeout: 1400, headers: { 'User-Agent': 'TingyuMusic-Discover/1.0' } }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { if (body.length < 8000) body += chunk; });
      res.on('end', () => resolve(/<title[^>]*>\s*飞牛|fnOS|飞牛 fnOS/i.test(body)));
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

/**
 * A fast, polite LAN sweep for NAS services. Only TCP connect attempts are made
 * against private LAN addresses; no credentials are sent.
 */
async function discoverLan({ onProgress } = {}) {
  const hosts = privateSubnetHosts();
  const ports = [445, 5005, 5666];
  const local = new Set();
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) local.add(a.address);
  }
  const targets = [];
  for (const host of hosts) {
    if (local.has(host)) continue;
    for (const port of ports) targets.push({ host, port });
  }
  const found = new Map();
  let next = 0;
  let done = 0;
  let lastProgress = 0;
  const workers = Array.from({ length: 96 }, async () => {
    while (next < targets.length) {
      const target = targets[next++];
      const open = await portOpen(target.host, target.port);
      done++;
      if (open) {
        if (!found.has(target.host)) found.set(target.host, { host: target.host, smb: false, webdav: false, fnos: false, fnosUrl: null });
        const entry = found.get(target.host);
        if (target.port === 445) entry.smb = true;
        if (target.port === 5005) entry.webdav = true;
        if (target.port === 5666) { entry.fnos = true; entry.fnosUrl = `http://${target.host}:5666`; }
      }
      if (onProgress && Date.now() - lastProgress > 120) {
        lastProgress = Date.now();
        onProgress({ done, total: targets.length });
      }
    }
  });
  await Promise.all(workers);
  for (const entry of found.values()) {
    if (entry.fnos) entry.fnos = await probeFnOS(entry.host);
  }
  return [...found.values()]
    .filter((entry) => entry.fnos || entry.smb || entry.webdav)
    .sort((a, b) => Number(b.fnos) - Number(a.fnos) || a.host.localeCompare(b.host, undefined, { numeric: true }));
}

module.exports = { discoverLan, portOpen, privateSubnetHosts };
