import { useState } from "react";
import { Pitch, Token } from "./shared";

export default function Dashboard({ jobs }) {
  const [uploading, setUploading] = useState(false);
  return <>
    <div className="workspace-heading"><h1>Analisis pertandingan</h1><p>Unggah rekaman untuk melacak pemain dan meninjau penguasaan bola.</p></div>
    <div className="analysis-desk">
      <section className="upload"><div className="sectionhead"><h2>Unggah rekaman</h2><Pitch /></div>
        <form method="post" action="/unggah" encType="multipart/form-data" onSubmit={() => setUploading(true)}>
          <Token /><label htmlFor="title">Nama pertandingan</label>
          <input id="title" name="title" maxLength="200" placeholder="Misalnya, Barcelona vs Real Madrid" pattern={String.raw`.*\S.*`} required />
          <label htmlFor="video">Video pertandingan</label><input id="video" type="file" name="video" accept=".mp4,.mov,.avi,.mkv,.m4v,.webm" required />
          <small>MP4, MOV, AVI, MKV, M4V, WebM · Maks. 512 MB</small>
          <button className="primary wide" disabled={uploading}>{uploading ? "Mengunggah…" : "Mulai analisis"}</button>
        </form>
      </section>
      <section><div className="sectionhead"><h2>Riwayat analisis</h2><span>{jobs.length} rekaman</span></div>
        {jobs.map(item => {
          const path = "/analisis/" + encodeURIComponent(item.id);
          return <div className="history-row" key={item.id}>
            <a className="job" href={path}><div><strong>{item.title}</strong><small>{item.created} UTC</small></div><span className="status" data-state={item.state}>{item.state}</span></a>
            <a className="rename-link" href={path + "/nama"} aria-label={"Ubah nama " + item.title}>Ubah nama</a>
            {!["Menunggu", "Diproses"].includes(item.state) && <a className="delete-link" href={path + "/hapus"} aria-label={"Hapus " + item.title}>Hapus</a>}
          </div>;
        })}
        {!jobs.length && <div className="empty"><strong>Belum ada rekaman</strong><p>Video yang Anda unggah akan muncul di sini.</p></div>}
      </section>
    </div>
  </>;
}
