# Rencana Revisi (Implementation Plan) — Migrasi Frontend ke Vercel (Hybrid Vercel + Google Sheets API, v2.4)

> **Status:** Menunggu Persetujuan (`OKE TERAPKAN`) + URL Web App GAS (`/exec`)  
> **Target Deploy:** Akun Vercel **`taufiq.kansas02@gmail.com`** (`taufiqkansas02-7010`, Hobby Plan — Gratis) via Antigravity Vercel MCP (tanpa perlu install Node.js/CLI).

---

## Perbandingan Sebelum vs Sesudah (v2.4)

| Aspek | Sebelum (v2.3.3 — GAS Web App) | Sesudah (v2.4 — Hybrid Vercel + GAS API) |
| :--- | :--- | :--- |
| **Banner Biru Google Apps Script** | Selalu muncul di bagian atas halaman. | **Hilang 100% permanen!** |
| **Alamat Website (URL)** | Panjang (`script.google.com/macros/s/AKfycb...`). | Rapi & pendek (**`https://nihongotabemasu.vercel.app`** / subdomain Vercel Anda). |
| **Kecepatan Muat & Tampilan HP** | Di dalam iframe GAS, lebih lambat saat buka awal. | Langsung dari Edge CDN Vercel, loading instan, viewport mobile 100% native tanpa iframe, & siap ditambah ke Home Screen HP. |
| **Database & Biaya** | Google Sheets (Gratis). | **Tetap Google Sheets `nihongotabemasu` (Gratis 100%)** — seluruh akun, materi Minna II, SRS, dan Kalender tetap utuh tanpa migrasi data! |
| **Keamanan File Besar (PDF 70 MB)** | 2 file PDF Minna ikut terlihat di Source Control Git. | Otomatis dikecualikan lewat **`.gitignore`** & **`.vercelignore`** agar tidak pernah ter-upload ke GitHub maupun Vercel. |

---

## Rincian Perubahan Teknis & File Terdampak

1. **`.gitignore` & `.vercelignore` (Baru):**
   - Mengecualikan `*.pdf`, `*.gs`, `ZettBOT.md`, `prd.md`, `revisi.md`, `.DS_Store` agar repo Git & bundle deploy Vercel tetap super ringan (< 300 KB).
2. **`code.gs` (Tambah `doPost(e)` API Router):**
   - Menambahkan handler `doPost(e)` yang menerima payload JSON `{ fn, args }` dengan `Content-Type: text/plain;charset=utf-8` (bebas CORS preflight di browser) dan menjalankan whitelist 26 fungsi `api*` resmi, lalu mengembalikan JSON via `ContentService.createTextOutput(...).setMimeType(ContentService.MimeType.JSON)`.
   - `doGet()` tetap dipertahankan penuh sehingga URL Apps Script lama tetap bisa dipakai sebagai cadangan.
3. **`js.html` (Dual-Transport Adapter: GAS + Vercel `fetch`):**
   - Menambahkan konstanta `GAS_API_URL` (diisi URL Web App `/exec` Anda saat build Vercel) dan helper transport otomatis di `callServer()`:
     - Jika dibuka di iframe GAS → tetap memakai `google.script.run`.
     - Jika dibuka di Vercel → otomatis mengirim `POST` ke `GAS_API_URL` via `fetch(..., { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' } })` dengan penanganan error & anti-freeze tombol yang identik.
4. **`public/index.html` + `vercel.json` + `build_vercel.py` (Paket Deploy Vercel):**
   - Script `build_vercel.py` (Python standar bawaan Mac, 0 dependensi Node) menggabungkan `index.html` + `css.html` + `js.html` (menyuntikkan `GAS_API_URL`) menjadi 1 berkas statis bersih `public/index.html` tanpa scriptlet `<?!= ... ?>`.
   - `vercel.json` mengatur `outputDirectory: "public"` & header keamanan bersih.
5. **Deploy Langsung ke Vercel (via Vercel MCP):**
   - Membuat project **`nihongotabemasu`** di akun **`taufiqkansas02-7010`**, mengunggah `public/index.html` & `vercel.json`, dan melakukan **Production Deployment** langsung dari Antigravity!

---

## Yang Perlu Dilakukan Pengguna Setelah Eksekusi (Hanya 1 Kali!)
- Paste pembaruan **`code.gs`** ke Google Apps Script → Simpan → **Deploy Versi Baru** (`Execute as: Me`, `Who has access: Anyone`) agar `doPost(e)` aktif. Setelah itu, semua pembaruan tampilan selanjutnya cukup deploy ke Vercel tanpa menyentuh Apps Script lagi!
