// 点阵地球背景
(function () {
  const cv = document.getElementById('globe');
  const g = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rad = Math.PI / 180;
  let rot = -125, last = 0, w = 0, h = 0;
  function resize() {
    const d = Math.min(devicePixelRatio || 1, 2);
    w = cv.clientWidth; h = cv.clientHeight;
    cv.width = w * d; cv.height = h * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    draw();
  }
  function project(lon, lat, R, cx, cy) {
    const l = (lon + rot) * rad, p = lat * rad, tilt = 18 * rad;
    const x = Math.cos(p) * Math.sin(l);
    const y = Math.sin(p);
    const z = Math.cos(p) * Math.cos(l);
    return [cx + R * x, cy - R * (y * Math.cos(tilt) - z * Math.sin(tilt)), y * Math.sin(tilt) + z * Math.cos(tilt)];
  }
  function draw() {
    if (!w) return;
    g.clearRect(0, 0, w, h);
    const R = Math.max(h * 0.9, 170), cx = w * 0.74, cy = h * 0.72;
    const glow = g.createRadialGradient(cx, cy, R * 0.85, cx, cy, R * 1.15);
    glow.addColorStop(0, 'rgba(90,150,255,.28)');
    glow.addColorStop(1, 'rgba(90,150,255,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(cx, cy, R * 1.15, 0, 7); g.fill();
    g.fillStyle = 'rgba(20,55,120,.55)';
    g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    for (const [lon, lat] of window.LAND) {
      const [x, y, z] = project(lon, lat, R, cx, cy);
      if (z <= 0) continue;
      g.fillStyle = `rgba(150,195,255,${0.2 + z * 0.6})`;
      g.fillRect(x - 1.3, y - 1.3, 2.6, 2.6);
    }
  }
  function tick(t) {
    if (t - last > 80) { if (last && !document.hidden) rot += (t - last) * 0.0025; last = t; if (!document.documentElement.classList.contains('intro-on')) draw(); }
    requestAnimationFrame(tick);
  }
  new ResizeObserver(resize).observe(cv);
  if (!still) requestAnimationFrame(tick);
})();
