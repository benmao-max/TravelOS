# 小格 → public/shapes/<級>_<經>_<緯>.js,每個檔案一塊區域;和手機版的對照表
import json,os,shutil,collections
T='/home/claude/travelos/'; D=T+'public/shapes/'; shutil.rmtree(D,ignore_errors=True); os.makedirs(D); keys=[]; tot=0
for L,t,p in ((1,15,60),(2,5,30),(3,2.5,30)):
    m=collections.defaultdict(dict); r=int(p/t)
    for l in open(f'/tmp/gm/L{L}.txt'):
        k,s=l.rstrip('\n').split('\t'); x,y=map(int,k.split()); m[(x//r,y//r)][f'{x},{y}']=s
    for (x,y),v in sorted(m.items()):
        k=f'{L}_{x+20}_{y+20}'; keys.append(k); s=f'(globalThis.__shapes??={{}})["{k}"]='+json.dumps(v,separators=(',',':'),ensure_ascii=True)+';\n'; open(D+k+'.js','w').write(s); tot+=len(s)
open(T+'lib/shapePacks.ts','w').write("// 由 scripts/shapes 產生:手機版的國界檔案對照表,用到才執行。網頁版在 shapePacks.web.ts\nconst PACKS: Record<string, () => unknown> = {\n"+''.join(f"  '{k}': () => require('../public/shapes/{k}.js'),\n" for k in keys)+"};\n/** 載入一塊;沒有這塊(整片是海)回傳 false */\nexport async function loadPack(k: string): Promise<boolean> { if (!PACKS[k]) return false; PACKS[k](); return true; }\n")
open(T+'lib/shapePacks.web.ts','w').write("// 網頁版的國界檔案:放在 public/shapes/,放大到那裡才載入\nimport { fileUrl } from './here.web';\nconst HAVE = new Set('"+' '.join(keys)+"'.split(' '));\nexport const loadPack = (k: string): Promise<boolean> => (HAVE.has(k) ? new Promise((done, fail) => { const e = document.createElement('script'); e.src = fileUrl(`shapes/${k}.js`); e.onload = () => done(true); e.onerror = () => { e.remove(); fail(new Error(k)); }; document.head.append(e); }) : Promise.resolve(false));\n")
print(len(keys),'檔',round(tot/1e6,2),'MB')
