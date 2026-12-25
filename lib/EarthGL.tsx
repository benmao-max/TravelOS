// 立體地球(手機):expo-gl。貼圖包在 App 裡,不需要網路;開不起來就回報 false,由平面版接手
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { Asset } from 'expo-asset';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { PixelRatio } from 'react-native';
import { makeEarth, type Frame, type Pics } from './earth.ts';

const FILES: Record<keyof Pics, number> = { day: require('../public/earth/day.jpg'), data: require('../public/earth/data.jpg') };
let pics: Promise<Record<keyof Pics, Asset>> | null = null;
const one = async (k: keyof Pics) => { const a = Asset.fromModule(FILES[k]); if (a.localUri && !a.localUri.startsWith('file://')) { a.localUri = null; a.downloaded = false; } /* Android 正式版給的是資源名稱,要再複製成檔案 */ await a.downloadAsync(); if (!a.localUri?.startsWith('file://')) throw new Error('no file'); return a; };
const load = () => (pics ??= Promise.all([one('day'), one('data')]).then(([day, data]) => ({ day, data })).catch((e) => { pics = null; throw e; }));

export function EarthGL({ onReady, ...f }: Frame & { onReady: (ok: boolean) => void }) {
  const gl = useRef<ExpoWebGLRenderingContext | null>(null), draw = useRef<ReturnType<typeof makeEarth>>(null), last = useRef(f), on = useRef(true); last.current = f;
  const paint = () => { const g = gl.current; if (!g || !draw.current) return; draw.current(last.current, g.drawingBufferWidth / last.current.w || PixelRatio.get()); g.endFrameEXP(); };
  useEffect(() => { on.current = true; return () => { on.current = false; draw.current = null; gl.current = null; }; }, []);
  useLayoutEffect(paint);
  const start = (g: ExpoWebGLRenderingContext) => { load().then((p) => {
    if (!on.current || (g.getParameter(g.MAX_TEXTURE_SIZE) as number) < 4096) return; g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, 0); gl.current = g;
    draw.current = makeEarth(g, (k) => g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, p[k] as unknown as TexImageSource)); if (!draw.current) return; paint(); onReady(true);
  }).catch(() => {}); };
  return <GLView msaaSamples={0} onContextCreate={start} pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: f.w, height: f.h }} />;
}
