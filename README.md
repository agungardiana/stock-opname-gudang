# Stock Opname Gudang

## Isi folder
- `index.html`: UI aplikasi.
- `js/supabaseClient.js`: konfigurasi Supabase.
- `js/app.js`: autentikasi, impor, opname, finalisasi, dan ekspor.
- `schema.sql`: skema, index, RLS, dan RPC finalisasi.
- `contoh_barang.csv`: contoh data impor.

## Menjalankan
1. Buat project Supabase.
2. Buka SQL Editor, jalankan seluruh `schema.sql`.
3. Buka `js/supabaseClient.js`, isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` dari Project Settings > API.
4. Jangan gunakan `service_role` key di browser.
5. Jalankan folder ini melalui VS Code Live Server (atau server statis lokal), lalu buka `index.html` melalui alamat localhost.
6. Daftar akun, verifikasi email bila diminta, masuk, lalu impor `contoh_barang.csv`.

## Aturan penggunaan
- Kode barang unik per akun (multi-tenant); akun berbeda boleh memiliki kode barang yang sama.
- Impor melakukan upsert berdasarkan `(user_id,kode_barang)`; baris valid dapat memperbarui data barang yang sudah ada.
- Sesi opname baru dibuat dengan status BERLANGSUNG. Isi qty fisik, lalu klik Simpan hitungan.
- Finalisasi hanya memproses barang yang memiliki detail hitungan tersimpan. Barang yang belum dihitung tidak diubah.
- RPC finalisasi menolak sesi yang sudah selesai dan menolak detail yang belum memiliki qty fisik. Perubahan stok, detail, mutasi, dan status sesi berlangsung dalam satu transaksi database.

## Batasan / pengembangan lanjutan
- Contoh ini merupakan fondasi aplikasi siap dikembangkan, bukan sistem audit bersertifikasi. Tambahkan role/approval, backup, audit trail, pagination, dan pembatasan akses operator bila dipakai operasional besar.
- Untuk penghitungan kolaboratif banyak operator, pertimbangkan penguncian sesi, status draft per item, serta strategi konflik edit.
- Pilihan periode harian/mingguan/bulanan/tahunan mengelompokkan sheet Ringkasan Sesi berdasarkan tanggal sesi; rentang tanggal tetap menentukan data yang diambil.
- `log_impor` mencatat ringkasan setelah proses upsert berhasil. Untuk audit impor yang ketat, gunakan RPC transaksi impor agar upsert dan log tersimpan atomik.
