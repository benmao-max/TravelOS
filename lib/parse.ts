// 不靠 AI 的一句話解析。沒有網路或 AI 時使用。
// 原則:寧可留空讓使用者補,也不要填錯。
import { addDays, dayDiff, isDate, todayStr } from '@core/dates.ts';
import { cleanDraft } from '@core/validate.ts';
import { MAX_DAYS, NEEDS, STYLES, type TripDraft } from '@core/types.ts';
import { findCity } from '../data/places.ts';
import { KNOWN } from './geo.ts';
import { knownTown, lang } from './i18n.ts';

const D: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const C = '0-9零〇一二兩两三四五六七八九十百', CN = '零〇一二兩两三四五六七八九十百';
// 阿拉伯數字與中文數字分開取,「3/14兩人」才不會黏成一個數字
const NUM = `(?:\\d+(?!\\d)|[${CN}]+(?![${CN}]))`, NOT = '';
const UNIT = '萬千個人天元位晚歲點夜週次間房月年樓折%名成';

export function cnNum(s: string): number | null {
  if (/^\d+$/.test(s)) return Number(s);
  if (!/^[零〇一二兩两三四五六七八九十百]+$/.test(s)) return null;
  if (/[一二兩两三四五六七八九]{2}/.test(s)) return null; // 「兩三萬」是概數,不猜
  let total = 0, cur = 0;
  for (const c of s) {
    if (c === '百') { total += (cur || 1) * 100; cur = 0; } else if (c === '十') { total += (cur || 1) * 10; cur = 0; } else cur = D[c];
  }
  return total + cur;
}

