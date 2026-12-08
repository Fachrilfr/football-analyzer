# Garis Main — Panduan desain antarmuka

Garis Main membantu pelatih menjawab dua pertanyaan. Di **Analisis**, “Apa yang terjadi pada momen ini?” dijawab dengan rekaman, radar, dan data pertandingan. Di **Studio taktik**, “Bagaimana kalau pemain ini bergerak ke sana?” dijawab dengan papan yang bisa disunting dan diputar. Keduanya memakai navigasi yang sama. Kebutuhan fungsional setiap alur dijelaskan di [PRD.md](PRD.md).

## Warna dan hierarki

| Warna | Nilai | Pemakaian |
|---|---|---|
| Putih gading | `#F6F7ED` | Teks utama di Analisis dan Studio Taktik, dan garis lapangan. |
| Navy | `#001F3F` | Navigasi utama, judul pada latar terang, dan teks pada tombol lime. |
| Lime | `#DBE64C` | Tombol utama seperti **Mulai analisis** dan **Putar**. Di studio, lime juga menunjukkan alat aktif dan jalur lari. |
| Hijau lapangan | `#00804C` | Tautan pada halaman terang dan rumput pada ilustrasi dashboard. |
| Hijau muda | `#74C365` | Status **Selesai** dan umpan balik saat penunjuk berada di atas tombol utama. |
| Biru tua | `#1E488F` | Status **Diproses**, aksen panel pembuka, dan fokus keyboard pada halaman terang. |

Di Analisis dan Studio Taktik, gunakan latar halaman `#071E32`, meja kerja `#0C283B`, panel samping `#102E40`, dan garis pemisah `#355366`. Letakkan teks gading di atas permukaan tersebut. Teks pendukung memakai `#B9CDD3`.

## Tipografi dan kontrol

Gunakan **DM Sans** dengan cadangan **Segoe UI** dan sans-serif sistem. Ukuran dasar 16 px. Judul kedua ruang kerja memakai `clamp(2rem, 3.7vw, 3.15rem)`. Judul bagian berada di kisaran 20–25 px. Label dan tombol memakai 14 px dengan bobot yang cukup tegas. Gunakan angka berlebar tetap untuk waktu video, waktu animasi, dan jumlah pemain agar angka di sebelahnya tetap pada tempatnya.

Tulis tindakan dengan kata kerja yang menjelaskan hasilnya, misalnya **Ambil dari waktu video**, **Gunakan taktik**, atau **Simpan catatan**. Gunakan tombol terisi lime untuk tindakan utama pada kelompoknya. Tindakan pendamping memakai permukaan senada dan garis tepi. Tampilkan alasan di dekat kontrol bila pengguna perlu memenuhi syarat, misalnya memilih fase terakhir sebelum menambahkan tembakan.

## Susunan halaman

### Dashboard dan laporan

Di dashboard, tempatkan unggahan video dan riwayat analisis dalam satu panel sesudah judul halaman. Setiap rekaman menampilkan nama, waktu, dan status tertulis. Di laporan, pasangkan video dengan radar pada waktu yang sama. Letakkan pemilih sumber video, kontrol frame, dan legenda di dekat pasangan tersebut. Baru setelah itu tampilkan penguasaan bola, peta taktik, dan uraian pertandingan.

Saat posisi lapangan belum bisa dikalibrasi, tampilkan posisi relatif kamera dan keterangannya. Ketika data penguasaan kurang, sampaikan kondisi itu dalam teks. Untuk heatmap kedua tim, gunakan skala kepadatan yang sama agar warna dapat dibandingkan.

### Studio taktik

**Papan, rangkaian permainan, dan catatan pelatih berada dalam satu bingkai navy.** Gunakan satu garis luar dengan radius 16 px dan garis pemisah dalam setebal 1 px. Pertahankan permukaan ini saat pengguna berpindah antara **Papan taktik**, **Latihan offside**, dan **Kuis pelatih**.

