# Audit item, tunggangan, dan pohon pasukan Solmar

Dibuat otomatis oleh `npm run audit`. Tolok ukur: angka yang diberikan pemilik proyek.

## 1. Jumlah per kategori

| Kategori | Solmar | Target | Selisih |
|---|---:|---:|---:|
| Helm / kepala | 256 | 256 | 0 (pas) |
| Badan | 243 | 243 | 0 (pas) |
| Jubah / bahu | 91 | 91 | 0 (pas) |
| Kaki | 39 | 39 | 0 (pas) |
| Tangan | 35 | 35 | 0 (pas) |
| Satu tangan | 153 | 153 | 0 (pas) |
| Dua tangan | 46 | 46 | 0 (pas) |
| Senjata galah | 69 | 69 | 0 (pas) |
| Perisai | 82 | 82 | 0 (pas) |
| Senjata lempar | 33 | 34 | kurang 1 |
| Busur | 21 | 21 | 0 (pas) |
| Busur silang | 10 | 10 | 0 (pas) |
| Umban | 4 | 3 | +1 (lebih) |
| Anak panah | 15 | 15 | 0 (pas) |
| Baut | 6 | 6 | 0 (pas) |
| Peluru umban | 3 | 3 | 0 (pas) |
| Panji | 45 | 45 | 0 (pas) |
| Tunggangan | 50 | 50 | 0 (pas) |
| Zirah kuda | 34 | 34 | 0 (pas) |
| Ternak | 4 | 4 | 0 (pas) |
| **Total** | 1239 | 1239 | 0 (pas) |

## 2. Sebaran tier

| Tier | Solmar | Target | Selisih |
|---|---:|---:|---:|
| T1 | 162 | 184 | kurang 22 |
| T2 | 217 | 180 | +37 (lebih) |
| T3 | 213 | 171 | +42 (lebih) |
| T4 | 233 | 190 | +43 (lebih) |
| T5 | 209 | 132 | +77 (lebih) |
| T6 | 201 | 185 | +16 (lebih) |

## 3. Item khas per kerajaan

| Kerajaan (padanan) | T1 | T2 | T3 | T4 | T5 | T6 | Total | Target | Selisih |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Aurelia (Empire) | 13 | 22 | 27 | 30 | 34 | 36 | 162 | 195 | kurang 33 |
| Brevand (Vlandia) | 8 | 16 | 23 | 29 | 37 | 36 | 149 | 194 | kurang 45 |
| Qazari (Aserai) | 20 | 24 | 33 | 30 | 26 | 26 | 159 | 197 | kurang 38 |
| Gaeloc (Battania) | 22 | 26 | 23 | 28 | 27 | 20 | 146 | 176 | kurang 30 |
| Volgrad (Sturgia) | 12 | 19 | 29 | 26 | 29 | 25 | 140 | 156 | kurang 16 |
| Khorgan (Khuzait) | 17 | 21 | 24 | 23 | 22 | 21 | 128 | 137 | kurang 9 |
| Skarheim (Nord, tanpa angka; disamakan dengan Sturgia) | 21 | 19 | 19 | 21 | 22 | 20 | 122 | 156 | kurang 34 |

Item netral yang dipakai semua kerajaan: 229 (termasuk 45 panji).

## 4. Slot kosong per kerajaan

Angka = jumlah item khas T1/T2/T3/T4/T5/T6.

| Kerajaan | helm | zirah badan | senjata | perisai | jubah/bahu | pelindung tangan | pelindung kaki | zirah kuda |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Aurelia | 4/7/5/4/8/6 | 4/5/5/7/7/8 | 2/5/9/10/9/12 | 2/2/2/2/2/2 | 0/1/2/2/4/4 | 0/1/1/0/1/1 | 1/0/1/2/1/1 | 0/0/1/1/1/1 |
| Brevand | 4/4/4/5/7/9 | 4/4/5/4/8/6 | 0/3/7/10/7/8 | 0/1/2/2/3/4 | 0/2/2/2/3/3 | 0/0/1/2/2/1 | 0/0/0/0/2/2 | 0/1/1/1/2/1 |
| Qazari | 4/5/6/9/6/6 | 6/6/7/6/4/5 | 5/6/10/7/9/7 | 2/2/2/3/1/2 | 2/1/2/2/2/2 | 0/1/1/0/0/1 | 1/1/1/0/0/1 | 0/1/1/0/1/1 |
| Gaeloc | 4/6/5/7/6/7 | 4/6/6/5/6/5 | 6/7/6/8/8/4 | 2/1/1/1/1/1 | 2/3/2/2/2/1 | 1/0/0/1/1/0 | 1/1/0/1/1/1 | 1/1/1/1/0/0 |
| Volgrad | 6/6/8/6/4/5 | 4/3/5/5/5/6 | 0/5/8/7/9/7 | 1/2/2/2/4/2 | 0/1/2/2/3/2 | 1/0/0/1/1/0 | 0/1/2/0/1/1 | 0/0/1/1/1/1 |
| Khorgan | 6/4/7/5/4/4 | 4/5/5/5/5/5 | 2/4/5/6/7/6 | 1/1/1/1/1/1 | 2/2/2/2/1/1 | 0/1/1/1/0/1 | 1/1/1/0/0/0 | 0/1/0/1/1/1 |
| Skarheim | 4/5/5/5/5/6 | 6/5/4/4/5/5 | 5/5/6/5/6/5 | 1/1/1/2/1/1 | 2/1/2/2/2/2 | 0/0/1/0/1/1 | 1/0/0/2/1/0 | 1/1/0/1/0/0 |

