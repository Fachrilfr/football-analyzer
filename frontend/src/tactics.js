import { drawMarkings } from './pitch-markings.js';
import { setupComparison } from './comparison.js';
import { clock, showMatchReport } from './match-report.js';
import { densityImage, densitySurface } from './density.js';

(() => {
  const find = name => document.getElementById("tac-" + name);
  const panel = find("panel");
  if (!panel) return;

  const teams = ["A", "B"];
  const teamName = team => team === "A" ? "Tim 1" : "Tim 2";
  const style = getComputedStyle(panel);
  const turf = style.getPropertyValue("--turf").trim();
  const chalk = style.getPropertyValue("--ivory").trim();
  const palettes = {
    A: [turf, "#805856", "#ad6664", "#db7771", "#ff9982", "#ffc099"],
    B: [turf, "#296077", "#3978a2", "#5096ce", "#78baf2", "#b5e2ff"],
    pressure: [turf, "#096b44", "#00804c", "#43a35b", "#74c365", "#dbe64c"],
  };
  const colors = { A: style.getPropertyValue("--team-a").trim(), B: style.getPropertyValue("--team-b").trim(),
    ball: "#fff", referee: style.getPropertyValue("--main-referee").trim() };
  const radarPitch = { width: 840, height: 544, margin: 16 };
  const mapPitch = { width: 840, height: 490, margin: 34 };
  const sec = value => Number(value).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function line(ctx, x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  function board(name, empty, overlay, foreground, pitch = radarPitch, calibrated = true) {
    const canvas = find(name);
    const msg = canvas.nextElementSibling;
    msg.textContent = empty || "";
    msg.hidden = !empty;
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.fillStyle = turf; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(pitch.margin, pitch.margin);
    const stripeWidth = pitch.width / 12;
    ctx.fillStyle = "#146746";
    for (let stripe = 0; stripe < 12; stripe += 2) {
      ctx.fillRect(stripe * stripeWidth, 0, stripeWidth, pitch.height);
    }
    if (overlay) overlay(ctx);
    if (calibrated) {
      ctx.save();
      if (overlay) {
        ctx.shadowColor = turf;
        ctx.shadowBlur = 3;
      }
      drawMarkings(ctx, pitch, chalk);
      ctx.restore();
    }
    if (foreground) foreground(ctx);
    ctx.restore();
  }
  function dot(ctx, x, y, color, small, scale) {
    const { width, height } = radarPitch;
    const xx = x * width, yy = y * height, radius = (small ? 6 : 8) * scale;
    ctx.fillStyle = color; ctx.strokeStyle = "#111d30"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(xx, yy, radius, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  }
  function players(ctx, points, scale = 1) {
    for (const [, role, team, x, y] of points) {
      const isBall = role === "ball" || role === "sports ball";
      const color = isBall ? colors.ball : role === "referee" ? colors.referee : colors[team];
      if (color) dot(ctx, x, y, color, isBall, scale);
    }
  }
  // Clip each player's cell against all perpendicular bisectors in pitch coordinates.
  function territory(ctx, points) {
    const { width, height } = radarPitch;
    const locations = points.map(p => [p[3] * width, p[4] * height, p[2]]);
    locations.forEach(([x, y, team], index) => {
      let polygon = [[0, 0], [width, 0], [width, height], [0, height]];
      for (const [other, [bx, by]] of locations.entries()) {
        if (other === index || !polygon.length) continue;
        const dx = bx - x, dy = by - y;
        if (dx === 0 && dy === 0) continue;
        const cut = (bx * bx + by * by - x * x - y * y) / 2;
        const next = [];
        polygon.forEach(([ax, ay], i) => {
          const [ex, ey] = polygon[(i + 1) % polygon.length];
          const a = dx * ax + dy * ay - cut, b = dx * ex + dy * ey - cut;
          if (a <= 0) next.push([ax, ay]);
          if ((a <= 0) !== (b <= 0)) {
            const amount = a / (a - b);
            next.push([ax + amount * (ex - ax), ay + amount * (ey - ay)]);
          }
        });
        polygon = next;
      }
      if (polygon.length < 3) return;
      ctx.beginPath(); polygon.forEach(([xx, yy], i) => i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy));
      ctx.closePath(); ctx.fillStyle = colors[team] + "90"; ctx.fill();
      ctx.strokeStyle = "#253a54"; ctx.lineWidth = 1.5; ctx.stroke();
    });
  }
  function snapshot(frame) {
    const points = frame?.p || [];
    const calibrated = frame?.mapping === "pitch";
    board("snap", points.length ? "" : "Tidak ada objek terdeteksi.", null, ctx => players(ctx, points), radarPitch, calibrated);
    const fieldPlayers = points.filter(p => ["player", "person", "goalkeeper"].includes(p[1]) && (p[2] === "A" || p[2] === "B"));
    const teams = new Set(fieldPlayers.map(p => p[2]));
    board("voronoi", teams.size === 2 ? "" : "Kedua tim perlu terlihat pada waktu ini.",
      teams.size === 2 ? ctx => territory(ctx, fieldPlayers) : null, ctx => players(ctx, fieldPlayers), radarPitch, calibrated);
    find("snapshot-time").textContent = frame ? "Waktu cuplikan " + sec(frame.t) + " detik" +
      (calibrated ? "." : " · Posisi relatif pada gambar kamera.") : "Belum tersedia cuplikan pelacakan.";
  }
  function density(name, surface, max, palette, empty, label) {
    const image = densityImage(surface, max, palette);
    board(name, image ? "" : empty, ctx => {
      if (image) ctx.drawImage(image, 0, 0, mapPitch.width, mapPitch.height);
    }, null, mapPitch);
    find(name + "-scale").style.backgroundImage = "linear-gradient(90deg, " + palette.join(", ") + ")";
    find(name).setAttribute("aria-label", label + ". " + (image ? surface.total.toLocaleString("id-ID") + " pengamatan." : empty));
  }
  function mapNodes(nodes) {
    return nodes.map(({ id, x, y }) => ({ id, x: x * mapPitch.width, y: y * mapPitch.height }));
  }
  function mapMarker(ctx, node, color) {
    ctx.beginPath(); ctx.arc(node.x, node.y, 7, 0, 2 * Math.PI);
    ctx.fillStyle = color; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = "#173440"; ctx.stroke();
  }
  function drawArrow(ctx, a, b, weight, offset, color) {
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
    if (length < 1) return;
    const ux = dx / length, uy = dy / length, shift = offset ? 4 : 0;
    const x = a.x - uy * shift, y = a.y + ux * shift;
    const inset = Math.min(13, length / 3);
    const ex = x + dx - ux * inset, ey = y + dy - uy * inset;
    ctx.strokeStyle = color; ctx.lineWidth = weight;
    line(ctx, x, y, ex, ey);
    ctx.beginPath(); ctx.moveTo(ex, ey);
    ctx.lineTo(ex - 11 * ux - 6 * uy, ey - 11 * uy + 6 * ux);
    ctx.lineTo(ex - 11 * ux + 6 * uy, ey - 11 * uy - 6 * ux);
    ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  }
  function network(data, selected) {
    const maxCount = Math.max(...teams.map(team =>
      data[team].edges.reduce((max, edge) => Math.max(max, edge.count), 1)));
    const total = selected.reduce((sum, team) => sum + data[team].total, 0);
    const layers = selected.map(team => ({ team, nodes: mapNodes(data[team].nodes), edges: data[team].edges }));
    const mapped = selected.reduce((sum, team) => sum + data[team].mapped, 0);
    board("network", mapped ? "" : total ? "Lokasi umpan belum terkalibrasi." : "Belum ada umpan teridentifikasi.", null, ctx => {
      for (const { team, nodes, edges } of layers) {
        const byId = new Map(nodes.map(node => [node.id, node]));
        const directions = new Set(edges.map(e => e.source + ":" + e.target));
        for (const e of edges) {
          const a = byId.get(e.source), b = byId.get(e.target);
          if (a && b) drawArrow(ctx, a, b, 1.5 + 4 * e.count / maxCount, directions.has(e.target + ":" + e.source), colors[team]);
        }
      }
      for (const { team, nodes } of layers) nodes.forEach(node => mapMarker(ctx, node, colors[team]));
    }, mapPitch);
    const counts = selected.map(team => (team === "A" ? "Merah" : "Biru") + " " + data[team].total.toLocaleString("id-ID") + " umpan").join(" · ");
    find("network-text").textContent = counts + (mapped < total ? " · " + mapped + " dapat dipetakan." : "");
    find("network").setAttribute("aria-label", "Jaringan perkiraan umpan. " + counts);
    const list = find("pass-list");
    const events = selected.flatMap(team => data[team].events.map(pass => ({ team, pass })))
      .sort((a,b) => a.pass.t - b.pass.t);
    find("pass-log").hidden = events.length === 0;
    list.replaceChildren();
    for (const { team, pass } of events) {
      const row = document.createElement("li"), button = document.createElement("button");
      button.type = "button"; button.className = "pass-" + team.toLowerCase();
      button.textContent = clock(pass.video_t) + (team === "A" ? " · Umpan merah" : " · Umpan biru");
      button.addEventListener("click", () => compare.playPass(pass));
      row.append(button); list.append(row);
    }
  }
  function linkFormation(ctx, nodes, color) {
    if (nodes.length < 2) return;
    const linked = [nodes[0]], remaining = nodes.slice(1);
    ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.globalAlpha = .72;
    while (remaining.length) {
      let shortest = Infinity, start, nearest;
      for (const a of linked) {
        remaining.forEach((b, i) => {
          const distance = Math.hypot(a.x - b.x, a.y - b.y);
          if (distance < shortest) { shortest = distance; start = a; nearest = i; }
        });
      }
      const [end] = remaining.splice(nearest, 1);
      line(ctx, start.x, start.y, end.x, end.y);
      linked.push(end);
    }
    ctx.globalAlpha = 1;
  }
  function formation(data, selected) {
    const layers = selected.map(team => ({ team, nodes: mapNodes(data[team]) }));
    board("formation", layers.some(layer => layer.nodes.length) ? "" : "Posisi tim belum teridentifikasi.", null, ctx => {
      for (const { team, nodes } of layers) linkFormation(ctx, nodes, colors[team]);
      for (const { team, nodes } of layers) nodes.forEach(node => mapMarker(ctx, node, colors[team]));
    }, mapPitch);
    find("formation").setAttribute("aria-label", "Posisi rata-rata. " +
      layers.map(({ team, nodes }) => teamName(team) + ", " + nodes.length + " pemain").join(", "));
  }
  function transitions(data) {
    const maximum = Math.max(1, data.A, data.B);
    for (const team of teams) {
      const opponent = team === "A" ? "B" : "A";
      for (const [phase, count] of [["attack", data[team]], ["defend", data[opponent]]]) {
        const bar = find(phase + "-" + team.toLowerCase());
        bar.style.height = 100 * count / maximum + "%";
        bar.firstElementChild.textContent = count.toLocaleString("id-ID");
      }
    }
    const container = find("events");
    if (!data.events.length) {
      container.textContent = "Belum ada perubahan penguasaan yang terkonfirmasi.";
      return;
    }
    const details = document.createElement("details"), title = document.createElement("summary"), list = document.createElement("ul");
    const recent = data.events.slice(-40).reverse();
    title.textContent = "Lihat " + recent.length + " transisi terakhir";
    for (const event of recent) {
      const item = document.createElement("li");
      item.textContent = sec(event.t) + " detik · " + teamName(event.from) + " ke " + teamName(event.to);
      list.append(item);
    }
    details.append(title, list); container.append(details);
  }
  board("live", "Memuat radar…");
  const compare = setupComparison((points, message, mapping) => {
    const scale = Math.max(1, Math.min(2, 300 / find("live").clientWidth));
    const calibrated = mapping === "pitch";
    document.getElementById("radar-mapping").textContent = mapping === "camera"
      ? "Tampilan kamera · Garis lapangan belum dapat dicocokkan pada bingkai ini."
      : calibrated ? "Posisi pada lapangan · Titik pemain mengikuti pijakan kaki." : "";
    board("live", message || (points.length ? "" : "Tidak ada objek terdeteksi pada bingkai ini."),
      null, ctx => players(ctx, points, scale), radarPitch, calibrated || !points.length);
  }, snapshot);
  function renderDashboard(data) {
    const { metrics, mapping } = data;
    find("mapping").textContent = mapping.description;
    find("ball-coverage").textContent = "Bola terlacak pada " +
      (100 * metrics.ball_frames / mapping.total_frames).toLocaleString("id-ID", {maximumFractionDigits: 1}) +
      "% bingkai. Pilih waktu umpan untuk meninjau rekamannya.";
    const heat = { A: densitySurface(metrics.heat.A), B: densitySurface(metrics.heat.B) };
    const heatMax = Math.max(heat.A.peak, heat.B.peak);
    for (const team of teams) {
      density("heat-" + team.toLowerCase(), heat[team], heatMax, palettes[team],
        "Posisi tim belum teridentifikasi.", "Kepadatan posisi pemain " + teamName(team));
    }
    function onTeam(id, draw) {
      const select = find(id + "-team");
      select.addEventListener("change", () => draw(select.value));
      draw(select.value);
    }
    const { A, B } = metrics.pressure;
    const combined = A.map((row, y) => row.map((count, x) => count + B[y][x]));
    const pressure = { all: densitySurface(combined), A: densitySurface(A), B: densitySurface(B) };
    onTeam("pressure", team => density("pressure", pressure[team], pressure.all.peak, palettes.pressure,
      "Belum ada tekanan yang dapat diperkirakan.", "Tekanan " + (team === "all" ? "kedua tim" : teamName(team))));
    onTeam("network", team => network(metrics.network, team === "all" ? teams : [team]));
    onTeam("formation", team => formation(metrics.formation, team === "all" ? teams : [team]));
    transitions(metrics.transitions);
    showMatchReport(data, compare.playPass);
    compare.attach(data);
  }
  async function load() {
    const status = find("status"), retry = find("retry");
    retry.hidden = true; status.textContent = "Memuat data pelacakan…";
    try {
      const response = await fetch(panel.dataset.source, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Gagal memuat");
      const data = await response.json();
      renderDashboard(data);
      status.hidden = true;
      find("content").hidden = false;
      document.getElementById("report-shortcuts").hidden = false;
    } catch {
      compare.unavailable();
      status.textContent = "Data taktik belum dapat ditampilkan. Periksa koneksi ke aplikasi dan coba lagi.";
      retry.hidden = false;
    }
  }
  find("retry").addEventListener("click", () => location.reload());
  load();
})();
