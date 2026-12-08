# Football Analyzer

## Struktur proyek

- **backend/** berisi server Flask, analisis video, perhitungan taktik, dan model di `models/`.
- **frontend/** berisi halaman React dan modul interaktif di `src/`, serta CSS, logo, dan hasil build di `public/`.
- **examples/** berisi rekaman contoh. **docs/** berisi panduan desain dan kebutuhan produk.
- **tests/** berisi pengujian Python dan JavaScript.
- **instance/** menyimpan akun dan hasil analisis web. **hasil/** menyimpan keluaran CLI.

## Aplikasi web Garis Main

Jalankan dari folder proyek di PowerShell.

```powershell
python -m pip install -r backend/requirements.txt
cd frontend
npm ci
npm run build
cd ..
python app.py
```

Build frontend memerlukan Node.js dan npm. Ulangi `npm run build` dari `frontend/` setelah mengubah komponen React. Untuk pemakaian berikutnya, cukup jalankan `python app.py` dari folder proyek.

Buka [Garis Main](http://127.0.0.1:5050), pilih **Daftar**, lalu unggah rekaman dari dashboard. Folder proyek ini memiliki `examples/pertandingan.mp4` yang dapat dipilih untuk percobaan. Selama pemrosesan, server harus tetap berjalan. Pekerjaan yang tertunda diproses kembali saat server lokal dimulai ulang.

Web menggunakan [model deteksi sepak bola](https://huggingface.co/martinjolif/yolo-football-player-detection) di `backend/models/football.pt`. Jika menyiapkan salinan baru, simpan bobot `yolo-football-player-detection.pt` dari halaman tersebut sebagai `football.pt` di folder `backend/models/`. Model mengenali pemain, kiper, wasit, dan bola. Dua kelompok warna jersey pemain menentukan Tim A dan Tim B per video. Penguasaan bola merupakan perkiraan dari frame dengan bola dekat kaki pemain yang timnya teridentifikasi. ID bisa berganti saat objek tertutup. Statistik gerakan tersedia sebagai koordinat gambar di CSV.

Akun, riwayat, dan video disimpan di folder privat aplikasi `instance`. Server lokal memproses satu unggahan dalam satu waktu. Halaman hasil menyediakan rekaman asli, salinan beranotasi tanpa audio, estimasi penguasaan, dan unduhan CSV.

### Melihat hasil taktik

Buka pertandingan berstatus **Selesai** dari **Riwayat analisis**, lalu gulir ke **Analisis taktik**. Saat laporan pertama kali dibuka, aplikasi membaca video dan CSV pelacakan yang sudah tersimpan. Hasilnya disimpan untuk kunjungan berikutnya. Rekaman lama bisa ditinjau tanpa diunggah ulang selama kedua berkas itu masih tersedia.

- Video asli dan **Radar 2D** ditampilkan berdampingan. Gunakan kontrol video untuk memutar atau mencari suatu momen. **Frame sebelumnya** dan **Frame berikutnya** menjeda video untuk membandingkan satu frame. Pilih **Dengan deteksi** untuk melihat kotak deteksi pada momen yang sama.
- Radar memakai merah untuk Tim A, biru untuk Tim B, putih untuk bola, dan kuning untuk perkiraan wasit utama. Warna pemain mengikuti pengamatan jersey pada rangkaian frame. Titik pemain mengikuti pijakan kaki.
- Pilih **Ambil dari waktu video** untuk membekukan posisi di **Radar snapshot** dan melihat wilayah pemain terdekat di **Voronoi snapshot**.
- **Pass Network** menampilkan arah dan frekuensi perkiraan umpan antarrekan setim. Pilih tim untuk menyaring peta, lalu buka **Waktu umpan** dan pilih kejadian untuk memutar videonya. **Formation Map** menghubungkan posisi rata-rata pemain yang terlihat bersama.
- **Heatmap Tim 1** dan **Heatmap Tim 2** memakai skala kepadatan yang sama. **Pressure Map** menunjukkan lokasi tekanan di sekitar pembawa bola lawan. Filternya dapat menampilkan tekanan kedua tim atau salah satunya.
- Empat batang di **Ringkasan transisi** menghitung momen tiap tim merebut bola (menyerang) dan kehilangan bola (bertahan). Buka daftar di bawah grafik untuk melihat waktu kejadian.
- **Laporan taktis** merangkum penguasaan, umpan, bentuk permainan, dan saran untuk setiap tim. Di **Tanya tentang pertandingan**, coba “Kapan umpan terakhir Tim 2?”. Jika ada umpan yang teramati, tombol pada jawabannya memutar rekaman sesaat sebelum bola dilepas.

Radar mencocokkan garis tengah, lingkaran, garis tepi, dan kotak penalti dengan model lapangan 105 × 68 m, lalu mengikuti gerak kamera. Jika garis belum bisa dicocokkan, radar memakai tampilan kamera tanpa garis lapangan. Peta zona hanya memakai frame yang terkalibrasi. Bola yang tertutup lama dan pergantian bidikan dapat memutus rangkaian umpan.

### Tactical Play Studio

Setelah masuk, buka **Studio taktik** dari navigasi. Di **Pilih taktik**, pilih **Menyerang** atau **Bertahan** untuk melihat diagram dan rangkaian yang tersedia. **Gunakan taktik** membuka salinan yang bisa diputar, diedit, dan disimpan di pustaka. **Buat taktik sendiri** memulai papan dengan dua tim dan satu fase kosong.

Pilih formasi untuk masing-masing tim, lalu gunakan **Geser** dan **Bola** untuk menyiapkan posisi awal. **Hapus semua gerakan** mempertahankan susunan pemain.

Setiap fase dapat memuat beberapa lari bersamaan dan satu umpan atau tembakan. Dengan **Lari**, pilih pemain lalu ketuk tujuan. Dengan **Umpan**, pilih rekan penerima. Pemilik bola dan posisi akhir pemain diteruskan ke fase berikutnya. Pilih tembakan di fase terakhir, lalu putar atau geser waktu untuk meninjau rangkaiannya. Aktifkan **Simulasikan intersep** untuk mencoba umpan melawan bek yang berada di jalur bola.

**Latihan offside** dan **Kuis pelatih** memakai papan latihan tersendiri. Penilaian Biru 9 menggunakan posisi saat bola dilepas dan keterlibatannya pada umpan, sebagai model pengajaran. [Law 11 IFAB](https://www.theifab.com/laws/latest/offside/)

**Simpan taktik** dan **Catatan pelatih** memakai penyimpanan browser untuk akun yang sedang masuk. Gunakan **Pustaka taktik** untuk membuka taktik atau memindahkannya lewat ekspor dan impor JSON. Di **Bahan latihan**, unduh diagram PNG dari momen yang terlihat atau cetak kartu berisi diagram, rangkaian fase, dan catatan.

## Versi baris perintah

Program Python untuk melacak orang dan bola pada rekaman pertandingan. Implementasi ini ditulis dari awal dengan [KickSense](https://github.com/Areebanaeem123/F-25-142D-FYP-KickSense-AI-Powered-Football-Analytics-System-python-video-analysis-vs.code) sebagai referensi fitur.

## Menjalankan di Windows

Dari folder proyek, jalankan perintah berikut di PowerShell. Ganti lokasi video dengan berkas Anda.

```powershell
python -m pip install -r backend/requirements.txt
python -m backend.analyze "C:\Video\pertandingan.mp4" --output hasil
```

Program menggunakan model YOLOv8n dari Ultralytics. Jika bobot belum tersedia, unduh [yolov8n.pt](https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8n.pt) ke folder `backend/models/`.

Hasil terdiri dari video beranotasi `hasil/video.mp4` dan tabel `hasil/tracks.csv`. Setiap baris tabel mencatat nomor frame mulai dari nol, waktu dalam detik, ID, kelas, skor deteksi, dan dua sudut kotak dalam piksel. Gunakan folder keluaran berbeda untuk menyimpan hasil beberapa pertandingan.

Model umum mengenali orang, termasuk wasit dan penonton. Bola yang kecil atau kabur bisa terlewat. ID diberikan berdasarkan kedekatan posisi sehingga dapat bertukar saat pemain bersilangan.