## 5. Tunggangan

| Kerajaan | Beban | Biasa | Perang | Bangsawan | Unta |
|---|---:|---:|---:|---:|---:|
| Aurelia | **0** | 3 (T2, T3, T4) | 3 (T4, T5, T6) | **0** | **0** |
| Brevand | **0** | 4 (T2, T3, T4, T5) | 3 (T4, T5, T6) | **0** | **0** |
| Qazari | **0** | 2 (T3, T4) | 3 (T3, T4, T5) | 2 (T5, T6) | 3 (T3, T4, T5) |
| Gaeloc | **0** | 3 (T1, T2, T3) | 2 (T4, T5) | **0** | **0** |
| Volgrad | **0** | 3 (T2, T3, T4) | 3 (T4, T5, T6) | **0** | **0** |
| Khorgan | **0** | 4 (T1, T2, T3, T4) | 2 (T3, T5) | 2 (T5, T6) | **0** |
| Skarheim | **0** | 2 (T1, T2) | 1 (T5) | **0** | **0** |
| Netral | 4 (T1, T2) | 4 (T1, T2, T3) | **0** | **0** | - |

Belum punya `mountClass`: mount_mule, mount_rouncy, mount_steppe, mount_destrier.

## 6. Pohon pasukan

| Kerajaan | Reguler | Cabang reguler di puncak | Bangsawan | Mariner | Milisi/warga/karavan | Faksi minor | Tentara bayaran | Bandit |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Aurelia | 21 (T1–T5) | shield, shock, cavalry, archer, crossbow, skirmisher | 5 (T2–T6) | 3 (T3–T5) | 8 | 12 | 3 | 6 |
| Brevand | 21 (T1–T5) | shield, shock, cavalry, archer, crossbow, skirmisher | 5 (T2–T6) | 3 (T3–T5) | 5 | 6 | 6 | 3 |
| Qazari | 21 (T1–T5) | shield, shock, cavalry, archer, skirmisher, horse_archer | 5 (T2–T6) | 3 (T3–T5) | 5 | 9 | 3 | 6 |
| Gaeloc | 18 (T1–T5) | shield, shock, cavalry, archer, skirmisher | 5 (T2–T6) | 3 (T3–T5) | 5 | 3 | 2 | 3 |
| Volgrad | 18 (T1–T5) | shield, shock, cavalry, archer, skirmisher | 5 (T2–T6) | 3 (T3–T5) | 5 | 6 | 0 | 0 |
| Khorgan | 21 (T1–T5) | shield, shock, cavalry, archer, skirmisher, horse_archer | 5 (T2–T6) | 0 (-) | 5 | 3 | 1 | 3 |
| Skarheim | 18 (T1–T5) | shield, shock, cavalry, archer, skirmisher | 5 (T2–T6) | 3 (T3–T5) | 5 | 3 | 2 | 3 |

## 7. Keragaman bentuk saat ini

Keluarga = rancangan berbeda di data. Mesh = bentuk 3D yang benar-benar dibedakan saat dipakai. Ikon = gambar berbeda di toko dan tas.

| Kategori | Item | Keluarga | Mesh 3D | Ikon |
|---|---:|---:|---:|---:|
| weapon | 336 | 101 | 19 | 22 |
| shield | 82 | 17 | 7 | 5 |
| head | 256 | 60 | 12 | 7 |
| body | 243 | 59 | 7 | 6 |
| cape | 91 | 19 | 3 | 3 |
| hands | 35 | 13 | 3 | 3 |
| legs | 39 | 18 | 3 | 3 |
| mount | 50 | 23 | 4 | 4 |
| harness | 34 | 11 | 2 | 2 |

