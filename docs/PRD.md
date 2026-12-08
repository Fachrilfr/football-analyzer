# Garis Main — Dokumen kebutuhan produk

**Cakupan:** aplikasi web lokal untuk analisis pertandingan dan perencanaan taktik sepak bola.  
**Tanggal acuan:** 3 Desember 2026. Dokumen ini mendeskripsikan versi proyek yang tersedia pada tanggal tersebut.

## Masalah dan tujuan

Ketika pelatih ingin membahas satu umpan, persentase penguasaan bola saja belum menjawab siapa yang bergerak, di mana ruang terbuka, dan kapan kejadian itu berlangsung. Garis Main membantu pelatih menemukan momen tersebut dalam rekaman, memeriksa posisi pemain, lalu menyusun contoh gerakan untuk sesi latihan.

Produk memiliki dua alur. **Analisis pertandingan** berangkat dari video dan menghasilkan perkiraan berdasarkan pengamatan. **Studio taktik** berangkat dari formasi dan gerakan pilihan pengguna. Pelatih dapat langsung menggunakan studio setelah masuk, termasuk saat belum memiliki rekaman.

## Pengguna dan hasil yang dibutuhkan

| Pengguna | Pekerjaan yang ingin diselesaikan | Hasil yang dapat digunakan |
|---|---|---|
| Pelatih | Menyiapkan latihan untuk memperbaiki pergerakan tim | Rangkaian fase yang bisa diputar dan kartu latihan yang bisa dicetak |
| Analis pertandingan | Memeriksa dasar sebuah kesimpulan taktis | Momen video, posisi pada radar, peta taktik, dan data pelacakan |
| Pemain atau peserta latihan | Memahami kapan pergerakan penerima memicu offside | Perbandingan posisi saat bola dilepas, keputusan pada skenario, dan penjelasannya |

## Alur utama

1. **Meninjau pertandingan.** Pengguna masuk, mengunggah rekaman, melihat progres dari riwayat, lalu membuka laporan. Dari kejadian umpan yang terdeteksi, pengguna dapat kembali ke momen video dan memeriksa radar per frame.
2. **Menyiapkan latihan.** Pelatih membuka Studio taktik, memilih pola menyerang atau bertahan, melihat pratinjau, lalu menerapkan dan mengubah salinannya. Pelatih juga dapat memulai dengan dua tim dan satu fase kosong. Hasilnya dapat disimpan, dibagikan sebagai diagram, atau dicetak bersama catatan.
3. **Mengajarkan offside.** Pelatih membuka skenario, menggeser pemain atau mengubah keterlibatan penerima, lalu memutar umpan. Peserta dapat mengerjakan kuis lima situasi dan membaca alasan di balik setiap jawaban.

## Kebutuhan analisis pertandingan

| Area | Perilaku yang dibutuhkan |
|---|---|
| Akun dan riwayat | Pengguna dapat mendaftar, masuk, keluar, dan membuka pertandingan miliknya. Pembatasan kepemilikan berlaku juga untuk URL laporan, video, dan CSV. |
| Unggahan dan antrean | Terima MP4, MOV, AVI, MKV, M4V, dan WebM hingga 512 MB. Tampilkan status menunggu, progres pemrosesan, hasil selesai, pembatalan, atau alasan kegagalan. Server lokal memproses satu pekerjaan pada satu waktu. |
| Tinjauan video | Tampilkan video asli atau video dengan deteksi berdampingan dengan radar 2D. Kontrol waktu dan langkah per frame harus merujuk ke momen yang sama. Pengguna dapat mengambil snapshot untuk membahas posisi pemain. |
| Analisis ruang dan bola | Sajikan estimasi penguasaan beserta cakupan pengamatan, heatmap kedua tim pada skala yang sama, jaringan umpan, posisi rata-rata, wilayah terdekat pemain, peta tekanan, dan ringkasan transisi. |
| Laporan dan penelusuran | Ringkas temuan per tim. Jawaban tentang pertandingan menggunakan data cuplikan dan menyediakan akses ke momen umpan jika tersedia. Jika pengamatan kurang, jelaskan keterbatasannya. |
| Pengelolaan hasil | Sediakan unduhan CSV. Sebelum menghapus pertandingan, tampilkan konfirmasi yang menjelaskan bahwa rekaman, laporan, dan data pelacakannya akan ikut terhapus. |

## Kebutuhan Studio taktik

Papan memakai lapangan hijau bergaris terang. Panel tim menampilkan jumlah pemain, formasi, dan miniatur posisi awal. Di desktop, pengaturan berada di samping lapangan. Di layar sempit, panel tersusun vertikal. Papan, rangkaian, dan catatan memakai satu permukaan navy dengan garis pemisah agar tetap terbaca sebagai satu area kerja.

