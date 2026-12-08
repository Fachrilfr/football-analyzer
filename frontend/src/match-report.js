const number = value => value.toLocaleString("id-ID", { maximumFractionDigits: 1 });
const percent = value => number(value) + "%";
const sum = values => values.reduce((total, value) => total + value, 0);
const teamName = key => key === "A" ? "Tim 1" : "Tim 2";

export function clock(seconds) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

function teamFacts(key, metrics, fps, share) {
  const network = metrics.network[key];
  const lineup = metrics.formation[key];
  const range = axis => Math.max(...lineup.map(p => p[axis])) - Math.min(...lineup.map(p => p[axis]));
  const thirds = [0, 0, 0];
  for (const row of metrics.heat[key]) {
    row.forEach((count, column) => { thirds[Math.floor(3 * column / row.length)] += count; });
  }
  const peak = Math.max(...thirds);
  const zones = ["kiri", "tengah", "kanan"].filter((_, i) => thirds[i] === peak);
  const name = teamName(key);
  const zone = peak ? `${name} paling sering terlihat di sepertiga ${zones.join(" dan ")} lapangan (${percent(100 * peak / sum(thirds))} dari pengamatan posisi${zones.length > 1 ? " per zona" : ""}).` : "";
  const shape = lineup.length >= 3
    ? `Pada Formation Map ${name}, ${lineup.length} titik posisi rata-rata membentang ${number(range("y") * 68)} m melintang dan ${number(range("x") * 105)} m memanjang.`
    : `Titik posisi ${name} yang terpetakan belum cukup untuk mengukur lebar dan panjang susunannya.`;
  return {
    key, name, share, zone, shape, passes: network.total, events: network.events,
    strongest: network.edges.reduce((best, edge) => Math.max(best, edge.count), 0),
    pressure: sum(metrics.pressure[key].map(sum)) / fps,
    regains: metrics.transitions[key],
  };
}

function recommendations(team, opponent) {
  const tips = [];
  if (team.strongest >= 2) {
    tips.push(`Satu jalur antarpemain menghasilkan ${team.strongest} umpan searah. Saat lawan menutup jalur itu, siapkan pemain ketiga di sisi lain penerima.`);
  } else if (team.events.length) {
    tips.push(`Tinjau umpan pertama pada ${clock(team.events[0].video_t)}. Perhatikan posisi rekan terdekat saat bola diterima. Bisakah penerima meneruskan bola dalam satu atau dua sentuhan?`);
  }
  if (opponent.pressure >= 1 && team.passes < opponent.passes) {
    tips.push(`Lawan tercatat dekat pembawa bola ${team.name} selama sekitar ${number(opponent.pressure)} detik. Coba beri pembawa bola satu opsi pendek dan satu opsi melebar saat ditekan.`);
  } else if (team.regains) {
    tips.push(`Setelah ${team.regains} perebutan bola yang teramati, tinjau pilihan umpan pertama. Cari kapan jalur ke depan terbuka dan kapan tim perlu mempertahankan bola lewat umpan pendek.`);
  }
  if (!tips.length) tips.push("Rekaman belum memberi cukup rangkaian penguasaan untuk menyarankan perubahan taktik khusus bagi tim ini.");
  return tips;
}