- **Papan.** Tempatkan judul taktik dan tombol **Pilih taktik** di atas lapangan. Urutkan legenda, pemutaran, waktu, dan petunjuk alat langsung di bawahnya. Mode aktif ditandai dengan teks lime dan garis bawah.
- **Tim & formasi.** Setiap tim memakai satu baris berisi miniatur posisi awal, nama tim, jumlah pemain, pilihan formasi, dan tombol tambah. Miniatur ikut berubah saat susunan pemain disunting. Letakkan alat Geser, Lari, Umpan, dan Bola dalam satu kelompok.
- **Pilihan taktik.** Kelompokkan pola menjadi **Menyerang** dan **Bertahan**. Saat pola dipilih, tampilkan diagram fase pertama, formasi, jumlah fase, dan penjelasan gerakannya. **Gunakan taktik** membuka salinan yang bisa diedit. **Buat taktik sendiri** membuka dua tim dengan satu fase kosong.
- **Rangkaian dan catatan.** Label fase menyebut isinya, misalnya “Fase 2 · Ke Biru 9”. Tampilkan gerakan fase terpilih bersama pengaturan tembakan dan intersep. Tempatkan catatan dan ekspor bahan latihan di bagian bawah meja kerja.
- **Latihan dan kuis.** Gunakan ruang panel tim untuk kontrol skenario atau pertanyaan kuis. Sertakan alasan keputusan di dekat hasil. Posisi saat bola dilepas tetap menjadi acuan ketika pengguna memutar ulang momen tersebut.

## Bahasa visual lapangan

| Unsur | Analisis rekaman | Studio taktik |
|---|---|---|
| Lapangan | Rumput hijau tua `#0B5138` dengan marka gading pada peta terkalibrasi. | Strip rumput `#146746` dan `#18734E`. Garis tepi, garis tengah, lingkaran, dan kotak penalti tetap terlihat di bawah jalur gerakan. |
| Pemain | Tim 1 merah `#FF615D`, Tim 2 biru `#549DFF`, bola putih, wasit utama kuning. | Tim serang biru `#80CBFF`, tim bertahan koral `#FF9784`, kiper kuning muda. Setiap pemain memakai nomor dan pilihan aktif diberi cincin lime. |
| Gerakan dan panduan | Beri legenda pada peta sesuai data yang sedang ditampilkan. | Panah lime utuh menunjukkan lari. Panah gading putus-putus menunjukkan umpan. Tembakan memakai panah kuning muda. Beri label pada garis bola dan lawan kedua terakhir. |

Pertahankan legenda di masing-masing tampilan karena arti warna tim berbeda antara laporan rekaman dan papan latihan. Untuk menggambar marka, gunakan geometri bersama di [pitch-markings.js](../frontend/src/pitch-markings.js).

## Layar kecil, keyboard, dan cetak

- Lebar konten analisis maksimal 1200 px dan studio 1320 px. Pada lebar studio mulai 900 px, papan dan panel tim berdampingan. Di bawahnya, pengaturan turun ke bawah papan agar ruang menggambar tetap cukup lebar.
- Pada ponsel, pindahkan penggeser waktu ke baris kedua. Sediakan tinggi tombol dan pemilih minimal 44 px. Jaga rasio lapangan saat lebarnya berubah agar nomor pemain, jalur, dan titik sentuh tetap selaras.
- Sediakan pilihan pemain melalui daftar serta tombol panah sebagai alternatif seret. Tampilkan garis fokus yang terlihat pada kedua tema. Bedakan pilihan, status pekerjaan, dan keputusan offside melalui teks serta bentuk selain warna.
- Untuk PNG, ekspor diagram pada momen yang terlihat. Untuk kartu cetak, gunakan latar putih, teks hitam, diagram, fase atau skenario terpilih, serta catatan pelatih. Sembunyikan navigasi dan kontrol penyuntingan dari hasil cetak.

## Acuan implementasi

| Bila mengubah | Periksa berkas |
|---|---|
| Palet dasar, tipografi, navigasi, atau dashboard | [style.css](../frontend/public/style.css) dan [main.jsx](../frontend/src/main.jsx) |
| Komposisi laporan dan legenda analisis | [tactics.css](../frontend/public/tactics.css) dan [Report.jsx](../frontend/src/Report.jsx) |
| Meja kerja, dialog, ukuran layar, atau kartu cetak | [studio.css](../frontend/public/studio.css) dan [Studio.jsx](../frontend/src/Studio.jsx) |
| Penanda pemain, panah, atau miniatur formasi | [studio-pitch.js](../frontend/src/studio-pitch.js) |