/** 從哪裡出發:「從高雄出發」「高雄出發」「人在高雄」「住高雄」 */
function originOf(t: string): string | null {
  const s = t.replace(/臺/g, '台'); for (const k of KNOWN) if (!COUNTRY.test(k) && new RegExp(`(?:從|由|自)\\s*${k}\\s*(?:出發|起飛|飛|搭|去|到)|(?:^|[，,。、\\s])${k}\\s*(?:出發|起飛)|(?:人在|我住|住在)\\s*${k}`).test(s)) return findCity(k)?.name ?? k; return null;
}
const LINK = new RegExp(`^[\\s，,]*(?:(?:玩|待|住|留)?\\s*${NUM}\\s*(?:天|日|晚|夜|泊)?(?:\\s*${NUM}\\s*(?:晚|夜))?)?[\\s，,]*(?:、|和|跟|與|及|還有|→|->|>|\\+|接著|然後|之後|最後|再|轉)*[\\s，,]*(?:去|到|飛|飛到|飛去|玩|前往|轉往|往)?[\\s，,]*$`);
/** 一次去好幾個地方:「東京和首爾」「先去東京 3 天再到大阪 2 天」。中間要有連接的字,「北海道札幌」不算兩站 */
function stopsIn(t: string): { name: string; nights: number | null }[] {
  const s = t.replace(/臺/g, '台'), hits: { name: string; at: number; end: number }[] = []; let rest = s;
  for (const k of KNOWN) { if (COUNTRY.test(k)) continue; rest = rest.replace(/^[a-z]/i.test(k) ? new RegExp(`\\b${k}\\b`, 'gi') : new RegExp(k, 'g'), (m, i: number) => {
    const clause = rest.slice(Math.max(0, i - 6), i).split(/[，,。；;！!\s、和跟]/).pop()!, after = rest.slice(i + m.length, i + m.length + 4); if (!(/(不要去?|不去|不想去?|不是|去過|玩過|從|由|自|除了|住|人在)[^去飛]*$/.test(clause) || /^(出發|人|去過|玩過|已經|起飛)/.test(after))) hits.push({ name: findCity(m)?.name ?? m, at: i, end: i + m.length }); return '＿'.repeat(m.length); }); }
  hits.sort((a, b) => a.at - b.at); let best: typeof hits = [], run: typeof hits = [];
  for (const h of hits) { const p = run.at(-1), gap = p ? s.slice(p.end, h.at) : ''; if (p && gap && LINK.test(gap)) { if (p.name !== h.name) run.push(h); } else run = [h]; if (run.length > best.length) best = [...run]; }
  if (best.length < 2) return []; const n = best.map((h, i) => { const m = s.slice(h.end, best[i + 1]?.at ?? h.end + 10).match(new RegExp(`^[\\s，,]*(?:玩|待|住|留)?\\s*(${NUM})\\s*(天|日|晚|夜|泊)`)); return m ? cnNum(m[1]) : null; });
  if (n.slice(0, -1).every((x) => x === null)) n[n.length - 1] = null; // 「東京和首爾六天」是整趟六天
  return best.map((h, i) => ({ name: h.name, nights: n[i] }));
}
const COUNTRY = /^(日本|韓國|泰國|越南|馬來西亞|菲律賓|法國|英國|義大利|德國|瑞士|西班牙|美國|加拿大|澳洲|紐西蘭|土耳其|台灣)$/;
function destination(t: string): string | null {
  const hits: { name: string; v: number }[] = [];
  let rest = t.replace(/臺/g, '台');
  for (const k of KNOWN) {
    const re = /^[a-z]/i.test(k) ? new RegExp(`\\b${k}\\b`, 'gi') : new RegExp(k, 'g');
    rest = rest.replace(re, (m, i: number) => {
      const before = rest.slice(Math.max(0, i - 6), i), after = rest.slice(i + m.length, i + m.length + 4);
      const clause = before.split(/[，,。；;！!\s]/).pop()!;
      if (/(不要去?|不去|不想去?|不是|去過|玩過|從|除了|住|人在)[^去飛]*$/.test(clause) || /^(出發|人|去過|玩過|已經|飛)/.test(after)) return '＿'.repeat(m.length);
      hits.push({ name: findCity(m)?.name ?? m, v: (/(去|飛|到|玩|前往|想)$/.test(clause) ? 1000 : 0) - i });
      return '＿'.repeat(m.length); // 長名稱先比對,避免「濟州島」又被當成「濟州」
    });
  }
  const city = hits.filter((h) => !COUNTRY.test(h.name)); // 「日本福岡」取福岡
  if (city.length) return city.sort((a, b) => b.v - a.v)[0].name;
  if (hits.length) return hits.sort((a, b) => b.v - a.v)[0].name;
  // 不在清單上的地名:抓「去／飛／前往」後面的詞,遇到動詞、數字就停
  const g = t.match(new RegExp(`(?:去|飛往|飛|前往|目的地[是::]?)(?!過|年|了)\\s*([A-Za-z][A-Za-z ]{2,19}|[\\u4e00-\\u9fff]{2,6}?)(?=[看玩旅自吃逛度跟和的泡滑拜找住過走跨賞拍參待,，。、!！?？\\s${C}]|$)`));
  const s = g?.[1].trim();
  return !s || /^(哪|那|國外|海外|旅|出國|玩|外面|一趟|走走|海邊|山上|溫泉|泡|看|滑|吃|逛|蜜月|度|放鬆|參加|找)/.test(s) ? null : s;
}