| Area | Perilaku yang dibutuhkan |
|---|---|
| Formasi dan pemain | Kedua tim dapat memilih 4-3-3, 4-4-2, 4-2-3-1, 3-5-2, 5-3-2, atau 3-4-3. Pengguna dapat menambah atau mengeluarkan pemain hingga batas 11 per tim, menggeser posisi, dan menempatkan bola pada pemain atau di lapangan. |
| Pilihan taktik | Tampilkan kategori, diagram awal, keterangan pola, formasi, dan jumlah fase. Menerapkan pola menghasilkan salinan yang dapat diedit. Beri kesempatan membatalkan penggantian papan yang memiliki perubahan belum tersimpan. |
| Rangkaian fase | Satu fase dapat berisi beberapa lari bersamaan dan satu aksi bola. Posisi akhir dan penguasaan bola diteruskan ke fase berikutnya. Tembakan dapat diarahkan ke bagian gawang pada fase terakhir. |
| Pemutaran | Sediakan putar, jeda, kembali ke awal, penggeser waktu, dan pilihan laju. Jika simulasi intersep aktif, hentikan rangkaian saat lawan menjangkau lintasan umpan dalam radius model 1,5 m dan tampilkan pemain yang memotong bola. |
| Penyuntingan | Pengguna dapat menghapus satu aksi, satu fase, seluruh gerakan sambil mempertahankan formasi, atau mengosongkan papan. Taktik yang telah disimpan di pustaka tetap dapat dibuka. |
| Pustaka dan bahan latihan | Simpan taktik bernama dan catatan pelatih di browser untuk akun aktif. Ekspor dan impor JSON memindahkan taktik antarperangkat. Ekspor PNG mengambil momen yang terlihat. Kartu cetak memuat diagram, rangkaian atau skenario, serta catatan pelatih. |
| Latihan dan kuis | Sediakan lima situasi offside, pilihan keterlibatan penerima, dan garis panduan yang bisa disembunyikan. Kuis mencatat satu jawaban per situasi, memberi penjelasan, dan menampilkan skor akhir. Berpindah mode mempertahankan susunan papan kerja. |

### Pola siap pakai

| Menyerang | Bertahan |
|---|---|
| Kombinasi sayap kiri | Blok rendah |
| Umpan satu-dua | Blok menengah |
| Alih sisi serangan | Pressing tinggi |
| Serangan balik cepat | Jebakan di sayap |

## Data dan batas interpretasi

- **Data pertandingan** tersimpan di server lokal. Akun, riwayat, dan kepemilikan pertandingan dikelola melalui SQLite. Video dan hasil pelacakan disimpan sebagai berkas privat. Server perlu berjalan selama pemrosesan.
- **Data latihan** tersimpan di browser. Membuka akun yang sama pada perangkat lain memerlukan impor JSON untuk memulihkan taktik yang telah diekspor. Catatan pelatih disimpan terpisah dari berkas taktik.
- **Keandalan pengamatan** dipengaruhi sudut kamera, keterlihatan bola, dan pemain yang saling menutupi. Saat kalibrasi gagal, radar memakai koordinat relatif kamera. Peta zona hanya memakai frame yang berhasil dipetakan ke lapangan.
- **Model offside** memakai posisi sederhana saat bola dilepas dan keterlibatan pemain untuk tujuan pengajaran. Keputusan pertandingan resmi berada pada perangkat pertandingan. [Acuan Law 11 IFAB](https://www.theifab.com/laws/latest/offside/)

## Kriteria penerimaan

| Skenario uji | Hasil yang diharapkan |
|---|---|
| Dua akun mencoba membuka pertandingan yang sama dari URL langsung | Hanya pemilik dapat membuka laporan dan mengunduh artefaknya. |
| Unggah klip valid, lalu tinjau hasilnya | Status berakhir di Selesai. Video dapat diputar, langkah frame mengubah momen tinjauan, dan CSV dapat diunduh. |
| Buka laporan dengan pengamatan bola atau kalibrasi yang kurang | Laporan menjelaskan data yang kurang dan membedakan posisi relatif kamera dari posisi lapangan. |
| Buka Pressing tinggi, lalu putar dengan intersep aktif | Umpan pertama mencapai bek. Pada fase kedua, Merah 6 memotong umpan dan pemutaran berhenti pada intersep. |
| Edit satu pola, simpan dengan nama baru, lalu buka pola bawaan kembali | Salinan pribadi memuat perubahan. Pola bawaan tetap membuka susunan semula. |
| Ekspor taktik dan impor pada browser lain | Formasi, posisi pemain, bola, dan urutan fase dipulihkan. File yang tidak valid menghasilkan pesan kesalahan dan papan aktif tetap tersedia. |
| Pindah dari papan ke kuis lalu kembali setelah menjawab lima situasi | Kuis menampilkan skor dari lima jawaban dan papan menampilkan kembali taktik yang sedang dikerjakan. |
| Cetak latihan setelah memilih fase dan mengisi catatan | Pratinjau cetak memuat diagram fase yang dipilih, rangkaian, dan isi catatan yang terlihat di editor. |
