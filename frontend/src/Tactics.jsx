import { useEffect } from "react";

function Board({ id, label, overview = false }) {
  return <div className="tac-board">
    <canvas id={"tac-" + id} width={overview ? 908 : 872} height={overview ? 558 : 576} role="img" aria-label={label} />
    <span className="tac-no-data" hidden />
  </div>;
}

function Scale({ id }) {
  return <div className="tac-scale" aria-hidden="true"><span>Rendah</span><i id={"tac-" + id + "-scale"} /><span>Tinggi</span></div>;
}

export default function Tactics({ base, stats }) {
  useEffect(() => { import("./tactics.js"); }, []);
  return (
    <section id="tac-panel" data-source={base + "/taktik"}
             data-chunk-url={base + "/taktik/radar/0"} aria-labelledby="tac-title">
      <div className="tac-heading">
        <h2 id="tac-title">Analisis taktik</h2>
        <div className="tac-legend" aria-label="Warna tim pada peta pemain"><span>Tim 1 · Merah</span><span>Tim 2 · Biru</span></div>
      </div>
      <p id="tac-status" role="status">Memuat data pelacakan…</p>
      <noscript><p>Aktifkan JavaScript untuk membuka peta dan laporan taktik.</p></noscript>
      <button type="button" className="tac-button" id="tac-retry" hidden>Coba lagi</button>
      <div id="tac-content" hidden>
        <div className="tac-grid">
          <section className="tac-card">
            <div className="tac-card-head"><h3>Peta kepadatan Tim 1</h3></div>
            <Board id="heat-a" label="Kepadatan posisi pemain Tim 1 pada skala bersama" overview />
            <Scale id="heat-a" />
          </section>
          <section className="tac-card">
            <div className="tac-card-head"><h3>Peta kepadatan Tim 2</h3></div>
            <Board id="heat-b" label="Kepadatan posisi pemain Tim 2 pada skala bersama" overview />
            <Scale id="heat-b" />
          </section>
          <section className="tac-card">
            <div className="tac-card-head"><h3>Jaringan umpan</h3>
    <select id="tac-network-team" className="tac-select" aria-label="Tim untuk jaringan umpan">
      <option value="all">Kedua tim</option><option value="A">Tim 1 · Merah</option><option value="B">Tim 2 · Biru</option>
    </select>
    </div>
            <Board id="network" label="Arah dan frekuensi perkiraan umpan antarpemain" overview />

            <p id="tac-network-text" className="note" aria-live="polite"></p>
            <p id="tac-ball-coverage" className="note"></p>
            <details id="tac-pass-log" hidden><summary>Waktu umpan</summary><ol id="tac-pass-list"></ol></details>
          </section>
          <section className="tac-card">
            <div className="tac-card-head"><h3>Peta formasi</h3>
    <select id="tac-formation-team" className="tac-select" aria-label="Tim untuk peta formasi">
      <option value="all">Kedua tim</option><option value="A">Tim 1 · Merah</option><option value="B">Tim 2 · Biru</option>
    </select>
    </div>
            <Board id="formation" label="Posisi rata-rata pemain dan hubungan antartitik terdekat per tim" overview />

            <p className="note">Garis menghubungkan posisi rata-rata pemain yang berdekatan.</p>
          </section>
          <section className="tac-card">
            <div className="tac-card-head"><h3>Cuplikan radar</h3><button type="button" id="tac-capture" className="tac-button" disabled>Ambil dari waktu video</button></div>
            <Board id="snap" label="Radar pemain dan bola pada cuplikan" />

            <p className="note">Posisi pemain dan bola pada bingkai pilihan. <span id="tac-snapshot-time" aria-live="polite"></span></p>
          </section>
          <section className="tac-card">
            <div className="tac-card-head"><h3>Wilayah pengaruh pemain</h3></div>
            <Board id="voronoi" label="Wilayah terdekat dengan pemain pada cuplikan" />

            <p className="note">Setiap sel menunjukkan area terdekat dengan satu pemain pada bingkai yang sama dengan cuplikan radar.</p>
          </section>
          <section className="tac-card">
            <div className="tac-card-head"><h3>Peta tekanan</h3>
    <select id="tac-pressure-team" className="tac-select" aria-label="Tim untuk peta tekanan">
      <option value="all">Kedua tim</option><option value="A">Tim 1 · Merah</option><option value="B">Tim 2 · Biru</option>
    </select>
    </div>
            <Board id="pressure" label="Frekuensi tekanan di sekitar pembawa bola lawan" overview />
            <Scale id="pressure" />
          </section>
          <section className="tac-card">
            <div className="tac-card-head"><h3>Ringkasan transisi</h3></div>
            <dl className="tac-bars" aria-label="Jumlah transisi menyerang dan bertahan tiap tim" aria-describedby="tac-transition-note">

              <div className="tac-series team-a attack">
                <dt>Tim 1 <span>Menyerang</span></dt>
                <dd><div className="tac-bar" id="tac-attack-a"><strong></strong></div></dd>
              </div>

              <div className="tac-series team-a defend">
                <dt>Tim 1 <span>Bertahan</span></dt>
                <dd><div className="tac-bar" id="tac-defend-a"><strong></strong></div></dd>
              </div>

              <div className="tac-series team-b attack">
                <dt>Tim 2 <span>Menyerang</span></dt>
                <dd><div className="tac-bar" id="tac-attack-b"><strong></strong></div></dd>
              </div>

              <div className="tac-series team-b defend">
                <dt>Tim 2 <span>Bertahan</span></dt>
                <dd><div className="tac-bar" id="tac-defend-b"><strong></strong></div></dd>
              </div>

            </dl>
            <p className="note" id="tac-transition-note">Menyerang saat merebut bola, bertahan saat kehilangan bola.</p>
            <div id="tac-events"></div>
          </section>
        </div>
        <details className="tac-method"><summary>Cara membaca peta</summary>
            <p className="note" id="tac-mapping"></p>
            <ul>
              <li>Titik jaringan menunjukkan rata-rata lokasi pemain saat mengirim atau menerima umpan. Panah menunjukkan arah dan garis yang lebih tebal menandai umpan berulang antarpemain.</li>
              <li>Radar menampilkan pemain saat timnya dapat dikenali. Formasi menampilkan hingga 11 pemain per tim yang terlihat bersama.</li>
              <li>Kedua peta kepadatan memakai skala kepadatan yang sama. Warna yang lebih terang pada peta tekanan menandai area tempat pembawa bola lebih sering ditekan.</li>
            </ul>
            <a href={base + "/file/tracks.csv"}>Unduh data pelacakan (CSV)</a>
        </details>
        <div className="report-reading">
          <article className="match-report" aria-labelledby="report-title">
            <h2 id="report-title">Laporan taktis</h2>
            <div id="tac-report"></div>
            <script type="application/json" id="match-summary">{JSON.stringify(stats)}</script>
          </article>
          <aside className="match-questions" aria-labelledby="ask-title">
            <h2 id="ask-title">Tanya tentang pertandingan</h2>
            <p>Jawaban memakai data cuplikan ini. Tanyakan penguasaan, waktu umpan, atau saran untuk tim.</p>
            <form id="match-question-form">
              <label htmlFor="match-question">Pertanyaanmu</label>
              <input type="text" id="match-question" placeholder="Kapan umpan terakhir Tim 2?" maxLength="300" required autoComplete="off" />
              <button className="primary" type="submit">Kirim pertanyaan</button>
            </form>
            <div id="match-answers" role="log" aria-live="polite" aria-label="Pertanyaan dan jawaban" tabIndex="0"></div>
          </aside>
        </div>
      </div>
    </section>
  );
}
