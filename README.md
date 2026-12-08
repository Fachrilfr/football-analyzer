# Football Analyzer · Garis Main

Garis Main adalah aplikasi untuk meninjau rekaman pertandingan sepak bola. Pelatih atau analis dapat mengunggah video, memilih momen di rekaman, lalu membandingkan gerakan yang terlihat dengan radar 2D, peta kepadatan, dan perkiraan penguasaan bola. Di Studio Taktik, pengguna bisa menyusun formasi dan mencoba rangkaian umpan atau pergerakan pemain secara manual.

Antarmuka menggunakan React. Server Flask menjalankan deteksi pada setiap frame video dan menyimpan koordinat objek ke CSV. Data pelacakan itu digunakan untuk menyusun laporan taktik dan menyelaraskan radar dengan waktu pemutaran video.

## Model yang digunakan

| Mode | Model | Objek yang dipakai aplikasi |
|---|---|---|
| Aplikasi web | **YOLO11m**, disesuaikan oleh penyedia model untuk rekaman sepak bola. Bobot lokal disimpan sebagai `backend/models/football.pt`. | Pemain, kiper, wasit, dan bola. [Kartu model dan bobot](https://huggingface.co/martinjolif/yolo-football-player-detection) |
| Baris perintah (CLI) | **YOLOv8n** dari Ultralytics, bobot bawaan CLI di `backend/models/yolov8n.pt`. | Orang dan bola olahraga. Pemain, kiper, dan wasit dapat sama-sama terdeteksi sebagai orang. [Bobot YOLOv8n](https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8n.pt) |

Pada kedua mode, detektor memakai ambang skor 0,20. Setiap deteksi menghasilkan kelas objek, skor, dan kotak pembatas dalam piksel. Untuk mengikuti objek antar-frame, aplikasi mencocokkan pusat kotak dengan jejak terdekat dari kelas yang sama. Jejak masih bisa disambungkan hingga selisih delapan frame. ID dapat berganti ketika pemain saling menutupi. [Kode deteksi dan pelacakan](backend/analyze.py)

## Bagaimana statistik dihitung?

### Penguasaan bola dan cakupan pengamatan

1. **Kenali tim.** Aplikasi mengambil median warna bagian dada pemain dalam ruang warna Lab. K-means membagi sampel jersey menjadi dua kelompok. Pemain diberi label A atau B jika warnanya cukup dekat ke satu kelompok dan cukup berbeda dari kelompok lain.
2. **Cari pemain terdekat.** Untuk bola dengan skor deteksi tertinggi pada frame tersebut, aplikasi mengukur jarak dari pusat bola ke titik tengah sisi bawah kotak pemain. Dengan selisih koordinat `dx` dan `dy`, jaraknya adalah `d = √(dx² + dy²)` piksel. Pemain menjadi kandidat jika timnya diketahui dan `d ≤ max(10, 0,8 × tinggi kotak pemain)`.
3. **Hitung frame.** Tim kandidat terdekat mendapat satu frame penguasaan. Jika tidak ada kandidat yang memenuhi syarat atau bola tidak terlihat, frame itu hanya masuk ke jumlah frame video.

Misalkan **A** dan **B** adalah jumlah frame penguasaan masing-masing tim, dan **N** adalah seluruh frame yang diproses.

| Angka pada laporan | Rumus | Contoh dengan A = 180, B = 120, N = 500 |
|---|---|---|
| Cakupan pengamatan | `100 × (A + B) / N` | 300 dari 500 frame bisa dinilai → **60%** |
| Penguasaan Tim A | `100 × A / (A + B)`, dibulatkan ke persen terdekat | 180 dari 300 frame yang bisa dinilai → **60%** |
| Penguasaan Tim B | `100 − persentase Tim A` | 120 dari 300 frame yang bisa dinilai → **40%** |

Dalam contoh ini, penguasaan pada 200 frame lainnya belum diketahui. Jika tidak ada satu pun frame penguasaan, laporan menampilkan keterangan bahwa pengamatan belum cukup. [Implementasi statistik](backend/match_stats.py)

### Peta dan kejadian taktik

| Hasil | Cara membaca perhitungannya |
|---|---|
| Peta kepadatan | Lapangan dibagi menjadi 12 kolom × 8 baris. Setiap posisi pemain yang timnya diketahui menambah satu hitungan pada selnya di frame terkalibrasi. Dua pemain satu tim yang berada di sel yang sama selama 10 frame menyumbang 20 pengamatan. |
| Peta formasi | Untuk setiap ID pemain yang terpilih, posisi rata-ratanya adalah `(Σx / n, Σy / n)`, dengan `n` jumlah pengamatan terkalibrasi pemain tersebut. Peta memakai hingga 11 ID per tim yang pernah terlihat bersama. |
| Peta tekanan | Pada frame terkalibrasi dengan pembawa bola terkonfirmasi, aplikasi memeriksa apakah ada lawan dalam radius sekitar 7,9 m pada model lapangan (0,075 × 105 m). Jika ada, lokasi pembawa bola menyumbang satu hitungan tekanan untuk tim lawan, berapa pun jumlah pemain yang mendekat. |
| Jaringan umpan | Perpindahan kontrol antara dua ID setim menjadi perkiraan umpan jika kontak, selang waktu, dan jaraknya memenuhi aturan pelacakan. Setiap umpan terkalibrasi dari pemain yang sama ke penerima yang sama menambah satu pada bobot panah tersebut. |
| Transisi | Perpindahan kontrol yang lolos pemeriksaan dari satu tim ke lawannya dihitung sebagai satu perebutan untuk tim penerima. Pergantian bidikan memutus rangkaian kontak. |

Kualitas peta bergantung pada kecocokan garis lapangan di video dengan model lapangan 105 × 68 m. Bola yang kecil atau tertutup juga bisa membuat umpan terlewat. Saat meninjau satu kejadian, cocokkan waktu pada laporan dengan rekaman aslinya. [Perhitungan taktik](backend/tactics.py) · [Pemetaan lapangan](backend/pitch.py)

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

Buka [Garis Main](http://127.0.0.1:5050), pilih **Daftar**, lalu unggah rekaman dari dashboard. Gunakan video sendiri atau rekaman contoh lokal di `examples/pertandingan.mp4`. Selama pemrosesan, server harus tetap berjalan. Pekerjaan yang tertunda diproses kembali saat server lokal dimulai ulang.

Untuk salinan baru dari GitHub, buat folder `backend/models/`, lalu unduh `yolo-football-player-detection.pt` dari kartu model di atas dan simpan sebagai `football.pt`. Bobot dan video contoh disediakan terpisah dari repositori.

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
