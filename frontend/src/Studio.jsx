import { useEffect } from "react";

export default function Studio({ user }) {
  useEffect(() => { import("./studio.js"); }, []);
  return <>
    <div id="studio" data-user={user}>
      <div className="studio-heading">
        <h1>Studio Taktik</h1>
        <div className="studio-actions" id="library-actions">
          <button id="open-library">Pustaka taktik</button>
          <button className="primary" id="open-save">Simpan taktik</button>
        </div>
      </div>
      <div className="studio-desk">
      <div className="studio-modes" role="group" aria-label="Mode studio">
        <button data-mode="plan" aria-pressed="true">Papan taktik</button>
        <button data-mode="lesson" aria-pressed="false">Latihan offside</button>
        <button data-mode="quiz" aria-pressed="false">Kuis pelatih</button>
      </div>
      <noscript><p className="alert">Aktifkan JavaScript untuk menyusun pemain dan memutar taktik di studio.</p></noscript>

      <div className="studio-workspace">
        <section className="board-panel" aria-labelledby="board-title">
          <div className="board-heading">
            <h2 id="board-title">Kombinasi sayap kiri</h2>
            <button id="choose-tactic" aria-haspopup="dialog">Pilih taktik <span aria-hidden="true">⌄</span></button>
          </div>
          <canvas id="play-pitch" width="1120" height="650" tabIndex="0" role="img"
                  aria-label="Papan sepak bola interaktif" aria-describedby="board-help">
            Pilih pemain dari daftar di panel, kemudian atur posisinya di lapangan.
          </canvas>
          <div className="board-key" aria-label="Legenda">
            <span className="kit-a">Tim biru</span><span className="kit-b">Tim merah</span><span className="kit-gk">Kiper</span>
            <span className="key-run">Lari</span><span className="key-pass">Umpan</span>
            <span className="attack-direction">Biru menyerang →</span>
          </div>
          <div className="transport">
            <button className="play" id="play" aria-label="Putar animasi"><span aria-hidden="true">▶</span> <span id="play-label">Putar</span></button>
            <button id="rewind">Ke awal</button>
            <input type="range" id="scrub" min="0" max="1" step=".01" defaultValue="0" aria-label="Tinjau waktu animasi" />
            <output id="play-clock" htmlFor="scrub">0:00 / 0:00</output>
            <label className="speed" htmlFor="speed">Laju
              <select id="speed" defaultValue="1"><option value=".5">0,5×</option><option value="1">1×</option><option value="1.5">1,5×</option><option value="2">2×</option></select>
            </label>
          </div>
          <div className="board-foot">
            <span id="play-status" role="status"></span>
            <label className="studio-check"><input type="checkbox" id="guides" defaultChecked /> Garis panduan</label>
          </div>
          <p id="board-help"></p>
        </section>

        <aside className="studio-console" aria-label="Pengaturan lapangan">
          <section id="plan-tools">
            <h2>Tim &amp; formasi</h2>

            <div className="team-field">
              <canvas className="formation-map" id="shape-A" width="168" height="120" aria-hidden="true"></canvas>
              <div className="team-settings">
                <div className="team-label"><label className="kit-a" htmlFor="formation-A">Tim serang</label><span id="count-A"></span></div>
                <div className="formation-control">
                  <select id="formation-A"></select>
                  <button data-add="A" aria-label="Tambah pemain tim serang" title="Tambah pemain">+</button>
                </div>
              </div>
            </div>

            <div className="team-field">
              <canvas className="formation-map" id="shape-B" width="168" height="120" aria-hidden="true"></canvas>
              <div className="team-settings">
                <div className="team-label"><label className="kit-b" htmlFor="formation-B">Tim bertahan</label><span id="count-B"></span></div>
                <div className="formation-control">
                  <select id="formation-B"></select>
                  <button data-add="B" aria-label="Tambah pemain tim bertahan" title="Tambah pemain">+</button>
                </div>
              </div>
            </div>

            <div className="console-rule">
              <h3>Alat lapangan</h3>
              <div className="tool-grid" role="group" aria-label="Alat lapangan">
                <button data-tool="move" aria-pressed="true"><span aria-hidden="true">✥</span> Geser</button>
                <button data-tool="run" aria-pressed="false"><span aria-hidden="true">↗</span> Lari</button>
                <button data-tool="pass" aria-pressed="false"><span aria-hidden="true">⇢</span> Umpan</button>
                <button data-tool="ball" aria-pressed="false"><span aria-hidden="true">◎</span> Bola</button>
              </div>
              <div id="pass-controls" hidden><label htmlFor="pass-target">Penerima umpan</label><select id="pass-target"></select></div>
            </div>
          </section>

          <section id="lesson-tools" hidden>
            <h2>Latihan offside</h2>
            <label htmlFor="scenario">Situasi saat umpan</label><select id="scenario"></select>
            <label htmlFor="involvement">Peran Biru 9</label>
            <select id="involvement"><option value="active">Memainkan umpan</option><option value="passive">Membiarkan bola, tanpa mengganggu lawan</option></select>
            <p id="lesson-verdict" className="verdict"></p><p id="lesson-reason"></p>
            <button id="reset-scenario">Pulihkan skenario</button>
          </section>

          <section id="quiz-tools" hidden>
            <div className="quiz-progress"><h2>Kuis pelatih</h2><span id="quiz-count"></span></div>
            <p id="quiz-question"></p>
            <div id="quiz-choices" className="studio-actions"><button data-answer="true">Offside</button><button data-answer="false">Lanjut bermain</button></div>
            <p id="quiz-feedback" role="status"></p>
            <button id="quiz-next" hidden>Situasi berikutnya</button>
          </section>

          <div className="console-rule" id="selection-tools">
            <label htmlFor="roster">Pemain terpilih</label>
            <select id="roster"></select>
            <button className="remove-player" id="remove-player">Keluarkan pemain</button>
          </div>
          <p className="teaching-source" id="teaching-source" hidden>Model posisi untuk latihan. Keputusan resmi ada pada wasit dan VAR. <a href="https://www.theifab.com/laws/latest/offside/">Law 11 IFAB</a></p>
        </aside>
      </div>
      <p className="studio-message" id="studio-message" role="status"></p>

      <section className="desk-section playbook" id="playbook" aria-labelledby="phases-title">
        <div className="card-heading"><h2 id="phases-title">Rangkaian permainan</h2><button id="add-phase">+ Tambah fase</button></div>
        <div id="phase-list" className="phase-list" role="group" aria-label="Pilih fase untuk diedit"></div>
        <div className="phase-edit">
          <div>
            <h3 id="phase-title">Gerakan fase</h3>
            <ul id="phase-actions"></ul>
            <p id="empty-phase">Pilih alat Lari atau Umpan untuk mengisi fase ini.</p>
            <button id="remove-phase" className="text-button">Hapus fase ini</button>
          </div>
          <div className="phase-options">
            <label htmlFor="shot">Tembakan akhir</label>
            <select id="shot"><option value="">Tanpa tembakan</option><option value="upper">Sisi atas gawang</option><option value="middle">Tengah gawang</option><option value="lower">Sisi bawah gawang</option></select>
            <small id="shot-hint"></small>
            <label className="studio-check"><input type="checkbox" id="interceptions" /> Simulasikan intersep</label>
            <small>Umpan terhenti jika lawan berada dalam jangkauan 1,5 m dari bola.</small>
          </div>
        </div>
        <div className="board-reset"><button id="clear-moves">Hapus semua gerakan</button><button id="clear-pitch">Kosongkan lapangan</button></div>
      </section>

      <section className="desk-section coaching" aria-labelledby="notes-title">
        <div>
          <h2 id="notes-title"><label htmlFor="coach-notes">Catatan pelatih</label></h2>
          <textarea id="coach-notes" rows="3" maxLength="12000" placeholder="Apa yang ingin Anda tekankan pada sesi latihan?"></textarea>
          <div className="studio-actions"><button id="save-notes">Simpan catatan</button><span id="notes-status" role="status"></span></div>
        </div>
        <div className="export-tools"><h3>Bahan latihan</h3><button id="export-png">Unduh diagram PNG</button><button id="print-card">Cetak kartu latihan</button></div>
      </section>
      </div>

      <dialog id="preset-dialog" aria-labelledby="preset-title">
        <div className="card-heading"><h2 id="preset-title">Pilih taktik</h2><button id="close-presets" aria-label="Tutup pilihan taktik">Tutup</button></div>
        <div className="pattern-catalog">
          <div>
            <div className="pattern-groups" role="group" aria-label="Jenis taktik">
              <button data-group="attack" aria-pressed="true">Menyerang</button>
              <button data-group="defence" aria-pressed="false">Bertahan</button>
            </div>
            <div id="pattern-list" role="group" aria-label="Pilihan pola permainan"></div>
          </div>
          <div className="pattern-preview">
            <canvas id="pattern-pitch" width="1120" height="650" role="img" aria-label="Diagram taktik pilihan"></canvas>
            <h3 id="pattern-name"></h3><p id="pattern-details"></p><p id="pattern-description"></p>
          </div>
        </div>
        <div className="preset-footer">
          <button id="new-tactic">+ Buat taktik sendiri</button>
          <button id="apply-preset" className="primary">Gunakan taktik</button>
        </div>
      </dialog>

      <dialog id="library-dialog" aria-labelledby="library-title">
        <div className="card-heading"><h2 id="library-title">Pustaka taktik</h2><button id="close-library" aria-label="Tutup pustaka">Tutup</button></div>
        <form id="save-form">
          <label htmlFor="tactic-name">Nama taktik</label>
          <div className="save-row"><input id="tactic-name" required maxLength="80" autoComplete="off" /><button className="primary">Simpan</button></div>
        </form>
        <h3>Taktik tersimpan</h3><ul id="saved-tactics"></ul><p id="empty-library">Belum ada taktik tersimpan di peramban ini.</p>
        <div className="library-files">
          <button id="export-json">Ekspor JSON</button><button id="import-json">Impor JSON</button>
          <input id="json-file" type="file" accept=".json,application/json" hidden />
        </div>
        <p className="local-note">Pustaka dan catatan disimpan di peramban ini untuk akun Anda. Ekspor taktik sebagai JSON untuk membuat cadangan atau memindahkannya ke komputer lain.</p>
        <p id="library-status" role="status"></p>
      </dialog>
    </div>
    <article id="coaching-print" aria-label="Kartu latihan"></article>
  </>;
}
