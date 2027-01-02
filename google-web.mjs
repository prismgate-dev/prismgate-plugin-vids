import { createHash } from 'node:crypto';

function cookieMap(cookies = []) {
  const map = new Map();
  for (const c of cookies) {
    if (c?.name && c.value !== undefined) map.set(c.name, String(c.value));
  }
  return map;
}

export function buildSapisidAuth(cookies, origin) {
  const map = cookieMap(cookies);
  const ts = Math.floor(Date.now() / 1000);
  const parts = [];
  const sign = (label, val) => {
    if (!val) return;
    const digest = createHash('sha1').update(`${ts} ${val} ${origin}`).digest('hex');
    parts.push(`${label} ${ts}_${digest}`);
  };
  const sapisid = map.get('SAPISID') || map.get('__Secure-3PAPISID');
  sign('SAPISIDHASH', sapisid);
  sign('SAPISID1PHASH', map.get('__Secure-1PAPISID'));
  sign('SAPISID3PHASH', map.get('__Secure-3PAPISID'));
  return parts.join(' ');
}

// 仅从当前产品页面的账号控件取身份。禁止扫描对话、文档、账号切换列表。
// 宿主会把 pageIdentity 序列化后以 (origin, mask, reveal) 调用；直接调用时仍兼容 (origin, reveal)。
export function currentGoogleIdentity(origin, mask, reveal) {
  if (typeof mask !== 'function') {
    reveal = mask;
  }
  if (location.origin !== origin) return null;
  const values = new Set();
  const add = value => {
    if (typeof value !== 'string') return;
    for (const match of value.matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi))
      values.add(match[0].toLowerCase());
  };
  add(window.WIZ_global_data?.oPEP7c);
  for (const el of document.querySelectorAll(
    'a[href^="https://accounts.google.com/SignOutOptions"], [aria-label^="Google Account:"], [aria-label^="Google 账号"], [aria-label^="Google 帐号"], ms-account-menu button, ms-user-menu button, [data-test-id="account-menu-button"]'
  )) {
    if (!el.getClientRects().length || el.closest('[role="menu"],[role="listbox"],[contenteditable="true"]')) continue;
    for (const attr of ['aria-label', 'title', 'data-email']) add(el.getAttribute(attr));
  }
  if (values.size !== 1) return null;
  if (reveal) return [...values][0];
  const [user, domain] = [...values][0].split('@');
  return user.slice(0, user.length > 4 ? 2 : 1) + '•••' + (user.length > 3 ? user.slice(-2) : '') + '@' + domain;
}