function dates(t: string, today: string) {
  const mk = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const pick = (y: number | null, m: number, d: number, from = today): string | null => {
    if (y) return isDate(mk(y, m, d)) ? mk(y, m, d) : null;
    const yy = Number(from.slice(0, 4));
    return [mk(yy, m, d), mk(yy + 1, m, d)].find((x) => isDate(x) && x >= from) ?? null;
  };
  const re = new RegExp(`(?<![${C}./])(?:(20\\d{2})\\s*[-/.年]\\s*)?(${NUM})\\s*(月|[-/.])\\s*(${NUM})${NOT}\\s*([號号日])?(?!\\s*[${UNIT}小])`, 'g');
  const found = [...t.matchAll(re)].map((x) => ({ y: x[1] ? Number(x[1]) : null, m: cnNum(x[2])!, d: cnNum(x[4])!, at: x.index!, end: x.index! + x[0].length }))
    .filter((x) => x.m >= 1 && x.m <= 12 && x.d >= 1 && x.d <= 31 && !/(生日|紀念日)[是在為:：]?\s*$/.test(t.slice(Math.max(0, x.at - 6), x.at)));
  let dep: string | null = null, ret: string | null = null;
  const [a, b] = found;
  if (a && /^\s*(或|、\s*\d)|之間/.test(t.slice(a.end, a.end + 12))) return { dep, ret }; // 「10 號或 17 號」還沒決定
  if (a && b) {
    const mid = t.slice(a.end, b.at), range = /^[^，,。]{0,4}?(到|至|~|-|–|—)\s*$/.test(mid) || /^[^。]{0,8}$/.test(mid) && /^\s*(回|返)/.test(t.slice(b.end));
    if (range) { dep = pick(a.y, a.m, a.d); if (dep) ret = pick(b.y, b.m, b.d, dep); }
    else { const go = found.filter((x) => /^\s*(出發|去|飛|起)/.test(t.slice(x.end))); if (go.length === 1) dep = pick(go[0].y, go[0].m, go[0].d); } // 看不出關係就不猜
  } else if (a) {
    dep = pick(a.y, a.m, a.d);
    const tail = t.slice(a.end).match(new RegExp(`^\\s*(?:到|至|~|-|–|—)\\s*(${NUM})${NOT}\\s*[號号日]?(?!\\s*[${UNIT}小/])`)), d = tail ? cnNum(tail[1]) : null;
    if (dep && d && d >= 1 && d <= 31) {
      const y = Number(dep.slice(0, 4)), m = Number(dep.slice(5, 7));
      const same = mk(y, m, d); // 「28 號到 2 號」= 跨到下個月
      ret = isDate(same) && same >= dep ? same : m === 12 ? pick(y + 1, 1, d) : pick(y, m + 1, d);
    }
  }
  if (dep && !ret) {
    const all = [...t.matchAll(new RegExp(`(請假|休|提前|還有|剩)?(玩|待|住|共|總共|為期)?\\s*(?<![~\\-月到])(?<!\\d(?=\\d))(?<![${CN}](?=[${CN}]))(${NUM})\\s*天(?!後|前|內)\\s*(${NUM}\\s*[夜晚])?`, 'g'))].filter((x) => !x[1]);
    const best = all.find((x) => x[4]) ?? (new Set(all.map((x) => x[3])).size === 1 ? all[0] : undefined), n = best ? cnNum(best[3]) : null;
    if (n && n >= 1 && n <= MAX_DAYS) ret = addDays(dep, n - 1);
  }
  if (dep && ret && dayDiff(dep, ret) >= MAX_DAYS) ret = null;
  return { dep, ret };
}

const PER = new RegExp(`每人|每個人|人均|平均一人|一個?人(?=\\s*(?:預算|大概|大約|約|抓|花)?\\s*(?:\\d{4,}|${NUM}\\s*萬))`);
function people(t: string): number | null {
  let s = t.replace(new RegExp(PER.source, 'g'), '，').replace(new RegExp(`${NUM}\\s*(?:-|~|到|至|、|或)\\s*${NUM}\\s*(?:個|位|名)?\\s*(?:人|位|大人)?`, 'g'), '，');
  if (new RegExp(`(?<![個位名${C}]\\s*)(?:大人|成人)\\s*${NUM}\\s*(?:個|位|名)`).test(s)) s = s.replace(new RegExp(`(大人|成人|小孩|孩子)\\s*(${NUM})\\s*(?:個|位|名)`, 'g'), '$2個$1 ');
  const sum = [...s.matchAll(new RegExp(`(${NUM})\\s*(?:個|位|名)?\\s*(大人|成人|小孩|孩子|小朋友|兒童|嬰兒|長輩|大(?![阪家概約])|小(?![時吃]))`, 'g'))];
  if (sum.length) { if (sum.some((x) => cnNum(x[1]) === null) || !sum.some((x) => x[2].startsWith('大') || x[2] === '成人')) return null; /* 只提到小孩時,大人幾位要問 */ return sum.reduce((n, x) => n + cnNum(x[1])!, 0) || null; }
  const m = s.match(new RegExp(`(${NUM})\\s*(?:個|名)?\\s*(?:人(?![份房])|位)`));
  if (m) return cnNum(m[1]);
  if (/一家([三四五六])口/.test(t)) return D[t.match(/一家([三四五六])口/)![1]];
  if (/(獨旅|自己一個人|自己去)/.test(t)) return 1;
  if (/(我和|我跟|跟|和|帶)(女友|男友|女朋友|男朋友|老婆|老公|太太|先生|媽媽|爸爸)(?![和跟、])/.test(t)) return 2;
  return null;
}