## 8. Validasi skema

| Aturan | Temuan | Contoh |
|---|---:|---:|
| visualSpec | 1235 | sword_rusty bentuk dan material belum ditetapkan; sword_militia bentuk dan material belum ditetapkan; spathion_plain bentuk dan material belum ditetapkan |
| harga | 1 | stones_pouch 0.10x nilai tengah weapon T1 |
| pohon pasukan | 0 | - |

## 9. Kekurangan yang ditemukan

### Kritis (17)

- **Aurelia**: tidak membuat busur sendiri, padahal dipakai 5 prajurit (T2, T3, T4, T5); tidak membuat tombak sendiri, padahal dipakai 1 prajurit (T2); tidak membuat kapak satu tangan sendiri, padahal dipakai 1 prajurit (T5).
- **Brevand**: tidak ada senjata khas T1; tidak ada perisai khas T1; tidak membuat tombak sendiri, padahal dipakai 2 prajurit (T1, T2); tidak membuat busur sendiri, padahal dipakai 3 prajurit (T3, T4, T5); tidak membuat lembing sendiri, padahal dipakai 3 prajurit (T3, T4, T5).
- **Qazari**: tidak membuat tombak sendiri, padahal dipakai 1 prajurit (T2).
- **Gaeloc**: tidak ada kuda perang/bangsawan khas T6; tidak membuat tombak kavaleri sendiri, padahal dipakai 3 prajurit (T3, T4, T5).
- **Volgrad**: tidak ada senjata khas T1.
- **Khorgan**: tidak ada kuda perang/bangsawan khas T4; tidak membuat lembing sendiri, padahal dipakai 3 prajurit (T3, T4, T5).
- **Skarheim**: tidak ada kuda perang/bangsawan khas T4, T6; tidak membuat busur sendiri, padahal dipakai 5 prajurit (T2, T3, T4, T5); tidak membuat tombak kavaleri sendiri, padahal dipakai 3 prajurit (T3, T4, T5).

### Sedang (19)

- **Aurelia**: tidak punya kategori Noble Mount T5–T6; tidak ada hewan beban khas; memakai yang netral; tombak kavaleri khas bolong untuk prajurit T2.
- **Brevand**: tidak punya kategori Noble Mount T5–T6; tidak ada hewan beban khas; memakai yang netral; busur silang khas bolong untuk prajurit T2, T3; tombak kavaleri khas bolong untuk prajurit T2.
- **Qazari**: tidak ada unta beban; hanya bagal dan kuda beban netral.
- **Gaeloc**: tidak punya kategori Noble Mount T5–T6; tidak ada hewan beban khas; memakai yang netral.
- **Volgrad**: tidak punya kategori Noble Mount T5–T6; tidak ada hewan beban khas; memakai yang netral; kapak satu tangan khas bolong untuk prajurit T1; busur khas bolong untuk prajurit T2.
- **Khorgan**: tidak ada hewan beban khas; memakai yang netral; tombak khas bolong untuk prajurit T1, T2; busur khas bolong untuk prajurit T3.
- **Skarheim**: tidak punya kategori Noble Mount T5–T6; tidak ada hewan beban khas; memakai yang netral.

### Ringan (18)

- **Aurelia**: tidak ada pelindung tangan khas T4; tidak ada pelindung kaki khas T2.
- **Brevand**: tidak ada pelindung tangan khas T2; tidak ada pelindung kaki khas T1, T2, T3, T4.
- **Qazari**: tidak ada pelindung tangan khas T4, T5; tidak ada pelindung kaki khas T4, T5; tidak ada zirah kuda khas T4.
- **Gaeloc**: tidak ada pelindung tangan khas T2, T3, T6; tidak ada pelindung kaki khas T3; tidak ada zirah kuda khas T5, T6.
- **Volgrad**: tidak ada pelindung tangan khas T2, T3, T6; tidak ada pelindung kaki khas T1, T4.
- **Khorgan**: tidak ada pelindung tangan khas T5; tidak ada pelindung kaki khas T4, T5, T6; tidak ada zirah kuda khas T3.
- **Skarheim**: tidak ada pelindung tangan khas T2, T4; tidak ada pelindung kaki khas T2, T3, T6; tidak ada zirah kuda khas T3, T5, T6.
