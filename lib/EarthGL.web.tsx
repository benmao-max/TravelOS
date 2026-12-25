// 立體地球(網頁):一張 canvas。圖還沒到、或瀏覽器不支援時不出現,由平面版接手
import { useEffect, useLayoutEffect, useRef } from 'react';
import { makeEarth, type Frame, type Pics } from './earth.ts';
import { fileUrl } from './here.web';

let pics: Promise<Record<keyof Pics, HTMLImageElement>> | null = null;
const one = async (k: keyof Pics) => { const i = new Image(); i.src = fileUrl(`earth/${k}.jpg`); await i.decode(); return i; };
const load = () => (pics ??= Promise.all([one('day'), one('data')]).then(([day, data]) => ({ day, data })).catch((e) => { pics = null; throw e; }));

export function EarthGL({ onReady, ...f }: Frame & { onReady: (ok: boolean) => void }) {
  const box = useRef<HTMLCanvasElement>(null), draw = useRef<ReturnType<typeof makeEarth>>(null), last = useRef(f); last.current = f;
  const paint = () => { const c = box.current, s = Math.min(2, window.devicePixelRatio || 1); if (!c || !draw.current) return; const w = Math.round(last.current.w * s), h = Math.round(last.current.h * s); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } draw.current(last.current, s); };
  useEffect(() => {
    const c = box.current!; let on = true;
    const start = () => load().then((p) => { const gl = on ? c.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' }) : null; if (!gl || gl.isContextLost() || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096) return; draw.current = makeEarth(gl, (k) => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p[k])); if (draw.current) { paint(); onReady(true); } }).catch(() => {}); // 沒有網路就留在平面版
    const lost = (e: Event) => { e.preventDefault(); draw.current = null; onReady(false); }; c.addEventListener('webglcontextlost', lost); c.addEventListener('webglcontextrestored', start); start();
    return () => { on = false; c.removeEventListener('webglcontextlost', lost); c.removeEventListener('webglcontextrestored', start); draw.current = null; };
  }, []);
  useLayoutEffect(paint);
  return <canvas ref={box} data-earth="1" style={{ position: 'absolute', left: 0, top: 0, width: f.w, height: f.h, pointerEvents: 'none' }} />;
}