function budget(t: string, n: number | null): number | null {
  const amts: { v: number; at: number }[] = [];
  let bad = false;
  const foreign = /^\s*(日幣|日圓|日元|円|韓元|韓幣|韓圜|泰銖|美金|美元|歐元|港幣|人民幣|英鎊|坡幣)/;
  const add = (v: number, at: number, end: number) => { if (foreign.test(t.slice(end)) || new RegExp(`${NUM}\\s*(?:萬)?\\s*(?:-|~|到|至|,|、)\\s*$`).test(t.slice(0, at)) || /(晚|機票|住宿|飯店|門票|房費|車票)[^，,。]{0,3}$/.test(t.slice(0, at)) && !/預算/.test(t)) bad = true; amts.push({ v, at }); };
  const stop = '(?!\\s*[個人天位月晚號日/歲間])';
  const wan = new RegExp(`(\\d+(?:\\.\\d+)?|${NUM})\\s*萬(?:(\\d{4})${NOT}|([一二兩三四五六七八九1-9])千(?:([一二兩三四五六七八九1-9])百?)?|([一二兩三四五六七八九1-9])${NOT}${stop})?`, 'g');
  for (const x of t.matchAll(wan)) {
    const a = /^[\d.]+$/.test(x[1]) ? Number(x[1]) : cnNum(x[1]); if (a === null) continue;
    const one = (s?: string) => (s ? cnNum(s) ?? 0 : 0);
    add(Math.round(a * 10000) + (x[2] ? Number(x[2]) : x[3] ? one(x[3]) * 1000 + one(x[4]) * 100 : one(x[5]) * 1000), x.index!, x.index! + x[0].length);
  }
  if (!amts.length) for (const x of t.matchAll(/(?:NT\$?|TWD|\$)\s*(\d{4,8})(?!\d)|(?<!\d)(\d{4,8})(?!\d)(?=\s*(?:元|塊|台幣|新台幣|日幣|日圓|日元|円|韓|泰銖|美))|預算[^\d，,。]{0,5}(\d{4,8})(?!\d)/gi)) add(Number(x[1] ?? x[2] ?? x[3]), x.index!, x.index! + x[0].length);
  if (bad || !amts.length) return null;
  const v = amts.length === 1 ? amts[0] : amts.filter((x) => /(總預算|預算|總共|全部)[^，,。\d]{0,4}$/.test(t.slice(0, x.at)))[0];
  if (!v || (amts.length > 1 && !/(總預算|預算|總共|全部)/.test(t))) return null;
  if (PER.test(t)) return n ? v.v * n : null; // 只知道每人多少、不知道幾個人,就不要當成總預算
  return v.v;
}

