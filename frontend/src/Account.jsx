import { Pitch, Token } from "./shared";

export default function Account({ register }) {
  const action = register ? "Buat akun" : "Masuk";
  return <section className="auth">
    <div className="poster"><div><span className="eyebrow">Analisis sepak bola</span><h2>Ruang analisis<br />pertandingan.</h2></div><Pitch /></div>
    <div className="authform"><h1>{action}</h1>
      <p>{register ? "Simpan rekaman dan hasil analisis dalam akun pribadi." : "Masuk untuk meninjau rekaman pertandingan Anda."}</p>
      <form method="post"><Token />
        <label htmlFor="email">Alamat surel</label><input type="email" id="email" name="email" autoComplete="email" required maxLength="254" />
        <label htmlFor="password">Kata sandi</label><input type="password" id="password" name="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 8 : undefined} maxLength={register ? 256 : undefined} aria-describedby={register ? "hint" : undefined} required />
        {register && <small id="hint">Minimal 8 karakter.</small>}
        <button className="primary wide">{action}</button>
      </form>
      <p>{register ? "Sudah punya akun?" : "Belum punya akun?"} <a href={register ? "/masuk" : "/daftar"}>{register ? "Masuk" : "Daftar"}</a></p>
    </div>
  </section>;
}
