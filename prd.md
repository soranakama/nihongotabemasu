# PRD & Blueprint Sistem: Nihongo Tabemasu (日本語食べます)

> **Status Dokumen:** Menunggu Persetujuan Final (`OKE TERAPKAN`)  
> **Disusun oleh:** ZettBOT v4.1 (Universal Product Architect & Lead Engineering Mentor)  
> **Target Platform:** Google Apps Script (Web App) + Google Sheets (Database)

---

# ZONA ATAS: SPESIFIKASI KEBUTUHAN PRODUK (BLUEPRINT AWAL)

## 1. Nama Projek & Problem Statement

- **Nama Aplikasi:** **Nihongo Tabemasu (日本語食べます)**
- **Filosofi Produk (*Anti-Ego Learning*):**
  Pembelajar bahasa Jepang sering mengalami dua jebakan utama: (1) *burnout* karena memaksa hafalan ratusan kartu sekaligus tanpa batas, dan (2) *ilusi kompetensi* ("merasa sudah hafal") akibat selalu terbantu *furigana* yang tampil sejak awal.
- **Solusi Sistem:**
  Mengubah rutinitas belajar bahasa Jepang menjadi **3 porsi makan harian berurutan** (*Asagohan*, *Hirugohan*, *Bangohan*) yang saling mengunci (*Daily Gating*) dan ter-reset otomatis setiap pergantian hari pukul **00:00 JST (`Asia/Tokyo`)**. Setiap kartu belajar **wajib menampilkan Kanji murni tanpa Furigana** pada tampilan awal, dipadukan dengan algoritma *Spaced Repetition System* (SRS) jujur serta fitur audio pelafalan Jepang otomatis yang baru aktif setelah jawaban dibuka.

---

## 2. Peran Pengguna & Mekanisme Akses (Multi-User)

Aplikasi dirancang untuk **banyak pengguna** dengan penyimpanan progres belajar, *XP*, dan *Streak* yang terpisah secara aman per akun.

| Peran | Hak Akses & Kemampuan |
| :--- | :--- |
| **Learner (Pembelajar)** | Masuk ke aplikasi, mengatur filter fokus Level JLPT (`Semua` / `N5`–`N1`), melihat Dashboard Meja Makan, mengerjakan *Asagohan*, *Hirugohan*, dan *Bangohan*, mendengarkan audio pelafalan setelah kartu dibuka, dan memantau statistik *Streak*, *XP*, serta jumlah kartu *Mastered*. |
| **Admin (Pengelola Materi)** | Memiliki seluruh fitur **Learner**, ditambah akses ke menu **Dapur Materi (Manajemen Bank Soal)** untuk mencari, menyaring, menambah satuan, mengubah, menghapus, serta melakukan *Bulk Import* (CSV/teks) pada tab `Kotoba` dan `Bunpou`, serta melihat ringkasan pengguna terdaftar. |

### Mekanisme Autentikasi (Solusi Batasan Google Apps Script)
Web App di-deploy dengan konfigurasi **`Execute as: Me`** dan **`Who has access: Anyone`** agar pengguna tidak perlu diberi akses langsung ke file Google Sheets utama:
1. **Lapis 1 — Auto-Deteksi Akun Google:** Saat aplikasi dibuka, backend mengecek `Session.getActiveUser().getEmail()`. Jika pengguna berada dalam satu domain Google Workspace yang sama dan email terbaca valid, sistem otomatis mengenali akun (dan mendaftarkannya otomatis sebagai `Learner` jika belum ada, kecuali email pemilik spreadsheet yang otomatis menjadi `Admin`).
2. **Lapis 2 — Cadangan Login Email & PIN (Untuk Akun `@gmail.com`):** Jika `Session.getActiveUser().getEmail()` kosong karena pembatasan privasi Gmail pribadi, antarmuka menampilkan **Gerbang Masuk (*Noren Gate*)** berisi form **Masuk** (Email + PIN 6 digit) dan **Daftar Akun Baru** (Nama, Email, PIN 6 digit). PIN disimpan dalam bentuk *hash* SHA-256 + *salt* (via `ScriptProperties`), tidak pernah disimpan sebagai teks polos.
3. **Sesi Klien:** Setelah login berhasil, token sesi sementara disimpan di `sessionStorage` browser (dan divalidasi ulang di backend pada setiap pemanggilan fungsi sensitif).

---

## 3. Arsitektur & Lingkungan Kerja

- **Pola Arsitektur:** **Modular** (direkomendasikan untuk aplikasi multi-pengguna dengan 3 modul belajar, mesin SRS, dan manajemen Bank Materi Admin).
- **Struktur Berkas Google Apps Script:**
  - `code.gs` — *Entry point* `doGet()`, helper `include()` template HTML, router API klien, dan fungsi ringkasan Dashboard Meja Makan.
  - `setup.gs` — Inisialisasi & **Safe Migration** idempoten (membuat 5 tab sheet tanpa menghapus data eksisting, sinkronisasi kolom baru di paling kanan, serta mengisi sampel data awal N5/N4 bersyarat hanya jika sheet masih kosong).
  - `auth.gs` — Deteksi akun Google Workspace, registrasi/login Email + PIN (*hashed*), validasi token sesi, dan manajemen peran (`Admin`/`Learner`) serta preferensi Level JLPT.
  - `srs.gs` — Mesin antrean harian *Asagohan*, *Hirugohan*, dan *Bangohan*, kalkulasi interval SRS (+1/+3/+7/+14/+30 hari), validasi *Daily Gating*, kalkulasi *Streak* & *XP* berbasis waktu `Asia/Tokyo` (JST).
  - `material.gs` — CRUD *Backend* untuk Bank Materi `Kotoba` & `Bunpou` dengan **Search, Filter & Pagination murni di backend**, generator ID sekuensial anti-tabrakan (`LockService`), serta parser *Bulk Import* CSV/teks.
  - `index.html` — Struktur halaman utama responsif (*Mobile & Desktop*) dengan navigasi pintar (*top bar* + *bottom nav* mobile / *overflow menu*).
  - `css.html` — Sistem desain **Washi & Bento Kayu Hangat (Anti-AI Aesthetic)**, grid responsif 2–3 kolom, *fluid table typography*, dan *micro-interactions*.
  - `js.html` — Pengendali state frontend, **Client-Side In-Memory Caching + Optimistic UI**, *Safe Preview Mode* (aman dari `ReferenceError` di luar iframe GAS), *Web Speech API* (`ja-JP`), dan *Toast/Modal* kustom (bebas `alert`/`confirm`).

- **Standar Rekayasa Wajib:**
  - Semua operasi baca spreadsheet memakai `getDisplayValues()` (kebal distorsi timezone).
  - Semua operasi tulis spreadsheet diakhiri `SpreadsheetApp.flush()`.
  - Semua operasi mutasi & penomoran ID dilindungi `LockService.getScriptLock()`.
  - Semua pembacaan kolom menggunakan **Index-Based Mapping** (`const COL_...`), bukan nama string header.
  - Semua pencatatan tanggal harian menggunakan `Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd')` dan stempel waktu `'yyyy-MM-dd HH:mm:ss'`.

---

## 4. Alur Kerja Aplikasi (User Flow Lengkap)

### 4.1 Diagram Alur Utama (Dari Buka Aplikasi Hingga Bangohan Selesai)