const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
// 跟一般單字撞名的英文地名:小寫時不當成地名
const WORDS = new Set('nice bath reading split mobile cork tours of male van orange lens essen love food trip march may bali-hai'.split(' '));
const WANT: [RegExp, string][] = [[/food|eat|restaurant|グルメ|食べ歩き|맛집|음식/i, '美食'], [/shopping|買い物|ショッピング|쇼핑/i, '購物'], [/museum|temple|shrine|histor|culture|文化|歴史|神社|문화|역사/i, '文化'], [/nature|hiking|自然|자연/i, '自然'], [/kids?\b|child|family|子ども|子供|子連れ|아이|가족/i, '親子'], [/parents|elderly|両親|シニア|부모님|어르신/i, '長輩'], [/wheelchair|車椅子|휠체어/i, '輪椅']];
/** 句子裡認得的地名,從最長的開始比;「從哪裡出發」的不算 */
function townsIn(t: string): { q: string; zh: string; v: number; at: number }[] {
  const out: { q: string; zh: string; v: number; at: number }[] = [], add = (q: string, zh: string, at: number) => {
    const before = t.slice(Math.max(0, at - 14), at).toLowerCase(), after = t.slice(at + q.length, at + q.length + 4); let v = 0;
    if (/\b(from|leaving|leave)\s+(the\s+)?$/.test(before) || /^\s*(から|より|発|에서|출발)/.test(after)) v -= 5; if (/\b(to|in|visit|visiting|around|explore)\s+(the\s+)?$/.test(before) || /^\s*(へ|に|行き|旅行|まで|로|으로|에(?!서)|여행)/.test(after)) v += 3; if (/^[A-Z]/.test(q)) v += 1; out.push({ q, zh, v: v - at / 1000, at });
  };
  for (const m of t.matchAll(/[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.-]*(?:\s+[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.-]*)*/g)) { const w = [...m[0].matchAll(/\S+/g)]; for (let i = 0; i < w.length; i++) for (let n = Math.min(4, w.length - i); n; n--) { const q = w.slice(i, i + n).map((x) => x[0]).join(' ').replace(/[.'’-]+$/, ''), zh = q.length > 2 && !WORDS.has(q) ? knownTown(q) : null; if (zh) { add(q, zh, m.index + w[i].index); i += n - 1; break; } } }
  for (const m of t.matchAll(/[\u3040-\u30ff\u4e00-\u9fff]{2,}|[\uac00-\ud7a3]{2,}/g)) for (let i = 0; i < m[0].length - 1; i++) for (let n = Math.min(12, m[0].length - i); n > 1; n--) { const q = m[0].slice(i, i + n), zh = knownTown(q); if (zh) { add(q, zh, m.index + i); i += n - 1; break; } }
  return out.sort((a, b) => b.v - a.v);
}
/** 英、日、韓文的簡單句子(沒有 AI 時用):先換成中文寫法,再走同一套規則。看不懂就留空 */
function foreign(text: string): string {
  let t = text.normalize('NFKC'); const list = townsIn(t), to = list.find((x) => x.v > -4)?.zh ?? null, home = list.find((x) => x.v <= -4)?.zh ?? null, row = list.filter((x) => x.v > -4).sort((a, b) => a.at - b.at);
  const JOIN = /^[\s,、&+→>]*(?:(?:for\s+)?\d+\s*(?:days?|nights?|日間?|泊|박|일)\s*(?:in\s*)?)?(?:and|then|と|と、|から|그리고|와|과|하고|랑|에서)?[\s,、]*(?:then|to|and|in)?[\s,、]*(?:for\s+)?(?:\d+\s*(?:days?|nights?)\s*(?:in|to)?\s*)?$/i, many = row.length > 1 && row.every((x, i) => !i || JOIN.test(t.slice(row[i - 1].at + row[i - 1].q.length, x.at)) && t.slice(row[i - 1].at + row[i - 1].q.length, x.at).trim() !== '') ? [...new Set(row.map((x) => x.zh))] : []; for (const x of list) t = t.replace(x.q, ' ');
  t = t.replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?/gi, (_m, a, d) => `${MON.indexOf(a.toLowerCase().slice(0, 3)) + 1}/${d}`).replace(/(\d+)\s*(?:泊|박)\s*(\d+)\s*(?:日間?|일)/g, ' $2天 ').replace(/(\d+)\s*(?:泊|박|nights?)(?!\s*\d)/gi, (_m, n) => ` ${Number(n) + 1}天 `).replace(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/g, '$1/$2').replace(/(\d{1,2})月\s*(\d{1,2})日/g, '$1/$2');
  t = t.replace(/(\d)\s*(?:to|until|through|から|부터|まで)\s*(?=\d)(?!\d+\s*(?:天|days?|日間|일간))/gi, '$1到').replace(/(\d)\s*(?:から|부터|より|에)(?!\s*\d)/g, '$1 ').replace(/(\d+)\s*(?:days?|日間|일간)/gi, '$1天').replace(/(\d+)\s*(?:people|persons?|adults?|travell?ers?|人|名|명)/gi, '$1個人').replace(/\b(?:for|with)\s+two\b/gi, '2個人').replace(/(?<!NT)\$\s*[\d,.]+k?/gi, ' '); // 只寫 $ 分不出是哪國的錢,不要當成台幣
  return `${home ? `從${home}出發，` : ''}${many.length > 1 ? `去${many.join('、')} ` : to ? `去${to} ` : ''}${t} ${WANT.filter(([r]) => r.test(text)).map(([, w]) => w).join(' ')}`;
}
export function parseOffline(text: string, today = todayStr()): TripDraft {
  if (lang() !== 'zh') text = foreign(text);
  // NFKC 把全形數字、波浪號轉成半形;只去掉數字千分位的逗號,其他逗號保留當斷句
  const t = text.normalize('NFKC').replace(/\s+/g, ' ').replace(/(?<!\d)\d{1,3}(?:,\d{3})+(?!\d)/g, (s) => s.replace(/,/g, ''));
  const { dep, ret } = dates(t, today), n = people(t);
  const says = (re: RegExp) => [...t.matchAll(new RegExp(re.source, 'g'))].some((m) => !/(不|沒|沒有|別|免)[帶要想去有]{0,2}$/.test(t.slice(Math.max(0, m.index! - 3), m.index!)));
  const needs = NEEDS.filter((x) => says(new RegExp(x))), styles = STYLES.filter((x) => says(new RegExp(x)));
  if (says(/爸媽|父母|長輩|阿公|阿嬤|爺爺|奶奶|公婆|岳父|岳母/)) needs.push('長輩');
  if (says(/小孩|孩子|寶寶|小朋友|嬰兒/)) needs.push('親子');
  if (says(/輪椅/)) needs.push('行動不便');
  if (says(/好吃|吃貨|小吃|餐廳|拉麵|壽司/)) styles.push('美食');
  if (says(/逛街|血拼|買東西/)) styles.push('購物');
  if (says(/神社|寺廟|古蹟|博物館|歷史/)) styles.push('文化');
  const stops = stopsIn(t), each = stops.length > 1 && dep && !ret && stops.every((s) => s.nights) ? addDays(dep, stops.reduce((a, s) => a + s.nights!, 0) - 1) : ret; // 每站都說了幾天,加起來就是回程
  return cleanDraft({ origin: originOf(t), stops, destination: destination(t), depart_date: dep, return_date: each, travelers: n, budget: budget(t, n), needs, styles }, today);
}
const HAN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五'];
/** 話裡有沒有提到第幾天 */
/** 只說了幾天、沒說哪天出發:「五天四夜」「玩 5 天」「一日」「5 days」「4박 5일」。選好出發日後用來帶出回程 */
export function daysIn(text: string): number | null {
  const t = (lang() !== 'zh' ? foreign(text) : text).normalize('NFKC'), num = (s: string) => (/^\d+$/.test(s) ? Number(s) : cnNum(s)), d = t.match(new RegExp(`(${NUM})\\s*(?:天|일|日(?!本|幣|圓|元|\\d))(?!後|前|內)`)), e = t.match(new RegExp(`(${NUM})\\s*(?:晚|夜)`));
  if (d && /月\s*$|\/\s*$/.test(t.slice(0, d.index))) return null; const n = d ? num(d[1]) : e ? (num(e[1]) ?? 0) + 1 : null; return n && n >= 1 && n <= 60 ? n : null;
}
export const saysDay = (text: string, d: number) => new RegExp(`第\\s*(${d}${HAN[d] ? `|${HAN[d]}` : ''})\\s*天|\\bday\\s*${d}(?!\\d)|(^|\\D)${d}\\s*(日目|일째|일차)`, 'i').test(text) || (d === 1 && /(first|頭一)\s*(day|天)|初日|첫날/i.test(text)) || (d === 2 && /second day/i.test(text)) || (d === 3 && /third day/i.test(text));
