// 標題的武士（Rider.js）：歡迎畫面和開場片尾共用一張畫布，放進 .vista 的 .rider 版位，所以對位和「由下往上升起」都照 vista.js 的設定
// 沒在畫面上就銷毀，貼圖還回去；載入前或載不動時，顯示原本的靜態圖（title_rider.webp）
const titleRider = (() => {
  const { Application, Assets } = PIXI, app = new Application(), DIR = 'rider_1x'; let boot = null, job = null, rider = null, urls = null, host = null, want = false, bad = false, eye = null;
  const tick = t => rider?.update(t.deltaMS / 1000);                      // 單位是秒
  const fit = () => { if (!host || !rider) return; const h = Math.min(1536, Math.round(host.clientHeight * Math.min(devicePixelRatio || 1, 2))); if (!h) return; app.renderer.resize(Math.round(h * 2 / 3), h); rider.scale.set(h / 1536); app.render(); };
  const start = () => boot ??= (async () => {
    Assets.setPreferences({ preferWorkers: false, preferCreateImageBitmap: false }); await app.init({ preference: 'webgl', backgroundAlpha: 0, antialias: true, autoStart: false, width: 8, height: 8 }); if (app.renderer.context?.webGLVersion !== 2) throw Error('沒有 WebGL2');
    app.canvas.addEventListener('webglcontextlost', () => { bad = true; off(); }); eye = new ResizeObserver(fit);
  })();
  // 圖層包成一個檔案（make_pack.py），讀進來就拿掉全域的那份，和大名的做法一樣
  const layers = () => new Promise((done, fail) => { const e = document.createElement('script'); e.src = `lord/${DIR}.js`; e.onload = () => { e.remove(); const p = window.LORD?.[DIR]; if (!p) return fail(Error(DIR)); delete window.LORD[DIR]; done(p); }; e.onerror = () => { e.remove(); fail(Error(`${DIR} 載不到`)); }; document.head.append(e); });
  const load = async () => { try {
    await start(); const p = await layers(), src = Object.fromEntries(Rider.manifest.layers.map(l => [l.name, 'data:image/webp;base64,' + p[l.name]])), glow = Object.assign(new Image(), { src: 'img/title_glow.webp' }); if (!want) return; urls = Object.values(src);
    const [r] = await Promise.all([Rider.fromSources(Rider.manifest, src), glow.decode()]); if (!want || bad) { r.destroy(); return; }
    rider = app.stage.addChild(r); app.ticker.add(tick); show();
  } catch (e) { bad = true; off(); if (urls) await Assets.unload(urls).catch(() => {}); console.warn('開場武士改用靜態圖', e); } finally { urls = null; } };
  const show = () => { if (!host || !rider) return; fit(); host.append(app.canvas); host.classList.add('live'); eye.disconnect(); eye.observe(host); app.ticker.start(); };
  const warm = () => { if (bad) return; want = true; if (!rider) job = (job ?? Promise.resolve()).then(() => want && !rider && load()); };          // 先載入，不顯示；一次只載一份
  const on = el => { if (bad) return; if (host && host !== el) host.classList.remove('live'); host = el; el.classList.remove('live'); el.replaceChildren(); warm(); show(); };
  function off(el) { if (el && el !== host) return; want = false; app.ticker?.stop(); eye?.disconnect(); host?.classList.remove('live'); host = null; if (app.renderer) app.canvas.remove(); if (rider) { app.ticker.remove(tick); rider.destroy(); rider = null; app.renderer.resize(8, 8); } }
  return { on, off, warm, app, get rider() { return rider; } };
})();
titleRider.on(document.querySelector('#gate .vista .rider'));
