import { Token } from "./shared";

export function RenameJob({ job }) {
  return <section className="card processing"><h1>Ubah nama pertandingan</h1>
    <form method="post"><Token /><label htmlFor="title">Nama pertandingan</label>
      <input id="title" name="title" defaultValue={job.title} maxLength="200" required />
      <div className="rename-actions"><button className="primary">Simpan nama</button><a href="/">Batal</a></div>
    </form>
  </section>;
}

export function DeleteJob({ job, size }) {
  return <section className="card processing"><h1>Hapus pertandingan?</h1>
    <p><strong>{job.title}</strong> memakai {size}. Video, data pelacakan, laporan, dan entri riwayat pertandingan ini akan dihapus permanen.</p>
    <form className="delete-actions" method="post"><Token /><a href="/">Kembali</a><button className="quiet" type="submit">Hapus permanen</button></form>
  </section>;
}
