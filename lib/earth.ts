// 立體地球:NASA 衛星影像貼在球面上,由顯示晶片算每一點。手機(EarthGL.tsx)與網頁(EarthGL.web.tsx)共用這裡的著色器。
// 兩張圖都是等距長方投影:day 是衛星影像;data 的紅色是海、綠色是地形明暗、藍色是國界。
import { part } from './hue.ts';
import type { View } from './globe.ts';

const VS = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float;
uniform vec2 uC; uniform float uK, uLat, uLng, uSea, uLand, uPlain; uniform vec3 uBg;
uniform sampler2D uDay, uData;
out vec4 o;
const float PI = 3.14159265;
vec4 tex(sampler2D s, float u, float v) { // 換日線那條縫:挑變化小的那組座標,才不會抓錯縮圖層級
  float a = fract(u), b = fract(u + 0.5) - 0.5; return fwidth(a) < fwidth(b) + 1e-6 ? texture(s, vec2(a, v)) : texture(s, vec2(b, v)); }
void main() {
  vec2 q = (gl_FragCoord.xy - uC) / uK; float r = length(q), px = 1.0 / uK, color = max(uSea, uLand);
  // 大氣光暈:畫在頁面底色上,整張不透明,各種手機看到的才會一樣
  vec3 air = mix(vec3(1.0), vec3(0.50, 0.76, 0.97), color), sky = mix(uBg, air, exp(-max(0.0, r - 1.0) * mix(14.0, 13.0, color)) * mix(0.95, 0.60, color));
  float edge = 1.0 - smoothstep(1.0 - 1.5 * px, 1.0 + 0.5 * px, r); if (edge <= 0.0) { o = vec4(sky, 1.0); return; }
  vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r * r))); float sl = sin(uLat), cl = cos(uLat);
  float y = n.y * cl + n.z * sl, z = n.z * cl - n.y * sl, lat = asin(clamp(y, -1.0, 1.0)), lng = uLng + atan(n.x, z), u = lng / (2.0 * PI) + 0.5, v = 0.5 - lat / PI;
  vec3 day = tex(uDay, u, v).rgb, d = tex(uData, u, v).rgb; float sea = smoothstep(0.30, 0.70, d.r), hill = d.g - 0.5;
  // 白灰:海是近白,陸地是灰,留下地形起伏
  vec3 gl = vec3(0.665, 0.715, 0.683) * (1.0 + 1.15 * hill), gs = vec3(0.915, 0.932, 0.920) * (1.0 + 0.16 * hill);
  // 全彩:原圖偏暗,提亮;深海換成比較亮的藍,看得到海底地形
  float lum = dot(day, vec3(0.3, 0.6, 0.1)); vec3 soil = mix(day, vec3(0.20, 0.25, 0.13), smoothstep(0.03, 0.09, day.b - max(day.r, day.g))); // 岸邊混到海水的陸地,不要變成灰藍色
  vec3 land = pow(soil, vec3(0.70)) * 1.12; land = mix(vec3(dot(land, vec3(0.3, 0.6, 0.1))), land, 1.18) * (1.0 + 0.35 * hill); vec3 water = mix(vec3(0.09, 0.33, 0.60), vec3(0.30, 0.66, 0.86), smoothstep(0.02, 0.30, lum)) * (1.0 + 0.35 * hill);
  vec3 c = mix(mix(gl, land, uLand), mix(gs, water, uSea), sea);
  c = mix(c, mix(vec3(0.925, 0.940, 0.930), vec3(0.27, 0.60, 0.84), uSea), uPlain); // 放很大時影像已經糊成一片:只留海的顏色,陸地由精細的輪廓畫
  c = mix(c, vec3(1.0), (1.0 - uPlain) * smoothstep(0.25, 0.9, d.b) * mix(0.55, 0.42, uLand)); // 國界
  vec3 L = normalize(vec3(-0.42, 0.50, 0.76)); float lit = dot(n, L); c *= mix(mix(0.80, 1.05, smoothstep(-0.25, 0.85, lit)), mix(0.52, 1.10, smoothstep(-0.30, 0.80, lit)), color); // 一側亮、一側暗,才像一顆球
  c += pow(max(0.0, dot(normalize(L + vec3(0.0, 0.0, 1.0)), n)), 40.0) * 0.20 * sea * color * (1.0 - uPlain); // 海面反光
  c = mix(c, air, pow(1.0 - n.z, 3.0) * mix(0.70, 0.60, color)); // 邊緣透出大氣
  o = vec4(mix(sky, c, edge), 1.0);
}`;
export type Pics = { day: unknown; data: unknown };
export type Frame = { v: View; w: number; h: number; hue: number; /** 0 到 1:放很大時改成純色的海 */ plain: number; /** 頁面底色 #RRGGBB */ bg: string };
/** 準備好就回傳「畫一格」;顯示晶片不支援就回傳 null,由平面版接手 */
export function makeEarth(gl: WebGL2RenderingContext, put: (key: keyof Pics) => void): ((f: Frame, scale: number) => void) | null {
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader'); return s; };
  try {
    const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null; gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    (['day', 'data'] as const).forEach((key, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); put(key); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D); });
    const at = (n: string) => gl.getUniformLocation(p, n), U = { c: at('uC'), k: at('uK'), lat: at('uLat'), lng: at('uLng'), sea: at('uSea'), land: at('uLand'), bg: at('uBg'), plain: at('uPlain') }; gl.uniform1i(at('uDay'), 0); gl.uniform1i(at('uData'), 1); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const R = Math.PI / 180;
    return ({ v, w, h, hue, bg, plain }, s) => { gl.viewport(0, 0, w * s, h * s); gl.uniform2f(U.c, (w * s) / 2, (h * s) / 2); gl.uniform1f(U.k, v.k * s); gl.uniform1f(U.lat, v.lat * R); gl.uniform1f(U.lng, v.lng * R); gl.uniform1f(U.sea, part(hue, 0, 0.55)); gl.uniform1f(U.land, part(hue, 0.3, 1)); gl.uniform1f(U.plain, plain); const n = parseInt(bg.slice(1), 16); gl.uniform3f(U.bg, (n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  } catch { return null; }
}