```mermaid
flowchart TD
    Start(["Buka Web App Nihongo Tabemasu"]) --> AuthCheck{"Auto-deteksi Email Google<br/>berhasil?"}
    AuthCheck -- "Ya (Google Workspace)" --> LoadDash["Muat Dashboard 'Meja Makan'<br/>(Cek Tanggal JST & DailyLog)"]
    AuthCheck -- "Tidak (Gmail Pribadi)" --> LoginGate["Tampil Gerbang Noren<br/>(Login / Daftar Email + PIN)"]
    LoginGate --> AuthValid{"Kredensial Valid?"}
    AuthValid -- "Tidak" --> LoginErr["Tampil Toast Error<br/>& Aktifkan Tombol Lagi"] --> LoginGate
    AuthValid -- "Ya" --> LoadDash

    LoadDash --> CheckReset{"Ada Log Tanggal<br/>Hari Ini (JST)?"}
    CheckReset -- "Belum" --> InitToday["Buat Baris DailyLog Hari Ini<br/>Cek Streak Kemarin:<br/>Bangohan Kemarin = TRUE -> Lanjut<br/>Lainnya -> Reset Streak = 0"]
    CheckReset -- "Sudah" --> ShowTable["Tampilkan Status 3 Porsi:<br/>1. Asagohan (Tersedia/Selesai)<br/>2. Hirugohan (Terkunci/Tersedia/Selesai)<br/>3. Bangohan (Terkunci/Tersedia/Selesai)"]
    InitToday --> ShowTable

    ShowTable --> PickMenu{"Pilih Aksi Pengguna"}

    %% TAHAP 1: ASAGOHAN
    PickMenu -- "Klik Asagohan<br/>(Kosakata)" --> LoadAsa["Ambil Antrean Kotoba:<br/>Jatuh Tempo (NextReview <= Hari Ini)<br/>+ Maks 10 Kartu New (sesuai Filter JLPT)"]
    LoadAsa --> AsaEmpty{"Antrean Kosong?<br/>(Zero Due & 0 New)"}
    AsaEmpty -- "Ya" --> AsaZero["Tampil Piring Bersih<br/>Klik Konfirmasi Selesai / Pemanasan"] --> DoneAsa
    AsaEmpty -- "Tidak" --> AsaFront["Tampil Kartu Depan:<br/>KANJI MURNI (Tanpa Furigana)"]
    AsaFront --> AsaFlip["Klik 'Buka Jawaban'<br/>Tampil Hiragana + Arti + Contoh<br/>+ Tombol Audio Jepang"]
    AsaFlip --> AsaJudge{"Penilaian Jujur"}
    AsaJudge -- "Lupa / Susah" --> AsaFail["SRS_Stage -> 1<br/>NextReview -> Hari Ini<br/>Masuk Ulang ke Akhir Antrean"] --> AsaFront
    AsaJudge -- "Ingat / Mantap" --> AsaPass["SRS_Stage + 1<br/>Jadwal +1/+3/+7/+14/+30 hari<br/>Stage 5 -> Status Mastered"] --> AsaMore{"Masih Ada Kartu<br/>di Antrean?"}
    AsaMore -- "Ya" --> AsaFront
    AsaMore -- "Tidak" --> DoneAsa["Simpan AsagohanDone = TRUE<br/>Tambah XP (+50) -> Flush<br/>BUKA KUNCI HIRUGOHAN"] --> ShowTable

    %% TAHAP 2: HIRUGOHAN
    PickMenu -- "Klik Hirugohan<br/>(Bunpou)" --> GateHiru{"AsagohanDone<br/>= TRUE?"}
    GateHiru -- "Tidak" --> ToastLock1["Toast: Selesaikan Asagohan Dulu!"] --> ShowTable
    GateHiru -- "Ya" --> LoadHiru["Ambil Antrean Bunpou:<br/>Jatuh Tempo + Maks 5 Pola New<br/>(sesuai Filter JLPT)"]
    LoadHiru --> HiruEmpty{"Antrean Kosong?"}
    HiruEmpty -- "Ya" --> HiruZero["Tampil Piring Bersih<br/>Konfirmasi Selesai"] --> DoneHiru
    HiruEmpty -- "Tidak" --> HiruFront["Tampil Pola Tata Bahasa<br/>& Kalimat Konteks (Tanpa Furigana)"]
    HiruFront --> HiruFlip["Klik 'Buka Penjelasan'<br/>Tampil Penjelasan + Contoh 1 & 2<br/>+ Tombol Audio"]
    HiruFlip --> HiruJudge{"Penilaian Jujur"}
    HiruJudge -- "Lupa / Susah" --> HiruFail["SRS_Stage -> 1<br/>NextReview -> Hari Ini<br/>Masuk Ulang Antrean"] --> HiruFront
    HiruJudge -- "Ingat / Mantap" --> HiruPass["SRS_Stage + 1<br/>Update NextReview & Status"] --> HiruMore{"Masih Ada Pola<br/>di Antrean?"}
    HiruMore -- "Ya" --> HiruFront
    HiruMore -- "Tidak" --> DoneHiru["Simpan HirugohanDone = TRUE<br/>Tambah XP (+75) -> Flush<br/>BUKA KUNCI BANGOHAN"] --> ShowTable

    %% TAHAP 3: BANGOHAN
    PickMenu -- "Klik Bangohan<br/>(Boss Battle)" --> GateBan{"HirugohanDone<br/>= TRUE?"}
    GateBan -- "Tidak" --> ToastLock2["Toast: Selesaikan Hirugohan Dulu!"] --> ShowTable
    GateBan -- "Ya" --> LoadBan["Susun 10-15 Soal Campuran:<br/>Materi Hari Ini + Kartu SRS Stage 1-2<br/>(Mode Flashcard Jujur + Pilihan Ganda)"]
    LoadBan --> BanQuiz["Kerjakan Soal 1 per 1<br/>(Tampilan Awal Tanpa Furigana)"]
    BanQuiz --> CalcScore{"Skor >= 80%?"}
    CalcScore -- "Tidak (< 80%)" --> Remed["Masuk Ronde Remediasi:<br/>WAJIB Ulang Soal yang Salah Saja<br/>(Update SRS_Stage soal salah -> 1)"] --> BanQuiz
    CalcScore -- "Ya (>= 80%)" --> DoneBan["Simpan BangohanDone = TRUE<br/>Streak + 1 & Tambah XP (+120)<br/>Simpan & Flush ke DailyLog"] --> Victory["Layar Perayaan 'Gochisousama!'<br/>(Ringkasan Skor, XP, Streak)"] --> ShowTable

    %% ADMIN MENU
    PickMenu -- "Menu Dapur Materi<br/>(Khusus Admin)" --> AdminPanel["Cari / Filter / Paginasi Backend<br/>Tambah Satuan atau Bulk Import CSV"] --> ShowTable
```

### 4.2 Alur Input & Manajemen Materi (Admin)
1. **Input Satuan (Kotoba / Bunpou):**
   - Admin membuka tab **Dapur Materi** → memilih sub-tab `Kotoba` atau `Bunpou` → klik **Tambah Kartu**.
   - Form otomatis mengisi field `ID` dengan nomor sekuensial rekomendasi dari backend (`KTB-202612-001` / `BNP-202612-001`).
   - Admin mengisi kolom wajib → klik **Simpan** → tombol dinonaktifkan sementara + spinner → backend mengunci dengan `LockService`, memvalidasi ulang ID agar tidak bentrok, menyimpan ke sheet + `SpreadsheetApp.flush()`, lalu frontend memperbarui tampilan secara *Optimistic UI* & meng-invalidate cache terkait.
