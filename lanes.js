// The small moving picture under the introduction. Time runs to the right. The thick
// lane is the server and the thin lanes are devices. Diagonal lines are modules.
{
  const canvas = document.getElementById("lanes");
  const ctx = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const SPAN = 26;      // seconds from the left edge to now
  const TRAVEL = 0.8;   // seconds a module needs for one way
  const SEND = "#d9826b";
  const RECEIVE = "#c3cad8";
  const TEXT = "#5d6472";
  const LANE = "#5b74b8";
  const FADE = [1, 0.38, 0.22, 0.14];

  const devices = [["Phone", 4.1], ["Laptop", 5.3], ["Watch", 6.7], ["Car", 4.7]]
    .map(([name, period], i) => ({ name, period, next: -SPAN + i * 0.62, installs: [{ v: 0, t: -99 }], trips: [] }));
  let releases = [{ v: 0, t: -99 }];
  let now = 0, last = 0, width = 0, height = 0, visible = true, frame = 0;

  // A fixed sequence, so that the first view is the same for everybody.
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function publish(t) {
    const v = releases.at(-1).v + 1;
    releases.push({ v, t });
    for (const d of devices) d.installs.push({ v, t: t + 1 + random() * 6 });
  }

  // The version in a list of releases or installs at time t.
  function versionAt(list, t) {
    let v = 0;
    for (const e of list) if (e.t <= t) v = Math.max(v, e.v);
    return v;
  }

  function advance(t) {
    now = t;
    if (now - releases.at(-1).t > 12) publish(now);
    for (const d of devices) {
      while (d.next <= now) {
        d.trips.push(d.next);
        d.next += d.period * (0.75 + random() * 0.5);
      }
      d.trips = d.trips.filter((s) => s > now - SPAN - 3);
      const old = d.installs.filter((e) => e.t < now - SPAN - 1);
      d.installs = d.installs.filter((e) => e.t >= now - SPAN - 1 || e === old.at(-1));
    }
    const old = releases.filter((e) => e.t < now - SPAN - 1);
    releases = releases.filter((e) => e.t >= now - SPAN - 1 || e === old.at(-1));
  }

  function draw() {
    const small = width < 560;
    const end = width - 64;
    const scale = end / (small ? SPAN * 0.6 : SPAN);
    const x = (t) => end - (now - t) * scale;
    const serverTop = 24, serverHeight = 12;
    const serverEdge = serverTop + serverHeight;
    const first = serverEdge + 44;
    const gap = (height - 8 - first) / (devices.length - 1);
    const thick = 5;
    const y = (i) => first + i * gap;

    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = "round";
    ctx.font = "14px Geist, system-ui, sans-serif";
    ctx.textBaseline = "middle";

    // Modules on their way. The part after now is not drawn yet.
    const trip = (t0, y0, y1, color) => {
      const part = Math.min(1, (now - t0) / TRAVEL);
      if (part <= 0) return;
      const px = x(t0 + TRAVEL * part), py = y0 + (y1 - y0) * part;
      ctx.strokeStyle = color;
      ctx.beginPath(); ctx.moveTo(x(t0), y0); ctx.lineTo(px, py); ctx.stroke();
      if (part < 1) { ctx.fillStyle = color; ctx.fillRect(px - 2.5, py - 2.5, 5, 5); }
    };
    ctx.lineWidth = 1.25;
    devices.forEach((d, i) => {
      for (const s of d.trips) {
        trip(s, y(i), serverEdge, SEND);
        trip(s + TRAVEL, serverEdge, y(i), RECEIVE);
      }
    });

    // The server is always on the newest version. A gap marks a release.
    ctx.fillStyle = LANE;
    ctx.fillRect(0, serverTop, end, serverHeight);
    ctx.textAlign = "left";
    for (const r of releases) {
      if (r.t < -90) continue;
      const rx = x(r.t);
      ctx.clearRect(rx - 1.5, serverTop, 3, serverHeight);
      ctx.fillStyle = TEXT;
      ctx.fillText(`Release ${r.v}`, rx + 1.5, serverTop - 13);
    }
    ctx.fillStyle = TEXT;
    ctx.fillText("Server", end + 12, serverTop + serverHeight / 2);

    // Each device lane, split wherever its lag behind the server changes.
    devices.forEach((d, i) => {
      const from = now - end / scale;
      const cuts = [from, ...[...releases, ...d.installs].map((e) => e.t).filter((t) => t > from && t < now), now].sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k++) {
        const middle = (cuts[k] + cuts[k + 1]) / 2;
        const lag = Math.max(0, versionAt(releases, middle) - versionAt(d.installs, middle));
        const x0 = x(cuts[k]), x1 = x(cuts[k + 1]);
        ctx.clearRect(x0, y(i) - thick / 2, x1 - x0, thick);
        ctx.globalAlpha = FADE[Math.min(lag, 3)];
        ctx.fillStyle = LANE;
        ctx.fillRect(x0, y(i) - thick / 2, x1 - x0, thick);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = TEXT;
      ctx.fillText(d.name, end + 12, y(i));
    });
  }

  function resize() {
    const box = canvas.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, 2);
    width = box.width; height = box.height;
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }

  function tick(stamp) {
    frame = 0;
    advance(now + Math.min(0.05, (stamp - last) / 1000));
    last = stamp;
    draw();
    run();
  }
  function run() {
    if (!frame && visible && !still.matches) frame = requestAnimationFrame(tick);
  }

  // Play the past, so that the picture is full from the start.
  releases[0].t = -SPAN * 2;
  for (let t = -SPAN; t < 5; t += 0.05) advance(t);

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); }).observe(canvas);
  still.addEventListener("change", run);
  document.fonts?.ready.then(draw);
  run();
}
