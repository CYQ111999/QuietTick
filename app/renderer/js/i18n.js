/**
 * 静刻 QuietTick 中英文双语层。
 * - 默认中文；语言写入 settings.general.language，并镜像到 localStorage。
 * - tr(text) 把中文文案转为英文；applyI18n() + MutationObserver 自动覆盖静态与动态 DOM 文案。
 * - 纯文本替换，不发起任何网络请求，不影响摄像头检测与统计口径。
 */
import { api } from './api.js';
import { tr as coreTr } from './i18n-core.js';

export const LANG_KEY = 'quiet_tick_lang';
const CJK = /[\u4e00-\u9fff]/;
let lang = 'zh';
let observer = null;
const trackedNodes = new Set();
const trackedAttrs = new Set();
const originalText = new WeakMap();
const lastEnglishText = new WeakMap();
const attrOriginal = new WeakMap();
const attrLastEnglish = new WeakMap();

export const tr = (text) => coreTr(text, lang);
export const t = tr;

export function getLang() { return lang; }

function applyTextNode(node) {
  const val = node.nodeValue || '';
  if (!CJK.test(val)) return;
  originalText.set(node, val);
  const en = tr(val);
  lastEnglishText.set(node, en);
  trackedNodes.add(node);
  node.nodeValue = en;
}

function applyAttr(el, attr) {
  const val = el.getAttribute(attr);
  if (!val || !CJK.test(val)) return;
  attrOriginal.set(el, { ...(attrOriginal.get(el) || {}), [attr]: val });
  const en = tr(val);
  attrLastEnglish.set(el, { ...(attrLastEnglish.get(el) || {}), [attr]: en });
  trackedAttrs.add(el);
  el.setAttribute(attr, en);
}

const ATTRS = ['title', 'placeholder', 'aria-label'];

export function applyI18n(root = document.body) {
  if (!root) return;
  if (observer) observer.disconnect();
  if (lang === 'en') {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => {
        if (!n.nodeValue || !CJK.test(n.nodeValue)) return NodeFilter.FILTER_REJECT;
        const p = n.parentElement;
        if (p && /^(SCRIPT|STYLE|NOSCRIPT)$/i.test(p.tagName)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walk.nextNode()) nodes.push(walk.currentNode);
    nodes.forEach(applyTextNode);
    const els = [root, ...root.querySelectorAll('*')];
    els.forEach((el) => ATTRS.forEach((a) => applyAttr(el, a)));
  } else {
    for (const node of trackedNodes) {
      if (node.nodeValue === lastEnglishText.get(node)) {
        const orig = originalText.get(node);
        if (orig != null) node.nodeValue = orig;
      }
    }
    for (const el of trackedAttrs) {
      const last = attrLastEnglish.get(el) || {};
      const orig = attrOriginal.get(el) || {};
      for (const a of ATTRS) if (orig[a] != null && el.getAttribute(a) === last[a]) el.setAttribute(a, orig[a]);
    }
  }
  document.title = tr('静刻 QuietTick');
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  if (observer) observer.observe(document.body, OBSERVER_OPTS);
}

const OBSERVER_OPTS = {
  childList: true, characterData: true, subtree: true,
  attributes: true, attributeFilter: ATTRS
};

function watchDom() {
  if (observer) observer.disconnect();
  observer = new MutationObserver(() => {
    if (lang === 'en') applyI18n(document.body);
  });
  observer.observe(document.body, OBSERVER_OPTS);
}

export function setLang(next, { persist = true } = {}) {
  const target = next === 'en' ? 'en' : 'zh';
  if (target === lang) { applyI18n(document.body); return lang; }
  lang = target;
  try { localStorage.setItem(LANG_KEY, lang); } catch {}
  if (persist) api.setSettings({ general: { language: lang } }).catch(() => {});
  applyI18n(document.body);
  window.dispatchEvent(new CustomEvent('focusguard:language', { detail: { lang } }));
  return lang;
}

export function initLang(settings) {
  let saved = settings?.general?.language;
  if (!saved) { try { saved = localStorage.getItem(LANG_KEY); } catch {} }
  lang = saved === 'en' ? 'en' : 'zh';
  try { localStorage.setItem(LANG_KEY, lang); } catch {}
  applyI18n(document.body);
  watchDom();
  return lang;
}

export function onLangChange(fn) {
  window.addEventListener('focusguard:language', fn);
  return () => window.removeEventListener('focusguard:language', fn);
}