2. **Bulk Import (Input Massal Teks / CSV):**
   - Admin membuka sub-tab **Import Massal**, memilih jenis target (`Kotoba` atau `Bunpou`), lalu menempelkan data teks/CSV atau mengunggah file `.csv` (pemisah koma `,` atau pipa `|`).
   - Klik **Pratinjau & Validasi**: Frontend memparsing setiap baris, menandai baris valid (hijau) vs baris error/duplikat (merah) lengkap dengan alasan nomor barisnya.
   - Admin klik **Import Baris Valid**: Backend menerima array primitif bersih, membangkitkan ID berurutan otomatis dalam satu blok `LockService`, menulis seluruh baris sekaligus (`setValues` batch agar cepat dan hemat kuota GAS), lalu `SpreadsheetApp.flush()`.
   - Kartu baru otomatis berstatus awal **`SRS_Stage = 0`** dan **`Status = New`** bagi setiap pengguna yang belum pernah mempelajarinya.

---

## 5. Desain Basis Data (Google Sheets)

> **Catatan Standar Arsitektur ZettBOT:**
> 1. **Tanpa Underscore (`_`) pada Nama Tab Sheet:** Tab `Daily_Log` dibakukan menjadi **`DailyLog`**, dan seluruh tab menggunakan format PascalCase (`Users`, `Kotoba`, `Bunpou`, `UserProgress`, `DailyLog`).
> 2. **Normalisasi Multi-User:** Karena aplikasi dipakai banyak pengguna dengan progres masing-masing, kolom `SRS_Stage`, `Next_Review`, dan `Status` dipisahkan ke tab **`UserProgress`** agar progres antar pengguna tidak saling menimpa. Tab `Kotoba` dan `Bunpou` berfungsi sebagai **Master Bank Materi** yang bersih (dengan nilai default konseptual `SRS_Stage = 0` dan `Status = New` untuk pengguna yang belum memiliki entri di `UserProgress`).
> 3. **Index-Based Mapping:** Seluruh pembacaan data di backend wajib memakai konstanta indeks 0-based (`COL_...`), kebal terhadap perubahan teks judul kolom.

### Relasi Antar Tab (Entity Relationship)

```mermaid
erDiagram
    Users ||--o{ UserProgress : "memiliki progres"
    Users ||--o{ DailyLog : "mencatat harian"
    Kotoba ||--o{ UserProgress : "ItemType = Kotoba"
    Bunpou ||--o{ UserProgress : "ItemType = Bunpou"
```

### 5.1 Tab `Users` (Daftar Pengguna & Preferensi)

| Indeks | Kolom | Nama Header | Tipe Data | Keterangan & Contoh Isi |
| :---: | :---: | :--- | :--- | :--- |
| `0` | A | `UserID` | String (PK) | ID unik otomatis: `USR-202612-001` |
| `1` | B | `UserEmail` | String (Unique) | Email huruf kecil: `budi@gmail.com` |
| `2` | C | `DisplayName` | String | Nama tampilan: `Budi Santoso` |
| `3` | D | `PinHash` | String | SHA-256 hash PIN 6 digit (kosong jika murni Workspace) |
| `4` | E | `Role` | Enum String | `Admin` / `Learner` |
| `5` | F | `TargetLevel` | Enum String | `ALL` / `N5` / `N4` / `N3` / `N2` / `N1` |
| `6` | G | `CreatedAt` | String (JST) | `2026-12-08 19:30:00` |

### 5.2 Tab `Kotoba` (Master Bank Kosakata)

| Indeks | Kolom | Nama Header | Tipe Data | Keterangan & Contoh Isi |
| :---: | :---: | :--- | :--- | :--- |
| `0` | A | `ID` | String (PK) | ID unik otomatis: `KTB-202612-001` |
| `1` | B | `Kanji` | String | Tampilan depan (tanpa furigana): `食べる` |
| `2` | C | `Hiragana` | String | Bacaan (muncul setelah dibuka): `たべる` |
| `3` | D | `Arti` | String | Makna bahasa Indonesia: `Makan` |
| `4` | E | `ContohKalimat` | String | Contoh konteks: `毎朝パンを食べます。 (Setiap pagi makan roti.)` |
| `5` | F | `Level` | Enum String | `N5` / `N4` / `N3` / `N2` / `N1` |
| `6` | G | `DefaultStage` | Number | Default awal `0` (referensi kartu baru) |
| `7` | H | `DefaultStatus` | Enum String | Default awal `New` |
| `8` | I | `CreatedAt` | String (JST) | `2026-12-08 19:30:00` |

### 5.3 Tab `Bunpou` (Master Bank Tata Bahasa)

| Indeks | Kolom | Nama Header | Tipe Data | Keterangan & Contoh Isi |
| :---: | :---: | :--- | :--- | :--- |
| `0` | A | `ID` | String (PK) | ID unik otomatis: `BNP-202612-001` |
| `1` | B | `PolaKalimat` | String | Pola utama: `〜てもいいです` |
| `2` | C | `Penjelasan` | String | Nuansa & rumus sambung: `Menyatakan izin ("Boleh melakukan..."). Kata kerja bentuk-Te + もいいです.` |
| `3` | D | `Contoh1` | String | Contoh kalimat 1: `ここで写真を撮ってもいいですか。 (Bolehkah mengambil foto di sini?)` |
| `4` | E | `Contoh2` | String | Contoh kalimat 2: `辞書を使ってもいいです。 (Boleh menggunakan kamus.)` |
| `5` | F | `Level` | Enum String | `N5` / `N4` / `N3` / `N2` / `N1` |
| `6` | G | `DefaultStage` | Number | Default awal `0` |
| `7` | H | `DefaultStatus` | Enum String | Default awal `New` |
| `8` | I | `CreatedAt` | String (JST) | `2026-12-08 19:30:00` |

### 5.4 Tab `UserProgress` (Status SRS Per Pengguna)

| Indeks | Kolom | Nama Header | Tipe Data | Keterangan & Contoh Isi |
| :---: | :---: | :--- | :--- | :--- |
| `0` | A | `ProgressID` | String (PK) | ID unik otomatis: `PRG-202612-001` |
| `1` | B | `UserEmail` | String (FK) | Mengacu ke `Users.UserEmail`: `budi@gmail.com` |
| `2` | C | `ItemType` | Enum String | `Kotoba` atau `Bunpou` |
| `3` | D | `ItemID` | String (FK) | `KTB-202612-001` atau `BNP-202612-001` |
| `4` | E | `SRSStage` | Number (0–5) | `0` (New), `1`–`4` (Learning), `5` (Mastered) |
| `5` | F | `NextReview` | String (Date) | Format `yyyy-MM-dd` (JST): `2026-12-11` |
| `6` | G | `Status` | Enum String | `New` / `Learning` / `Mastered` |
| `7` | H | `LastStudied` | String (Date) | Tanggal terakhir dipelajari (JST): `2026-12-08` (dipakai untuk menyaring "materi hari ini" di Bangohan) |
| `8` | I | `UpdatedAt` | String (JST) | `2026-12-08 20:10:00` |

### 5.5 Tab `DailyLog` (Tracking & Gating Harian Per Pengguna)

