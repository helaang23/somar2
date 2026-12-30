# Rencana pengisian item

Angka terkini ada di `docs/audit-item.md` (`npm run audit`). Ketiga fase sudah dikerjakan sebagai satu batch: 207 item khas kerajaan, total 1.446 item.

## Aturan setiap batch
- Setiap entri lolos `ItemSchema` (`src/data/schema.ts`): id, nama dua bahasa, budaya, tier, angka, `visualSpec`, dan sumber kemunculan.
- Rancangan baru berarti bentuk dasar, material, atau bagian yang berbeda. Kata sifat baru saja tidak dihitung.
- Harga dan kekuatan harus naik per tier di dalam satu keluarga (`balanceFaults`).
- Bentuk disusun dari bagian modular dengan satu material bersama dan palet; tidak ada tekstur atau berkas mesh baru per item.

## Hasil
- `scripts/db/realmItems.mts` memuat semua keluarga baru dengan tier yang ditulis satu per satu. Item lama tidak berubah: id, nama, harga, dan angkanya sama.
- Kekurangan kritis, sedang, dan ringan: 0. Setiap kerajaan mencapai target totalnya (Khorgan lebih 2).
- Setiap kerajaan punya hewan beban, tunggangan biasa, kuda perang, dan Noble Mount T5–T6. Qazari punya unta beban, unta pacu, dan unta perang; Khorgan punya unta stepa berpunuk dua.
- Setiap keluarga baru punya bentuk sendiri di `src/data/forms.ts`; `npm run validate` menolak dua bentuk yang sama.
- Ikon barang difoto dari model 3D-nya saat dibutuhkan, tanpa berkas gambar.

## Akibat pada angka
Total per kategori dan per tier kini di atas tolok ukur, karena kekurangan per kerajaan ditutup dengan item baru, bukan dengan mengubah item netral yang sudah ada.
