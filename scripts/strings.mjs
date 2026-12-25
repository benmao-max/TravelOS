// 找出原始碼裡所有會顯示給使用者的中文,檢查 data/locales/ 有沒有對應的翻譯。
// 用法:npm run strings(列出還沒翻的句子;沒有輸出就代表都翻好了)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import ts from 'typescript';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8'), json = (f) => JSON.parse(read(f));
const TEXT = /[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]/, HAN = /[\u3400-\u9fff]/;
const list = (d) => fs.readdirSync(path.join(root, d)).flatMap((f) => { const p = `${d}/${f}`; return fs.statSync(path.join(root, p)).isDirectory() ? list(p) : /\.tsx?$/.test(f) ? [p] : []; });
const SERVER = ['ai/index.ts', 'travel/index.ts', 'flight/index.ts', 'delete-account/index.ts', '_shared/server.ts', '_shared/travel.ts', '_shared/validate.ts', '_shared/types.ts'].map((f) => `supabase/functions/${f}`);
// 不是畫面文字的檔案:文字解析規則、地名比對、給 AI 的指令
const SKIP = /lib\/(parse|locale|geo|globe|i18n|Txt|ways|earth|shapes)\.tsx?$/, ONLY_TX = /lib\/(journey|airports)\.ts$/, PROMPT = /^(在機場內轉機需不需要|需不需要簽證或電子許可、|你是|幫.+旅客$|持|（使用者)/;
// 刻意不翻的:原文菜名、外文網站名稱、只給程式判斷用的符號
const KEEP = new Set(['蒼空 翔', '，', '小美', '阿哲', 'さくら', 'けん', '寿司', '湯豆腐', '抹茶スイーツ', '京料理', 'たこ焼き', 'サンプル上野ホテル', '東京都台東区東上野 6-0-0（架空の住所）', '天ぷら定食', '海老天丼', '茶碗蒸し', '抹茶アイス', 'お好み焼き', '串カツ', '外務省 海外安全ホームページ', '、', '｜', 'C 組', '；午餐可以在園區內吃']);
// 存進資料裡的固定句型(顯示時由 lib/i18n.ts 的 SHAPES 翻譯),所以維持中文
const STORED = /之旅`$|的住宿`|市區探索`$|一帶`$|可以試試：|^`外幣 | 組`$|前往\$\{mine/;
export function scan() {
  const found = new Map(), raw = []; const put = (k, f) => { const t = k.trim(); if (TEXT.test(t) && !KEEP.has(t) && !found.has(t)) found.set(t, f); };
  for (const f of [...list('app'), ...list('lib'), 'data/demo.ts', 'data/ridePhotos.ts', ...SERVER]) {
    if (SKIP.test(f)) continue; const src = ts.createSourceFile(f, read(f), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS), server = f.startsWith('supabase');
    const tagged = (x) => ts.isTaggedTemplateExpression(x.parent) && x.parent.tag.getText() === 'tx';
    const visit = (x) => {
      if (ts.isTaggedTemplateExpression(x) && x.tag.getText() === 'tx') { const t = x.template; put(ts.isTemplateExpression(t) ? t.head.text + t.templateSpans.map((q, i) => `{${i}}` + q.literal.text).join('') : t.text, f); }
      else if (!ONLY_TX.test(f) && ts.isStringLiteralLike(x) && !(server && PROMPT.test(x.text)) && !ts.isTaggedTemplateExpression(x.parent) && !ts.isImportDeclaration(x.parent) && !(server && x.text.length > 60) && !(ts.isPropertyAssignment(x.parent) && x.parent.name === x)) put(x.text, f);
      else if (ts.isJsxText(x)) put(x.text.replace(/\s*\n\s*/g, ' '), f);
      // 沒有用 tx 的樣板字串裡直接寫中文:顯示時會漏翻
      if (!server && ts.isTemplateExpression(x) && !tagged(x)) { const own = [x.head.text, ...x.templateSpans.map((q) => q.literal.text)].join(''), inner = x.templateSpans.flatMap((q) => { const c = q.expression; return ts.isConditionalExpression(c) ? [c.whenTrue, c.whenFalse] : [c]; }).filter((c) => ts.isStringLiteralLike(c) && HAN.test(c.text)); if (!STORED.test(x.getText()) && !f.endsWith('lib/acts.ts') && (HAN.test(own) || inner.length)) raw.push(`${f}:${src.getLineAndCharacterOfPosition(x.getStart()).line + 1} ${x.getText().slice(0, 120).replace(/\n/g, ' ')}`); }
      ts.forEachChild(x, visit);
    };
    visit(src);
  }
  const loc = read('lib/locale.ts'), i18n = read('lib/i18n.ts'), places = read('data/places.ts');
  for (const m of loc.matchAll(/\['([\u4e00-\u9fff]+文|粵語)', '/g)) put(m[1], 'lib/locale.ts');
  for (const m of [...loc.match(/const ZH = \[(.*?)\];/)[1].matchAll(/'([^']+)'/g)]) put(m[1], 'lib/locale.ts');
  for (const m of [...i18n.match(/const SHAPES = \[([\s\S]*?)\]\.map/)[1].matchAll(/'([^']+)'/g)]) put(m[1], 'lib/i18n.ts');
  for (const m of places.matchAll(/^\s+\['([^']+)', '([^']+)', [\d.]+, [\d.]+, \d+, '([^']+)', [01], '([^']+)'\]/gm)) [m[1], m[2], ...m[3].split(' '), m[4]].forEach((k) => put(k, 'data/places.ts'));
  for (const m of places.matchAll(/food: '([^']+)'/g)) m[1].split('、').forEach((k) => put(k, 'data/places.ts'));
  const towns = new Set(Object.values(json('data/cities.json')).flatMap((s) => s.split(';').map((t) => t.split(',')[0]))), dict = Object.fromEntries(['en', 'ja', 'ko'].map((l) => [l, json(`data/locales/${l}.json`)])), missing = [], holes = (s) => (s.match(/\{\d\}/g) ?? []).sort().join();
  for (const [k, f] of found) for (const l of ['en', 'ja', 'ko']) if (!(k in dict[l]) && !towns.has(k)) missing.push(`${l} ${f} ${k.slice(0, 80)}`);
  const broken = Object.entries(dict).flatMap(([l, d]) => Object.entries(d).filter(([k, v]) => holes(k) !== holes(v)).map(([k]) => `${l} ${k}`));
  return { found, missing, broken, raw, unused: Object.keys(dict.en).filter((k) => !found.has(k)) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const r = scan(); console.log(`共 ${r.found.size} 句`); for (const [n, l] of [['還沒翻譯', r.missing], ['變數對不上', r.broken], ['沒有用 tx 的中文樣板字串', r.raw], ['沒有用到', r.unused]]) if (l.length) console.log(`\n${n}(${l.length})\n${l.join('\n')}`); process.exit(r.missing.length || r.broken.length ? 1 : 0); }
