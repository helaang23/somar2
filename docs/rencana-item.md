# Rencana pengisian item

Angka awal ada di `docs/audit-item.md` (`npm run audit`). Tidak ada batch yang dibuat sebelum pemilik proyek menyetujuinya.

## Aturan setiap batch
- Setiap entri lolos `ItemSchema` (`src/data/schema.ts`): id, nama dua bahasa, budaya, tier, angka, `visualSpec`, dan sumber kemunculan.
- Rancangan baru berarti bentuk dasar, material, atau bagian yang berbeda. Kata sifat baru saja tidak dihitung.
- Harga dan kekuatan harus naik per tier di dalam satu keluarga (`balanceFaults`).
- Bentuk disusun dari bagian modular dengan satu material bersama dan palet; tidak ada tekstur atau berkas mesh baru per item.

## Fase 1: semua tier dan semua cabang bisa dimainkan
- Tutup semua kekurangan kritis: senjata yang dipakai prajurit tetapi tidak dibuat kerajaannya, perisai dan senjata T1, dan kuda perang T4–T6.
- Tambahkan Noble Mount T5–T6 untuk lima kerajaan yang belum punya, dan unta beban Qazari.
- Kaitkan perlengkapan setiap prajurit ke item budaya yang sama.
- Perkiraan: 60–75 item.

## Fase 2: ragam bentuk
- Tutup kekurangan sedang dan ringan (tangan, kaki, zirah kuda), lalu tambah sub-tipe khas budaya.
- Perkiraan: 60–70 item.

## Fase 3: paritas per kerajaan
- Kejar target total per kerajaan. Selisih awal seluruhnya 205 item, termasuk yang ditutup Fase 1 dan 2.

## Keputusan yang memengaruhi angka
Total per kategori sudah setara tolok ukur, sedangkan total per kerajaan belum. Menambah 205 item khas berarti total naik dari 1.239 ke sekitar 1.440. Pilihan lainnya adalah mengubah sebagian dari 184 item netral menjadi item khas sehingga total tetap.
