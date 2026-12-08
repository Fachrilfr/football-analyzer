import Tactics from "./Tactics";
import { Token } from "./shared";

export default function Report({ job, stats }) {
  const base = "/analisis/" + encodeURIComponent(job.id);
  return <>
    <a className="back" href="/">Kembali ke beranda</a>
    <div className="reporthead">
      <div><h1>Laporan pertandingan</h1><p>{job.title}</p></div>
      {job.state === "Selesai" && (
      <div role="navigation" aria-label="Bagian laporan" className="report-shortcuts" id="report-shortcuts" hidden>
        <a href="#tac-title">Peta taktik</a><a href="#report-title">Baca laporan</a><a href="#ask-title">Tanya pertandingan</a>
      </div>
      )}
    </div>
    {job.state === "Selesai" ? (<>
    <section className="review" id="comparison" aria-label="Perbandingan video dan radar">
      <div className="review-views">
        <figure>
          <figcaption id="film-label">Video pertandingan</figcaption>
          <video id="review-film" controls playsInline preload="metadata" width="1280" height="720"
                 aria-labelledby="film-label" src={base + "/file/asli"}
                 data-compatible={base + "/file/asli-kompatibel.mp4"}></video>
        </figure>
        <figure>
          <figcaption>Radar 2D <span id="tac-live-time" aria-label="Waktu radar">00:00,00</span></figcaption>
          <div className="tac-board review-radar">
            <canvas id="tac-live" width="872" height="576" role="img" aria-label="Posisi pemain, bola, dan wasit utama pada waktu video"></canvas>
            <span className="tac-no-data">Memuat radar…</span>
          </div>
        </figure>
      </div>
      <div className="review-tools">
        <label htmlFor="review-source">Tampilan video
          <select id="review-source" disabled>
            <option value="original" data-src={base + "/file/asli"}>Asli</option>
            <option value="annotated" data-src={base + "/file/review.mp4"}>Dengan deteksi</option>
          </select>
        </label>
        <div className="frame-tools" role="group" aria-label="Periksa satu bingkai">
          <button type="button" id="frame-back" disabled>Bingkai sebelumnya</button>
          <button type="button" id="frame-next" disabled>Bingkai berikutnya</button>
        </div>
      </div>
      <p className="review-notice" id="film-notice" role="status" hidden></p>
      <div className="tac-legend"><span>Tim 1 · Merah</span><span>Tim 2 · Biru</span><span>Bola</span><span>Wasit utama</span></div>
      <p className="review-hint" id="radar-mapping"></p>
      <button type="button" className="tac-button" id="radar-retry" hidden>Muat ulang posisi</button>
    </section>
    <section className="possession" aria-labelledby="possession-title">
      <div><h2 id="possession-title">Penguasaan bola</h2>
        {typeof stats.coverage === "number" && <p>Penguasaan dapat dinilai pada {String(stats.coverage).replace(".", ",")}% bingkai.</p>}
      </div>
      {typeof stats.share === "number" ? (
        <div className="possession-comparison">
          <div className="possession-values"><span>Tim 1 <strong>{stats.share}%</strong></span><span><strong>{100 - stats.share}%</strong> Tim 2</span></div>
          <div className="possession-track" aria-hidden="true"><i style={{ width: stats.share + "%" }}></i></div>
        </div>
      ) : <p>Belum cukup pengamatan untuk membandingkan penguasaan kedua tim.</p>}
    </section>
    <Tactics base={base} stats={stats} />
    </>) : (
    <section className="card processing"><h2>{job.state}</h2>
      {job.state === "Gagal" ? <><p>{job.error}</p><a href="/">Kembali ke unggahan</a>
      </> : job.state === "Dibatalkan" ? <><p>Rekaman asli tetap tersimpan. Anda bisa mengunggahnya kembali untuk memulai analisis baru.</p><a href="/">Kembali ke beranda</a>
      </> : <><progress value={job.progress} max="100"></progress><p>{job.progress}% · Halaman diperbarui otomatis. Anda juga bisa membuka kembali hasilnya dari riwayat.</p>
      <form method="post" action={base + "/batal"}><Token /><button className="quiet">Batalkan analisis</button></form></>}
    </section>
    )}
  </>;
}