| Indeks | Kolom | Nama Header | Tipe Data | Keterangan & Contoh Isi |
| :---: | :---: | :--- | :--- | :--- |
| `0` | A | `LogID` | String (PK) | ID unik otomatis: `LOG-20261208-001` |
| `1` | B | `Tanggal` | String (Date) | Format `yyyy-MM-dd` (JST): `2026-12-08` |
| `2` | C | `UserEmail` | String (FK) | `budi@gmail.com` |
| `3` | D | `AsagohanDone` | Boolean | `TRUE` / `FALSE` |
| `4` | E | `HirugohanDone` | Boolean | `TRUE` / `FALSE` |
| `5` | F | `BangohanDone` | Boolean | `TRUE` / `FALSE` |
| `6` | G | `TotalXP` | Number | Akumulasi XP harian/kumulatif: `245` |
| `7` | H | `Streak` | Number | Jumlah hari beruntun menyelesaikan Bangohan: `4` |
| `8` | I | `UpdatedAt` | String (JST) | `2026-12-08 21:05:12` |

---

## 6. Aturan Validasi, Logika SRS & Matriks Edge-Case

### 6.1 Logika Algoritma SRS (Spaced Repetition System)

Saat pengguna membuka kartu (*Asagohan* / *Hirugohan*) dan menilai secara jujur:
1. **Tombol "Lupa / Susah":**
   - `SRSStage` diturunkan/diatur ke **`1`**.
   - `NextReview` diatur ke **Hari Ini (`yyyy-MM-dd` JST)**.
   - `Status` menjadi **`Learning`**.
   - Kartu **dimasukkan kembali ke bagian belakang antrean sesi aktif** hingga pengguna berhasil menjawab dengan tombol "Ingat / Mantap" di sesi yang sama.
2. **Tombol "Ingat / Mantap":**
   - Jika kartu baru saja gagal di sesi yang sama (*re-queued*), menjawab "Ingat" meloloskan kartu dari antrean sesi sambil mempertahankan `SRSStage = 1` dan menjadwalkan `NextReview = Hari Ini + 1 hari` (agar tidak langsung meloncat stage padahal baru saja lupa).
   - Jika dijawab "Ingat" pada percobaan pertama: `SRSStage` naik **+1** (maksimal `5`), dengan jadwal `NextReview` otomatis berbasis tanggal JST:
     - **Stage 1:** `Hari Ini + 1 hari` (`Status = Learning`)
     - **Stage 2:** `Hari Ini + 3 hari` (`Status = Learning`)
     - **Stage 3:** `Hari Ini + 7 hari` (`Status = Learning`)
     - **Stage 4:** `Hari Ini + 14 hari` (`Status = Learning`)
     - **Stage 5:** `Hari Ini + 30 hari` (**`Status` otomatis berubah menjadi `Mastered`**)

### 6.2 Aturan Porsi & Gating Harian (Zona Waktu JST / `Asia/Tokyo`)
- **Reset Otomatis:** Setiap hari berganti pada pukul **00:00:00 JST**, sistem mencari baris `DailyLog` dengan `Tanggal == HariIniJST` dan `UserEmail == PenggunaAktif`. Jika belum ada, porsi otomatis kembali terbuka dari tahap 1 (`Asagohan = Tersedia`, `Hirugohan = Terkunci`, `Bangohan = Terkunci`).
- **Tahap 1 — Asagohan (Kosakata):**
  - Antrean = Seluruh `Kotoba` jatuh tempo (`NextReview <= HariIniJST`, sesuai filter level jika dipilih) + maksimal **10 kartu `New`**.
  - Selesai → `AsagohanDone = TRUE`, **+50 XP**, membuka kunci **Hirugohan**.
- **Tahap 2 — Hirugohan (Bunpou):**
  - Syarat masuk (divalidasi di frontend **dan** backend): `AsagohanDone == TRUE`.
  - Antrean = Seluruh `Bunpou` jatuh tempo (`NextReview <= HariIniJST`) + maksimal **5 pola `New`** (porsi terukur agar pendalaman konteks tata bahasa tidak memicu *burnout*).
  - Selesai → `HirugohanDone = TRUE`, **+75 XP**, membuka kunci **Bangohan**.
- **Tahap 3 — Bangohan (Boss Battle Campuran):**
  - Syarat masuk (divalidasi di frontend **dan** backend): `HirugohanDone == TRUE`.
  - Susunan soal: **10–15 soal campuran** (prioritas: kartu yang dipelajari hari ini `LastStudied == HariIniJST` + kartu dengan `SRSStage` rendah `1`–`2`). Jika total kartu yang pernah dipelajari user < 10, sistem menggunakan seluruh kartu yang tersedia hari ini.
  - Format soal campuran: ~50% **Flashcard Jujur** (Kanji murni tanpa furigana → buka jawaban → nilai jujur) dan ~50% **Pilihan Ganda Konteks** (4 opsi dari bank materi level setara, tampilan soal tanpa furigana).
  - **Syarat Lulus:** Skor percobaan utama **minimal 80%**. Jika skor < 80%, pengguna **wajib masuk Ronde Remediasi** mengulang khusus soal-soal yang salah (dan kartu yang salah otomatis turun ke `SRSStage = 1`, `NextReview = HariIniJST`) sampai seluruh soal salah dijawab benar.
  - Selesai & Lulus → `BangohanDone = TRUE`, **+120 XP**, **`Streak = StreakKemarin + 1`**.

### 6.3 Matriks Validasi & Penanganan Edge-Case