export function matchReport(data, stats) {
  const { metrics, mapping, fps } = data;
  const frames = mapping.total_frames;
  const hasShare = Number.isFinite(stats.share);
  const teams = [teamFacts("A", metrics, fps, stats.share),
    teamFacts("B", metrics, fps, hasShare ? 100 - stats.share : null)];
  const [one, two] = teams;
  const total = one.passes + two.passes;
  const duration = Math.round(stats.seconds ?? frames / fps);
  const minutes = Math.floor(duration / 60), seconds = duration % 60;
  const length = minutes ? `${minutes} menit ${seconds} detik` : `${seconds} detik`;
  const coverage = Number.isFinite(stats.coverage)
    ? `Pembawa bola dapat ditentukan pada ${percent(stats.coverage)} bingkai.` : "";
  const possession = hasShare
    ? `Dari bingkai dengan penguasaan yang dikenali, bagian Tim 1 sebesar ${percent(one.share)} dan Tim 2 sebesar ${percent(two.share)}.`
    : "Penguasaan bola kedua tim belum dapat dibandingkan pada rekaman ini.";
  const ballCoverage = frames ? `Bola terlacak pada ${number(metrics.ball_frames)} dari ${number(frames)} bingkai (${percent(100 * metrics.ball_frames / frames)}).` : "Belum ada bingkai yang dapat dinilai.";
  const passes = `Tim 1 mencatat ${one.passes} perkiraan umpan dan Tim 2 mencatat ${two.passes}.`;
  const leader = one.passes === two.passes ? null : one.passes > two.passes ? one : two;
  const volume = leader ? `${teamName(leader.key)} menyumbang ${percent(100 * leader.passes / total)} dari umpan yang teramati.` : "";
  const passing = total ? [passes, volume].filter(Boolean).join(" ") : "Belum ada perpindahan bola antarrekan setim yang dapat dikonfirmasi.";
  const overview = `Cuplikan berdurasi ${length} mencakup ${number(frames)} bingkai. ` +
    `Teramati ${total} umpan antarrekan setim dan ${one.regains + two.regains} pergantian penguasaan antara kedua tim.`;
  const transition = `Tim 1 merebut bola ${one.regains} kali dan Tim 2 ${two.regains} kali selama cuplikan.`;
  const pressure = `Pemain Tim 1 berada dekat pembawa bola lawan selama sekitar ${number(one.pressure)} detik, sedangkan Tim 2 selama ${number(two.pressure)} detik.`;
  const observations = [transition, pressure, ballCoverage];
  teams.forEach((team, index) => { team.tips = recommendations(team, teams[1-index]); });
  let conclusion;
  if (!hasShare && !total) {
    conclusion = "Bukti penguasaan dan umpan masih terlalu sedikit untuk menentukan tim yang lebih mengendalikan permainan.";
  } else if (leader && hasShare && leader.share > 50) {
    conclusion = `${leader.name} lebih lama menguasai bola pada bingkai yang bisa dinilai dan menghasilkan lebih banyak umpan teramati. Kedua ukuran itu menunjukkan permainan lebih sering dibangun oleh ${leader.name} selama cuplikan.`;
  } else if (leader && hasShare && leader.share < 50) {
    conclusion = `${leader.name} mencatat lebih banyak umpan, sedangkan tim lawan memiliki bagian penguasaan lebih besar. Tinjau rentetan umpan pendek dan fase membawa bola untuk melihat mengapa kedua ukuran ini berbeda.`;
  } else if (leader) {
    conclusion = `Perbedaan yang paling jelas ada pada distribusi bola. ${leader.name} mencatat ${Math.abs(one.passes - two.passes)} umpan lebih banyak selama cuplikan.`;
  } else {
    conclusion = [possession, total ? "Jumlah umpan yang teramati sama untuk kedua tim." : passing].join(" ");
  }
  return { teams, overview, possession, coverage, passing, ballCoverage, transition, pressure, observations, conclusion };
}