| Skenario / Edge-Case | Perilaku & Penanganan Sistem |
| :--- | :--- |
| **1. Pengguna bolos 1 hari (atau hanya sampai Asagohan/Hirugohan, tidak menyelesaikan Bangohan)** | Saat membuka aplikasi di hari baru (JST), backend mengecek baris `DailyLog` tanggal **Kemarin (H-1 JST)**. Jika tidak ada baris kemarin **atau** `BangohanDone != TRUE`, maka **`Streak` direset ke `0`** (ketat sesuai filosofi *Anti-Ego Learning*). |
| **2. Stok kartu baru (`Status = New`) habis** | Sesi *Asagohan* / *Hirugohan* tetap berjalan normal dengan hanya memuat kartu jatuh tempo (`NextReview <= HariIniJST`). Sistem menampilkan info ringan: *"Semua materi baru di level ini sudah dipelajari — fokus review hari ini!"* |
| **3. Kartu baru habis DAN kartu jatuh tempo juga 0 (*Zero Due*)** | Agar pengguna tidak terkunci selamanya dari *Hirugohan*/*Bangohan*, antarmuka menampilkan layar **"Piring Bersih (Zero Due)"** dengan tombol **"Tandai Porsi Selesai"** (langsung membuka tahap berikutnya tanpa memaksa membuat kartu palsu) serta info jika ada level JLPT lain yang masih memiliki kartu baru. |
| **4. Pengguna baru hari pertama (belum punya data di `UserProgress`)** | Sistem tidak membuat ribuan baris kosong saat registrasi. Semua item di `Kotoba`/`Bunpou` yang belum tercatat di `UserProgress` untuk email tersebut otomatis diperlakukan sebagai `SRSStage = 0` (`New`), dan baris `UserProgress` baru dibuat saat kartu pertama kali dinilai. |
| **5. Skor Bangohan < 80%** | `BangohanDone` tetap `FALSE`. Pengguna langsung diarahkan ke **Ronde Remediasi** yang hanya berisi soal-soal salah. Soal yang salah otomatis diturunkan ke `SRSStage = 1`. Bangohan baru dinyatakan lulus dan menambah `Streak` setelah semua soal remediasi dijawab benar. |
| **6. Pergantian hari (lewat 00:00 JST) saat pengguna sedang di tengah sesi** | Setiap pengiriman hasil sesi membandingkan `sessionDate` dari frontend dengan `todayJST` di backend. Jika hari sudah berganti, backend memberi peringatan sopan agar pengguna me-refresh Meja Makan agar status *Daily Gating* tidak korup. |
| **7. Akses langsung tahap terkunci (manipulasi klien)** | Validasi *Daily Gating* dijalankan **di sisi backend (`srs.gs`)**, bukan hanya menonaktifkan tombol di UI. Pemanggilan API Hirugohan/Bangohan sebelum syarat terpenuhi akan ditolak dengan pesan error resmi. |
| **8. Bulk Import CSV/Teks ada baris rusak atau duplikat** | Parser memvalidasi jumlah kolom wajib (`Kanji`, `Hiragana`, `Arti`, `Level` untuk Kotoba; `PolaKalimat`, `Penjelasan`, `Contoh1`, `Level` untuk Bunpou) dan nilai Level valid (`N5`–`N1`). Baris rusak ditandai merah dengan nomor baris; duplikat Kanji/Pola dapat dilewati otomatis (*skip duplicates*). |
| **9. Multi-user menyimpan data di detik yang sama** | Seluruh penulisan ke `Users`, `Kotoba`, `Bunpou`, `UserProgress`, dan `DailyLog` serta kalkulasi ID (`MAX + 1`) dibungkus `LockService.getScriptLock()` (timeout 15 detik) + `SpreadsheetApp.flush()`. |
| **10. Browser/HP tidak mendukung suara Jepang (`ja-JP`)** | Modul *Web Speech API* mengecek ketersediaan `window.speechSynthesis` dan voice `ja`. Jika tidak tersedia, tombol audio menampilkan toast lembut *"Audio pelafalan tidak didukung di browser ini"* tanpa memutus jalannya sesi belajar. |

---

## 7. Rencana Antarmuka & Wireframe UI (Tema Bento / Meja Makan Jepang)

### 7.1 Sistem Desain Visual (Anti-AI Human-Crafted Aesthetic)
- **Konsep Visual:** *Washi & Bento Kayu Hangat* — bersih, hangat, fokus tinggi, bebas gradasi neon klise dan bebas emoji berlebihan. Seluruh ikon memakai **SVG vektor minimalis inline**.
- **Palet Warna:**
  - Latar Kertas Washi: `#FAF8F5` | Permukaan Kartu: `#FFFFFF` | Sekat Bento Kayu Lembut: `#F2EDE4` | Garis Border Halus: `#E5DDD0`
  - Teks Utama (Sumi Ink): `#1F2421` | Teks Sekunder: `#5C635E`
  - Aksen Utama (Shu-iro / Merah Stempel): `#C84B31` (tombol aksi primer & tombol *Lupa/Susah*)
  - Aksen Sukses (Matcha Green): `#3E6B48` (status *Selesai*, *Mastered*, & tombol *Ingat/Mantap*)
  - Aksen Penghargaan (Kitsune Amber): `#C68B2C` (Streak & XP)
- **Tipografi:** `Plus Jakarta Sans` (UI & teks Indonesia) + `Noto Sans JP` (Kanji & Hiragana berukuran besar dan tegas pada kartu depan).
- **Navigasi Responsif:**
  - **Desktop:** Bilah navigasi atas ramping (`Logo + Meja Makan + Dapur Materi [Admin] + Filter Level + Profil/Keluar`).
  - **Mobile:** Bilah atas ringkas + bilah navigasi bawah ramah jempol (*Meja Makan*, *Dapur Materi* [jika Admin], tombol *Lainnya* untuk Filter Level, Refresh Data, & Keluar).

### 7.2 Wireframe Halaman Utama

#### A. Gerbang Masuk (*Noren Gate* — Muncul Jika Auto-Detect Google Tidak Aktif)
```text
+-------------------------------------------------------------------+
|                     [SVG: Mangkuk & Sumpit]                       |
|                        日本語食べます                               |
|                       NIHONGO TABEMASU                            |
|             "Anti-Ego Learning • 3 Porsi Setiap Hari"             |
+-------------------------------------------------------------------+
|  [ Tab: Masuk ]    |    [ Tab: Daftar Akun Baru ]                 |
|                                                                   |
|  Email:          [ budi@gmail.com                              ]  |
|  PIN (6 digit):  [ • • • • • •                                 ]  |
|                                                                   |
|  [                 Masuk ke Meja Makan (SVG ->)                ]  |
|                                                                   |
|  * Reset porsi harian mengikuti waktu Jepang (00:00 JST)          |
+-------------------------------------------------------------------+
```

#### B. Dashboard "Meja Makan" (*Bento Grid* — Responsif 3 Kolom)
```text
+-------------------------------------------------------------------+
| [SVG] Nihongo Tabemasu    [Level: Semua v]  [Refresh]  [Budi (v)] |
+-------------------------------------------------------------------+
|  Hari Ini: Selasa, 08 Des 2026 (JST)  •  Reset dalam 04j 15m      |
|                                                                   |
|  +-- RINGKASAN MEJA MAKAN (Grid 3 Kolom Kompak, Anti-Tumpuk) --+  |
|  | [SVG Api] STREAK     | [SVG Segel] MASTERED | [SVG Bintang] |  |
|  |    4 Hari            |     28 / 120 Kartu   |   1.240 XP    |  |
|  +----------------------+----------------------+---------------+  |
|                                                                   |
|  +-- KOTAK BENTO HARIAN (Daily Gating Berurutan) --------------+  |
|  |                                                             |  |
|  |  +------------------+  +------------------+  +------------+ |  |
|  |  | PORSI 1          |  | PORSI 2          |  | PORSI 3    | |  |
|  |  | [Badge: SELESAI] |  | [Badge: TERSEDIA]|  | [TERKUNCI] | |  |
|  |  |                  |  |                  |  |            | |  |
|  |  | ASAGOHAN (朝)    |  | HIRUGOHAN (昼)   |  | BANGOHAN   | |  |
|  |  | Sarapan Kosakata |  | Deck Bunpou      |  | Boss Battle| |  |
|  |  |                  |  |                  |  |            | |  |
|  |  | 12 kartu selesai |  | 2 Review + 5 New |  | Selesaikan | |  |
|  |  | +50 XP didapat   |  | Target: +75 XP   |  | Hirugohan  | |  |
|  |  |                  |  |                  |  | dulu       | |  |
|  |  | [ ✓ Selesai ]    |  | [ Mulai Makan > ]|  | [SVG Lock] | |  |
|  |  +------------------+  +------------------+  +------------+ |  |
|  +-------------------------------------------------------------+  |
+-------------------------------------------------------------------+
  *Pada layar HP: Grid metrik tampil 3 kolom sejajar kompak;
   3 kartu Bento tersusun proporsional dengan tombol lebar ramah jari.
```

#### C. Halaman Sesi Belajar *Asagohan* & *Hirugohan* (*Anti-Ego Flashcard*)
```text
+-------------------------------------------------------------------+
| [< Meja Makan]    ASAGOHAN • Kosakata     [Kartu 4/12] [Stage 2]  |
| [=========>-------------------------------]  Antrean Ulang: 1     |
+-------------------------------------------------------------------+
|                                                                   |
|     +-------------------------------------------------------+     |
|     |  [Badge: N5]                  [Status: Learning]      |     |
|     |                                                       |     |
|     |                       食べる                          |     |
|     |                                                       |     |
|     |           (Tanpa Furigana — Uji Ingatan Jujur)        |     |
|     |                                                       |     |
|     |  [            Buka Jawaban / Spasi            ]       |     |
|     +-------------------------------------------------------+     |
|                                                                   |
|  --- SETELAH KLIK "BUKA JAWABAN" (FASE BELAKANG) ---              |
|     +-------------------------------------------------------+     |
|     |  [Badge: N5]                      [SVG Speaker: Putar]|     |
|     |                       食べる                          |     |
|     |                      たべる                           |     |
|     |                 "Makan" (Kata Kerja)                  |     |
|     |  ---------------------------------------------------  |     |
|     |  Contoh: 毎朝パンを食べます。                           |     |
|     |  Arti  : Setiap pagi makan roti.                      |     |
|     +-------------------------------------------------------+     |
|                                                                   |
|     [  Lupa / Susah (Ulang Sesi)  ]   [  Ingat / Mantap (+3h) ]   |
+-------------------------------------------------------------------+
```

#### D. Halaman *Bangohan* (*Boss Battle* & Ronde Remediasi)
```text
+-------------------------------------------------------------------+
| [< Meja Makan]    BANGOHAN • Boss Battle      [Soal 7/12]         |
| [=================>-----------------------]   Skor: 83% (Min 80%) |
+-------------------------------------------------------------------+
|     +-------------------------------------------------------+     |
|     |  [Mode: Pilihan Ganda Konteks]        [Badge: N5]     |     |
|     |                                                       |     |
|     |  Pilih arti yang paling tepat untuk:                  |     |
|     |                       図書館                          |     |
|     |                                                       |     |
|     |   (A) Rumah Sakit         (B) Perpustakaan            |     |
|     |   (C) Stasiun Kereta      (D) Kantor Pos              |     |
|     +-------------------------------------------------------+     |
|                                                                   |
|  *Jika soal bertipe Flashcard Jujur: tampil Kanji murni ->        |
|   Buka Jawaban -> Tombol [Salah/Lupa] atau [Benar/Ingat].         |
|  *Jika akhir ujian skor < 80%: muncul banner merah lembut         |
|   "Skor 67% — Masuk Ronde Remediasi (4 Soal Salah)"               |
+-------------------------------------------------------------------+
```

#### E. Halaman Manajemen Bank Materi (*Dapur Materi* — Khusus Admin)
```text
+-------------------------------------------------------------------+
| [< Meja Makan]      DAPUR MATERI (ADMIN)                          |
+-------------------------------------------------------------------+
| [ Tab: Kotoba (45) ]  [ Tab: Bunpou (20) ]  [ Tab: Import Massal ]|
+-------------------------------------------------------------------+
| [ Cari Kanji/Arti/Pola...  ] [Level: Semua v]  [+ Tambah Kartu]   |
+-------------------------------------------------------------------+
| ID             | Kanji / Bacaan       | Arti & Contoh     | Aksi  |
|----------------|----------------------|-------------------|-------|
| KTB-202612-001 | 食べる               | Makan             | [Ed]  |
|                | たべる • N5          | 毎朝パンを食べます  | [Hps] |
|----------------|----------------------|-------------------|-------|
| KTB-202612-002 | 図書館               | Perpustakaan      | [Ed]  |
|                | としょかん • N5      | 図書館で勉強します  | [Hps] |
+-------------------------------------------------------------------+
| Menampilkan 1–10 dari 45 data          [< Sebelumnya] [Berikut >] |
+-------------------------------------------------------------------+
  *Baris tabel menggunakan wrap multi-tier (anti terpotong ellipsis)
   dan fluid typography otomatis menyesuaikan layar ponsel.
```

---

## 8. Kriteria Pengujian (Acceptance Checklist)

Pengguna dapat memverifikasi keberhasilan aplikasi dengan checklist berikut:
- [ ] **Inisialisasi Aman (`setup.gs`):** Menjalankan `setupDatabase()` membuat 5 tab (`Users`, `Kotoba`, `Bunpou`, `UserProgress`, `DailyLog`) tanpa underscore dan mengisi sampel data N5/N4. Menjalankannya kedua kali tidak menghapus data yang sudah ada.
- [ ] **Autentikasi Multi-User:** Login/Daftar Email & PIN bekerja pada akun `@gmail.com`; dua akun berbeda memiliki *Streak*, *XP*, dan progres SRS yang benar-benar terpisah.
- [ ] **Tanpa Furigana Default:** Tampilan depan kartu *Asagohan*, *Hirugohan*, dan *Bangohan* hanya menampilkan Kanji/Pola murni sebelum tombol buka jawaban diklik. Audio Jepang baru bisa diputar setelah jawaban terbuka.
- [ ] **Daily Gating:** *Hirugohan* tidak bisa dibuka sebelum *Asagohan* tuntas; *Bangohan* tidak bisa dibuka sebelum *Hirugohan* tuntas (tervalidasi di UI dan backend).
- [ ] **Algoritma SRS:** Menekan *Lupa/Susah* menurunkan stage ke `1` dan memunculkan kartu itu kembali di antrean sesi; menekan *Ingat/Mantap* menaikkan stage dengan jadwal +1/+3/+7/+14/+30 hari hingga `Mastered` di Stage 5.
- [ ] **Bangohan Boss Battle:** Skor < 80% wajib mengulang soal salah pada Ronde Remediasi; skor >= 80% menuntaskan `BangohanDone = TRUE` dan menaikkan `Streak + 1`.
- [ ] **Manajemen Materi Admin:** Tambah satuan mengisi ID otomatis (`KTB-...` / `BNP-...`), search & paginasi bekerja dari backend, dan *Bulk Import* CSV/teks memvalidasi format sebelum menyimpan.
- [ ] **Responsif & Anti-Freeze:** Tampilan rapi di layar HP maupun Desktop, tombol tidak pernah macet saat error jaringan, dan perpindahan antar menu terasa instan berkat *in-memory cache*.

---
---

# ZONA BAWAH: MASTER CONTEXT & LOGIKA SISTEM TERKINI (LIVING CONTEXT)

### 1. Status Arsitektur & Lingkungan Aktif
- **Status Fase:** Implementasi **v2.7 (Percepatan Turbo 5x–10x: Chunked RAM `CacheService`, Fast `getValues()`, Memoisasi Request, Instant Boot *Stale-While-Revalidate* `< 50 ms`, + Live Monitor Siswa Sedang Online/Belajar berbasis RAM)** selesai & terverifikasi penuh (`v2.7` + `v2.6` + `v2.5` regression suites 100% pass, `34/34` RPC whitelist).
- **Isi Database N4 Saat Ini:** Kurikulum **Minna no Nihongo II Edisi 2 (N4) Bab 26–50 (`Day 1`–`Day 25`)** utuh (`1.078` Kotoba, `118` Bunpou detail, `375` QuizHarian).
- **Stack:** Hybrid **Vercel Static Frontend** (`https://nihongotabemasu.vercel.app`, `public/index.html` dengan `/exec` URL tertanam via `build_vercel.py`) + **Google Apps Script JSON API** (`code.gs`, `setup.gs`, `auth.gs`, `srs.gs`, `material.gs`) + **Google Sheets Database** (8 tab tanpa underscore).
- **Deployment Target:** Production Vercel (`https://nihongotabemasu.vercel.app`, publik) terhubung ke GAS Web App (`Execute as: Me`, `Who has access: Anyone`).
- **Zona Waktu Resmi:** `Asia/Tokyo` (JST, siklus hari belajar reset pukul **`05:00 JST`** sehingga `00:00–04:59 JST` tetap sesi malam hari belajar yang sama).
- **Tema UI Aktif:** Washi & Bento Kayu Hangat (**Mode Terang**) + Sumi & Urushi Bento (**Mode Gelap** via toggle Matahari/Bulan tersimpan di `localStorage`, anti-flash).

### 2. Skema Kolom Database Terkini (Index-Based Mapping — 8 Tab Tanpa Underscore)
- **`Users` (12 kolom):** `0:UserID`, `1:UserEmail`, `2:DisplayName`, `3:PinHash`, `4:Role`, `5:TargetLevel`, `6:CreatedAt`, `7:CurrentDay`, `8:LastCompletedDayDate`, `9:Streak`, `10:JlptTargetDate`, `11:AccountStatus` (`Active`/`Blocked`)
- **`Kotoba` (10 kolom):** `0:ID`, `1:Kanji`, `2:Hiragana`, `3:Arti`, `4:ContohKalimat`, `5:Level`, `6:DefaultStage`, `7:DefaultStatus`, `8:CreatedAt`, `9:DayNumber`
- **`Bunpou` (10 kolom):** `0:ID`, `1:PolaKalimat`, `2:Penjelasan`, `3:Contoh1`, `4:Contoh2`, `5:Level`, `6:DefaultStage`, `7:DefaultStatus`, `8:CreatedAt`, `9:DayNumber`
- **`UserProgress` (16 kolom):** `0:ProgressID`, `1:UserEmail`, `2:ItemType`, `3:ItemID`, `4:SRSStage`, `5:NextReview`, `6:Status`, `7:LastStudied`, `8:UpdatedAt`, `9:IntervalDays`, `10:FailCount`, `11:LastRating`, `12:WeaknessScore`, `13:AvgResponseMs`, `14:AttemptCount`, `15:IsHardMark`
- **`DailyLog` (12 kolom):** `0:LogID`, `1:Tanggal`, `2:UserEmail`, `3:AsagohanDone`, `4:HirugohanDone`, `5:BangohanDone`, `6:TotalXP`, `7:Streak`, `8:UpdatedAt`, `9:HirugohanScore`, `10:BangohanScore`, `11:StudyMinutes`
- **`SessionState` (10 kolom):** `0:StateID`, `1:UserEmail`, `2:TanggalJST`, `3:DayNumber`, `4:Phase`, `5:FlashDoneJSON`, `6:McqDoneJSON`, `7:OmoriEnabled`, `8:OmoriDoneJSON`, `9:UpdatedAt`
- **`QuizHarian` (13 kolom):** `0:ID`, `1:DayNumber`, `2:Sesi`, `3:TipeSoal`, `4:Pertanyaan`, `5:OpsiA`, `6:OpsiB`, `7:OpsiC`, `8:OpsiD`, `9:JawabanBenar`, `10:Pembahasan`, `11:Level`, `12:CreatedAt`
- **`InviteCodes` (7 kolom):** `0:CodeID`, `1:Code` (`NT-N4-XXXX`), `2:TargetLevel`, `3:Status` (`Active`/`Used`/`Revoked`), `4:UsedByEmail`, `5:Note`, `6:CreatedAt`

### 3. Logika Bisnis & Formula Hitung Berlaku Saat Ini (v2.5)
- **Akses Privat Undangan Sekali Pakai (`InviteCodes` — Opsi A) & Kontrol Akun Admin:**
  - Pendaftaran siswa baru **wajib** mengisi **Kode Undangan** (`NT-N4-XXXX`). Kode dicek & langsung dihanguskan (`Status = Used`, `UsedByEmail = email`) secara atomik di dalam `LockService` + `SpreadsheetApp.flush()` sehingga link yang dibagikan ulang tidak bisa dipakai orang lain.
  - Akun pertama / pemilik spreadsheet dikecualikan (otomatis `Admin`).
  - Admin mengelola siswa & kode lewat sub-tab **Dapur Materi → Siswa & Undangan** (`apiAdminListUsers`, `apiAdminUpdateUser`, `apiAdminListInviteCodes`, `apiAdminGenerateInviteCodes`, `apiAdminRevokeInviteCode`): cetak 1/5/10 kode, salin pesan undangan WhatsApp siap kirim, cabut kode aktif, ubah kelas siswa (`N4 → N3`), dan `Active`/`Blocked` akun (akun `Blocked` langsung ditolak saat login maupun saat sesi masih berjalan).
- **Kunci Level JLPT Ketat (Strict Level Lock):**
  - Siswa (`Learner`) yang terdaftar di kelas tertentu (misal `N4`) **hanya** bisa melihat & mengerjakan materi `N4` di **seluruh modul** (Asagohan, Hirugohan, Bangohan + Leftovers, Catatan Bunpou, Deck Ngemil, Deck Pedas, dan Kamus Pencarian). Seluruh fallback lintas-level di backend telah dihapus.
  - Dropdown ganti level di Navbar/Drawer disembunyikan untuk `Learner` dan diganti badge **`🔒 Kelas N4`**; endpoint `apiUpdateTargetLevel` juga menolak `Learner` di sisi server. Hanya `Admin` yang dapat berpindah filter level.
- **Deck Bunpou Flashcard Bolak-Balik 3D:** Tersedia toggle **`Mode Daftar` ⇄ `Flashcard 3D`** di **Catatan Bunpou (24 Jam)** dan **Hirugohan Langkah 1** — sisi depan menampilkan Pola Kalimat murni, sisi belakang menampilkan Penjelasan Lengkap & Detail, Contoh 1 & 2 + Audio Jepang, navigasi Sebelumnya/Berikutnya/Acak, dan tombol mark **Deck Pedas**.
- **Daftar Isi Deck Pedas (激辛):** Halaman pembuka **Deck Pedas** langsung menampilkan daftar seluruh Kotoba/Bunpou yang ditandai susah lengkap dengan cara baca, arti/penjelasan, tombol audio, serta tombol **"Lepas"** instan tanpa perlu memulai kuis dulu.
- **Kamus Pencarian Kotoba & Bunpou (`apiSearchStudyMaterials`):** Halaman **`Cari Materi`** dapat diakses 24 jam dari Navbar, Meja Makan, dan Drawer HP dengan pencarian backend, filter jenis (`Semua`/`Kotoba`/`Bunpou`), paginasi, modal detail lengkap + audio + tandai Deck Pedas, serta patuh pada kunci level pengguna.
- **Badge Hasil SRS di Layar Jeda Sesi:** Setiap kotoba pada layar jeda beranimasi (`Asagohan`, `Deck Ngemil`, `Deck Pedas`) menampilkan pill penilaian otomatis **`Easy` / `Good` / `Hard` / `Again`** (prioritas terburuk `Again > Hard > Good > Easy` beserta rata-rata detik atau jumlah salah) di samping tombol audio & mark Deck Pedas.
- **Jumlah Repetisi Deck Ngemil:** Kartu **Deck Ngemil** di Meja Makan dan layar pengaturannya menampilkan angka eksplisit: **Total Kotoba Siap Repetisi** (`ngemilKotobaCount`), **Jatuh Tempo Hari Ini** (`ngemilDueKotobaCount`), dan **Bunpou** (`ngemilBunpouCount`).
- **Jadwal Buka Jam JST & Gating Berurutan (Day Aktif vs Mode Review Day Lalu):**
  - **Asagohan (`05:00 JST`)**, **Hirugohan (`12:00 JST` + Asagohan selesai)**, **Bangohan (`18:00 JST` + Hirugohan selesai)**.
  - **Mode Review Day Lalu (`selectedDay < currentDay`):** Bebas jam JST & urutan, terisolasi dari `CurrentDay`/`Streak`/`XP`/`DailyLog`, tetap mencatat `StudyMinutes`. Day masa depan (`day > CurrentDay`) tetap terkunci.
- **Asagohan (5 Arah Terpadu + Pemanasan Swipe + Jeda `7/10/15/20` Soal), Hirugohan (Langkah 1 Bunpou + Quiz `SIANG` &ge; 80%), Bangohan (Quiz `MALAM` + Leftovers &ge; 80%), Kalender Konsistensi JLPT, Leaderboard XP, Dapur Materi Pro (Cara A & Cara B Gemini), & SRS Batas Maksimal Interval 19 Hari.**
- **Format ID Sekuensial (`MAX + 1` + `LockService`):** `USR-YYYYMM-XXX`, `KTB-YYYYMM-XXX`, `BNP-YYYYMM-XXX`, `PRG-YYYYMM-XXX`, `LOG-YYYYMMDD-XXX`, `SES-YYYYMMDD-XXX`, `INV-YYYYMM-XXX`.

### 4. Log Pembaruan Resmi
- **2026-12-08 (Inisialisasi & Implementasi v1.0):** Penyusunan Blueprint awal dan fondasi 8 berkas modular.
- **2026-12-08 (Upgrade Sistem v2.0):** Penerapan kurikulum berurutan anti-lompat hari, Makan Pagi Asagohan 2 fase, Penilaian Otomatis SRS (`Again`/`Hard`/`Good`/`Easy`) batas maksimal interval **19 hari**, dan *Interleaved Review*.
- **2026-12-08 (Penyempurnaan UX v2.0.1):** Istilah `Makan Pagi` & *auto-advance* cerdas Pilihan Ganda.
- **2026-12-08 (Upgrade Fitur v2.1):** Jam buka JST (`05:00`/`12:00`/`18:00`), Leaderboard XP, & Deck Ngemil (おやつ).
- **2026-12-08 (Upgrade Fitur v2.2):** Hirugohan (`SIANG`), Bangohan (`MALAM` + *Leftovers* + *"KENYANG!"*), & Dapur Materi Pro (Cara A & Cara B Gemini API).
- **2026-12-09 (Perbaikan Antrean Deck v2.2.1):** Fisher-Yates + Anti-Consecutive & sisip ulang berjarak 2–3 soal (`reinsertQuestionWithGap`).
- **2026-12-09 (Paket Upgrade Belajar & Kalender JLPT v2.3):** Pemanasan Flashcard 3D + Swipe, 5 Arah Terpadu + Jeda `7/10/15/20` + Deck Pedas (激辛), Kalender Konsistensi JLPT, & penghapusan label `(Spasi)`/`(Enter)`.
- **2026-12-10 (Bugfix Layout HP & Kalender Kompak v2.3.1):** Mobile-First grid & pemadatan Kalender JLPT.
- **2026-12-11 (Integrasi Minna II N4 & v2.3.2–v2.3.3):** `MAX_KOTOBA_PER_DAY = 100`, Minna II Pelajaran 26–28 di Day 1–3, jeda tepat per soal, Mode Review Day Lalu, Hirugohan Langkah 1 Bunpou, & Catatan Bunpou 24 Jam.
- **2026-12-14 (Arsitektur Hybrid Vercel + Google Sheets API v2.4):** Router `doPost(e)` bebas CORS, dual-transport `js.html`, `build_vercel.py` → `public/index.html`, push GitHub `soranakama/nihongotabemasu`, dan live publik di `https://nihongotabemasu.vercel.app`.
- **2026-12-15 (Paket 7 Fitur Besar v2.5):** Penambahan **Deck Bunpou Flashcard 3D Bolak-Balik** (Catatan Bunpou & Hirugohan Langkah 1), **Daftar Isi Deck Pedas** dengan tombol lepas langsung, **Kamus Search Kotoba & Bunpou** 24 jam (`apiSearchStudyMaterials`), **Badge Evaluasi SRS (`Easy`/`Good`/`Hard`/`Again`)** pada layar jeda sesi, **Counter Repetisi Deck Ngemil** (`ngemilKotobaCount`, `ngemilDueKotobaCount`, `ngemilBunpouCount`), **Kunci Level JLPT Ketat** (tanpa fallback lintas-level + badge terkunci untuk Learner), serta **Kode Undangan Sekali Pakai (`InviteCodes` — Opsi A) + Panel Admin "Siswa & Undangan"** lengkap dengan salin pesan WA & blokir akun (32/32 endpoint terverifikasi).
- **2026-12-15 (Kurikulum Lengkap Minna II N4 Day 1–25 & Paket v2.6):** Penulisan utuh seluruh sisa **Minna no Nihongo II Edisi 2 (N4) Bab 29–50** ke Google Sheets (total `1.078` Kotoba, `118` Bunpou, `375` QuizHarian di `Day 1–25`), penambahan **Akses Bebas Semua Day Khusus Admin** (bisa klik langsung `Day 1–25` + bebas jam JST & urutan makan di Meja Makan & Catatan Bunpou), **Mode Gelap (*Sumi & Urushi Bento*)** dengan toggle Matahari/Bulan anti-flash, **Aktivasi PIN 6 Digit Otomatis** di `apiLogin` untuk akun Google Workspace lama tanpa PIN di Vercel, serta **Perbaikan Jam `01:00 JST`** lewat siklus hari belajar **`05:00 JST`** (`getStudyDateJST_`, `effectiveHour`) + persistensi progres `AsagohanDone`/`HirugohanDone`/`SessionState` di `CurrentDay`.
- **2026-12-16 (Penyempurnaan v2.6.1):** Penghapusan akun `Admin` dan akun `Blocked` dari **Papan Peringkat XP** (`apiGetLeaderboard` di `srs.gs`, menampilkan banner *Mode Pengajar* saat Admin membuka halaman Peringkat), serta penambahan tombol pintasan cepat **`Dapur`** khusus Admin di header atas untuk tampilan HP & layar sempit (`<= 720px`).
- **2026-12-16 (Paket Percepatan Turbo & Live Monitor Siswa Online v2.7):** Penambahan **Chunked RAM `CacheService` 30 menit** (`cachePutChunked_`/`cacheGetChunked_` per 85 KB + `invalidateMaterialCache_` otomatis di `material.gs` & tombol Refresh Admin), memoisasi per-eksekusi (`__SS_MEMO__`, `__VERIFIED_SHEETS__`, `__DISPLAY_ROWS_MEMO__`) + `getValues()` cepat untuk `Kotoba`/`Bunpou`/`QuizHarian`, **Instant Boot *Stale-While-Revalidate*** di `js.html` (`nt_boot_cache_v1` tampil `< 50 ms` sambil sinkron background), serta **Live Monitor Siswa Online/Belajar** berbasis RAM `CacheService` (`apiPingPresence` 90 dtk saat tab aktif, `apiAdminGetOnlinePresence`, kartu Live Monitor + titik status online/recent/offline di tab `Dapur Materi → Siswa & Undangan`, `0` penulisan ke Google Sheets).