export function respond(question, report, previousTopics = []) {
  const q = question.toLowerCase().replace(/[^\p{L}\d]+/gu, " ").trim();
  const red = /\b(?:tim|team)\s*(?:1|satu|a)\b|\b(?:merah|red)\b/.test(q);
  const blue = /\b(?:tim|team)\s*(?:2|dua|b)\b|\b(?:biru|blue)\b/.test(q);
  const selected = report.teams.filter(team => red === blue || (team.key === "A" ? red : blue));
  const topics = [];
  if (/rekomendasi|saran|perbaiki|latih|recommend/.test(q)) topics.push("tips");
  if (/penguasaan|kuasai|menguasai|possession|memegang bola/.test(q)) topics.push("possession");
  if (/umpan|operan|mengoper|\bpass(?:ing|es)?\b/.test(q)) {
    if (/terakhir/.test(q)) topics.push("lastPass");
    else if (/pertama/.test(q)) topics.push("firstPass");
    else if (/kapan|waktu|when/.test(q)) topics.push("passTimes");
    else topics.push("passing");
  }
  if (/lebar|panjang|rapat|kompak|posisi|bentuk|formasi|zona|heatmap|shape|formation/.test(q)) topics.push("shape");
  if (/tekan|press/.test(q)) topics.push("pressure");
  if (/transisi|rebut|merebut|kehilangan|turnover|recover/.test(q)) topics.push("transition");
  if (/cakupan|terlacak|terlihat|coverage/.test(q)) topics.push("coverage");
  if (/ringkas|kesimpulan|domina|unggul|overview|durasi|berapa lama rekaman/.test(q)) topics.push("summary");
  if (!topics.length && (red || blue) && /^(?:(?:kalau|kalo|bagaimana dengan|bagaimana|dan|untuk) )?(?:(?:tim|team)\s*)?(?:1|2|satu|dua|a|b|merah|biru)(?: saja)?$/.test(q)) topics.push(...previousTopics);
  if (/\b(?:skor|gol|goal|score|shots?|xg|menang|pemenang|offside|kartu|akurasi)\b|umpan (?:gagal|meleset)|pass accuracy/.test(q)) {
    return { topics: [], text: "Statistik itu belum diukur dalam laporan ini. Saya bisa menjawab tentang penguasaan, umpan teramati, posisi, tekanan, dan perebutan bola." };
  }
  const replies = [], clips = [];
  for (const topic of topics) {
    switch (topic) {
      case "tips": replies.push(...selected.map(t => t.name + " — " + t.tips.join(" "))); break;
      case "possession": replies.push([report.possession, report.coverage].filter(Boolean).join(" ")); break;
      case "firstPass":
      case "lastPass":
      case "passTimes":
        for (const team of selected) {
          if (!team.events.length) {
            replies.push(`Belum ada waktu umpan teramati untuk ${team.name}.`);
            continue;
          }
          const first = team.events[0], last = team.events.at(-1);
          if (topic === "passTimes" && first !== last) {
            replies.push(`Umpan pertama ${team.name} diterima pada ${clock(first.video_t)} dan yang terakhir pada ${clock(last.video_t)}.`);
            clips.push({team, pass: first}, {team, pass: last});
          } else {
            const pass = topic === "lastPass" ? last : first;
            const which = first === last ? "satu-satunya" : topic === "lastPass" ? "terakhir" : "pertama";
            replies.push(`Umpan ${which} yang teramati untuk ${team.name} diterima pada ${clock(pass.video_t)}.`);
            clips.push({team, pass});
          }
        }
        break;
      case "passing":
        if (selected.length === 1) {
          replies.push(`${selected[0].name} mencatat ${selected[0].passes} perkiraan umpan antarrekan setim.`);
        } else replies.push(report.passing);
        break;
      case "shape": replies.push(...selected.map(t => [t.shape, t.zone].filter(Boolean).join(" "))); break;
      case "pressure": replies.push(report.pressure); break;
      case "transition":
        if (/kehilangan/.test(q)) {
          replies.push(...selected.map(t => `${t.name} teramati kehilangan bola ${report.teams[t.key === "A" ? 1 : 0].regains} kali kepada lawan.`));
        } else replies.push(report.transition);
        break;
      case "coverage": replies.push(report.ballCoverage); break;
      case "summary": replies.push(report.overview, report.conclusion); break;
    }
  }
  return { topics, clips, text: replies.join("\n\n") || "Coba tanyakan statistik yang ingin dilihat, misalnya “Berapa umpan Tim 2?” atau “Apa saran untuk Tim 1?”." };
}

export function showMatchReport(data, playPass) {
  const report = matchReport(data, JSON.parse(document.getElementById("match-summary").textContent));
  const article = document.getElementById("tac-report");
  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function section(title, ...blocks) {
    const node = document.createElement("section");
    node.append(element("h3", title), ...blocks);
    article.append(node);
    return node;
  }
  function list(items) {
    const ul = document.createElement("ul");
    ul.append(...items.map(text => element("li", text)));
    return ul;
  }
  function replay(team, pass) {
    const button = element("button", `Putar umpan ${team.name} · ${clock(pass.video_t)}`);
    button.type = "button";
    button.className = "clip-button";
    button.addEventListener("click", () => playPass(pass));
    return button;
  }
  section("Gambaran pertandingan", element("p", report.overview));
  section("Penguasaan dan umpan", element("p", [report.possession, report.coverage].filter(Boolean).join(" ")), element("p", report.passing));
  section("Bentuk dan posisi tim", ...report.teams.map(t => element("p", [t.shape, t.zone].filter(Boolean).join(" "))));
  section("Temuan utama", list(report.observations));
  const advice = section("Rekomendasi taktis");
  for (const team of report.teams) {
    const heading = element("h4", team.name + (team.key === "A" ? " · Merah" : " · Biru"));
    heading.className = "recommend-" + team.key.toLowerCase();
    advice.append(heading, list(team.tips));
    if (team.events.length) advice.append(replay(team, team.events[0]));
  }
  section("Kesimpulan pertandingan", element("p", report.conclusion));
  const input = document.getElementById("match-question");
  const log = document.getElementById("match-answers");
  let lastTopics = [];
  document.getElementById("match-question-form").addEventListener("submit", event => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question) { input.value = ""; input.reportValidity(); return; }
    const reply = respond(question, report, lastTopics);
    lastTopics = reply.topics;
    const exchange = document.createElement("div");
    exchange.append(element("strong", question), element("p", reply.text));
    for (const { team, pass } of reply.clips ?? []) exchange.append(replay(team, pass));
    log.append(exchange);
    log.scrollTop = log.scrollHeight;
    input.value = "";
    input.focus();
  });
}
