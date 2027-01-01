# AUDIT_GAP_REPORT — Sunsplit: Realms of Solmar ("Retaknya Matahari Kembar")

Audit dilakukan terhadap kode di folder ini sebelum pengerjaan Fase 1–5. Angka diukur dari data yang benar-benar dimuat permainan, bukan dari dokumen.
Kolom **Hasil akhir** diisi setelah fase terkait selesai dan diuji.

## 0. Stack dan keputusan dasar

| Hal | Temuan |
| :-- | :-- |
| Repo yang cocok | `helaang23/somar2`. Sembilan kerajaan, tujuh kultur, 14 klan minor, dan 11 bandit di spesifikasi sudah ada di sini. `helaang23/solmar` adalah versi awal yang lebih tua. Proyek Godot di `/home/user` memakai enam kultur, sehingga bukan sasaran spesifikasi ini. |
| Stack | Three.js r188, React 19, TypeScript, Vite 8, Tailwind 4. Tidak ada Godot, jadi "Theme Resource" dipetakan ke token CSS di `src/index.css`. |
| Data | Semua data berupa modul TypeScript; belum ada satu pun berkas JSON data. Fase 1 menambah `src/data/db/*.json` beserta pembuat dan validatornya. |
| Kondisi saat audit | Modul perang (`core/war.ts`) baru terpasang di simulasi. Layar pengepungan, pertemuan, dan Order of Battle belum disambungkan; TypeScript belum bersih. |

### Benturan antar-instruksi dan pilihan yang dipakai

| Topik | Instruksi lama | Instruksi ini | Dipakai |
| :-- | :-- | :-- | :-- |
| Taruhan suara dewan | 0 / 30 / 100 | 0 / 30 / 70 | 0 / 30 / 70 |
| Nasib bangsawan tawanan | pengasingan, bukan eksekusi | eksekusi politik dengan akibat berat | Eksekusi sebagai keputusan politik, tanpa adegan |
| Unit aktif di HP | 120–160 | 40–100 | Bawaan HP 100, dapat dipilih 40–1.000 |
| Kompas di HUD tempur | ada | tanpa minimap | Dihapus, diganti penanda di dunia |
| Peran Navigator dan First Mate | First Mate | keduanya | Keduanya, hanya saat mode laut hidup |

## 1. Ringkasan jumlah data

| Data | Ada | Target | Status | Hasil akhir |
| :-- | --: | --: | :-- | :-- |
| Kerajaan | 9 | 9 | [DONE] | 9 |
| Klan minor | 14 | 14 | [PARTIAL] belum punya pohon pasukan sendiri | 14 + pohon pasukan sendiri |
| Kelompok bandit | 11 | 11 | [PARTIAL] hanya 8 definisi unit | 11, masing-masing punya unit |
| Kota, termasuk pelabuhan | 8 | 53–57 | [MISSING] | 57 (20 pelabuhan) |
| Kastil | 1 + 8 tambahan saat kampanye dibuat | 67–77 | [MISSING] | 72 |
| Desa | 10 | 267–272 | [MISSING] | 270 |
| Definisi pasukan | 199 | 257+ | [PARTIAL] tanpa unit minor, milisi, tentara bayaran, pengawal, tier 0 | 312 |
| Head / Body / Cape / Legs / Hands / Harness | 7 / 6 / 3 / 3 / 3 / 2 | 256 / 243 / 91 / 39 / 35 / 34 | [MISSING] | 256 / 243 / 91 / 39 / 35 / 34 |
| Senjata, semua kelas dan amunisi | 35 | ±360 | [MISSING] | 336 + 24 amunisi |
| Perisai | 4 | 82 | [MISSING] | 82 |
| Tunggangan / hewan | 4 / 0 | 50 / 4 | [MISSING] | 50 / 4 |
| Banner sebagai item | 0 | 45 | [MISSING] | 45, dapat dipasang dan berefek |
| Komoditas | 14 + 2 bahan | 30 + minyak paus + 6 bahan tempa | [PARTIAL] | 32 + 7 bahan |
| Workshop | 6 | 11 | [PARTIAL] tanpa resep masukan–keluaran | 11 dengan masukan dan keluaran pasar |
| Skill / perk | 18 / 90 | 21 / pilihan dua perk tiap 25 poin (11 tingkat) | [PARTIAL] | 21 / 462 (231 pasangan) |
| Peran klan | 4 | 6 | [PARTIAL] | 6 |
| Wanderer | 5 | 78 | [MISSING] | 78 (67 pengembara + 11 rekan awal) |
| Lambung kapal | 6 | 21 + khusus | [MISSING] | 24 |
| Modul kapal / kosmetik | 0 | 56 / 15 | [MISSING] | 56 / 15 |
| Kebijakan | 16 | puluhan, 11 nama wajib | [PARTIAL] | 34 |

## 2. Pilar 1 dan Bagian 2 — karakter

| Poin | Status | Berkas | Rencana | Hasil akhir |
| :-- | :-- | :-- | :-- | :-- |
| Bonus pasif kultur | [DONE] | `data/cultures.ts`, dibaca lewat `feat()` | Tambah bonus laut Skarheim dan pengepungan Aurelia | Tetap ada |
| 6 tahap latar belakang | [DONE] | `data/skills.ts` | — | Tetap ada |
| Wajah, tubuh, rambut, suara, heraldry | [DONE] | `CharacterCreator.tsx`, `three/faceDna.ts` | — | Tetap ada |
| Traits −2..+2 | [PARTIAL] | `gameState.ts`, `dialogue.ts` | Mercy memengaruhi tawanan, jarahan, dan pemberontakan | Selesai |
| Atribut awal 2, +1 fokus per level, +1 atribut per 4 level | [DONE] | `setup.ts`, `gameState.ts` | — | Tetap ada |
| Learn-by-doing dengan batas belajar | [DONE] | `gameState.ts` | — | Tetap ada |
| 21 skill | [MISSING] 3 skill laut | `data/skills.ts` | Mariner, Boatswain, Shipmaster beserta sumber XP | Selesai |
| Pilihan 2 perk tiap 25 poin | [MISSING] | `core/perks.ts` | Tabel perk baru dengan pasangan A/B | Selesai |
| 6 peran klan | [PARTIAL] | `data/skills.ts` | Navigator, First Mate | Selesai |

## 3. Pilar 2 — peta kampanye

| Poin | Status | Berkas | Rencana | Hasil akhir |
| :-- | :-- | :-- | :-- | :-- |
| Peta, bioma, laut, hideout | [DONE], skala kecil | `data/world.ts`, `SolmarEngine.ts` | Dunia diperbesar, permukiman di-instancing | Tetap ada |
| Kalender, cuaca, penuaan | [DONE] | `clock.ts`, `daily.ts`, `dynasty.ts` | — | Tetap ada |
| Kecepatan party | [PARTIAL] | `gameState.speedLines` | Kuda cadangan dan penalti ternak | Selesai |
| Quest dinamis | [PARTIAL] 3 jenis | `core/quests.ts` | Karavan, pemburu liar, latihan, sengketa, tawanan | Selesai |
| Duel bos sarang bandit | [MISSING] | — | Tawaran duel setelah anak buah tumbang | Selesai, diuji di browser |
| Crime rating 3 ambang | [PARTIAL] ambang 30/50 | `TownScreens.tsx`, `actions.ts` | 0–29 / 30–59 / 60+ | Selesai |
| Tap-to-move, pinch, putar, 1x/2x | [DONE] | `inputManager.ts`, `CampaignHUD.tsx` | Tambah Quick Save | Tetap ada |

## 4. Pilar 3 dan 4 — pertempuran, siege, komando

| Poin | Status | Berkas | Rencana | Hasil akhir |
| :-- | :-- | :-- | :-- | :-- |
| Melee dan blok 4 arah, tendang, bash | [DONE] | `SolmarEngine.ts` | — | Tetap ada |
| Kamera orang pertama dan ketiga | [DONE] | `SolmarEngine.ts` | — | Tetap ada |
| Speed bonus, couched lance, brace | [DONE] | `combatMath.ts`, `SolmarEngine.ts` | — | Tetap ada |
| Belati backstab, sling, pike, batu | [PARTIAL] | `data/items.ts` | Kelas senjata dan item baru | Selesai; belati 1,8x dari belakang |
| Kunci target, zoom bidik, sarungkan, jatuhkan senjata | [MISSING] | `inputManager.ts` | Tambah ke pemetaan input | Selesai, tiap tombol diuji di browser |
| Kuda bisa tumbang, charge | [DONE] | `SolmarEngine.ts` | — | Tetap ada |
| Siege: ram, tower, tangga, gerbang ganda, 3 fase | [PARTIAL] mesin ada, layar belum | `war.ts`, `SolmarEngine.ts` | Sambungkan layar kamp | Selesai; bertahan di atas tembok juga diuji |
| Fire Ballista, Fire Mangonel, minyak gerbang | [MISSING] | `war.ts` | Tambah jenis mesin | Fire Ballista dan Fire Onager ada; minyak gerbang memakai batu jatuh |
| Pindah kendali setelah tumbang | [DONE] otomatis | `SolmarEngine.ts` | Pilihan menonton atau percepat | Selesai |
| Gelombang bala bantuan | [PARTIAL] belum pernah dirender | `battleScaleEngine.ts`, `CrowdRenderer.ts` | Uji visual 300/600/1.000 | Selesai; 300 dan 1.000 prajurit dirender |
| Order of Battle, kapten | [PARTIAL] engine ada, layar belum | `SolmarEngine.ts` | Panel OOB, 8 grup | Selesai |
| 8 formasi, 7 perintah, tembak, turun kuda | [DONE] | `battleTactics.ts`, `BattleHUD.tsx` | — | Tetap ada |
| Delegate AI, Transfer Units, multi-pilih | [MISSING] | — | Perintah baru | Selesai |
| Slow motion 0,15x dan drag barisan | [DONE] | `BattleHUD.tsx` | — | Tetap ada |
| Upgrade kavaleri memakai kuda | [PARTIAL] tanpa beda kuda perang | `actions.ts` | Kuda biasa tier 3–4, kuda perang tier 5+ | Selesai |
| Tanpa darah | [DONE] | semua partikel | Pemeriksaan ulang di Fase 5 | Tetap ada |

## 5. Pilar 5, 6, 7 — klan, dinasti, kerajaan

| Poin | Status | Berkas | Rencana | Hasil akhir |
| :-- | :-- | :-- | :-- | :-- |
| Clan tier 0–6 | [DONE] | `gameState.ts` | — | Tetap ada |
| Party klan, 4 perintah | [PARTIAL] logika ada, layar belum | `actions.ts`, `mapAi.ts` | Layar Klan | Selesai |
| Auto-equip | [MISSING] | — | Pemilih perlengkapan sesuai peran | Selesai |
| Army, influence, cohesion | [DONE] | `kingdom.ts` | Tampilkan waktu kumpul | Tetap ada |
| Pendekatan, mahar, pernikahan, anak | [DONE] | `dynasty.ts`, `dialogue.ts` | Pendidikan bertahap | Tetap ada |
| Pewaris saat wafat | [DONE] | `dynasty.ts` | Tambah pensiun sukarela | Tetap ada |
| Vote dewan | [PARTIAL] | `kingdom.ts` | Pengusiran klan, penguasa baru, override | Selesai |
| Kebijakan awal saat proklamasi | [MISSING] | `kingdom.ts` | Pilih 4 | 34 |
| Pemberontak | [PARTIAL] | `daily.ts` | — | Selesai |
| Bangunan, proyek harian | [PARTIAL] | `actions.ts` | Reserve Construction, bangunan tambahan | Selesai |
| Governor | [DONE] | `gameState.ts` | — | Tetap ada |
| Eksekusi politik | [MISSING] | — | Akibat relasi, Honor, Mercy, julukan | Selesai, tanpa adegan |
| Auto-resolve | [DONE] | `battleSim.ts` | — | Tetap ada |

## 6. Pilar 8 — ekonomi dan kota

| Poin | Status | Berkas | Rencana | Hasil akhir |
| :-- | :-- | :-- | :-- | :-- |
| Harga dinamis | [DONE] | `economy.ts` | Seluruh komoditas baru | Tetap ada |
| 11 workshop dengan resep | [PARTIAL] | `data/items.ts` | Resep masukan–keluaran nyata dari pasar | Selesai |
| Karavan | [DONE] | `actions.ts`, `daily.ts` | Rute dan hindari perang di layar | Tetap ada |
| Smelting, refining, forging, stamina, pesanan | [PARTIAL] 3 bahan tetap | `ForgeScreen.tsx`, `actions.ts` | 6 bahan, slider ukuran, pesanan berganti | Selesai |
| Arena dan turnamen 4 babak | [DONE] | `TownScreens.tsx` | Papan klasemen | Tetap ada |
| Papan permainan per kultur | [PARTIAL] satu jenis | `TownScreens.tsx` | Tujuh varian aturan | Selesai |
| Kota yang bisa dijelajahi | [MISSING] | — | Sudah direncanakan dari permintaan sebelumnya | Selesai: 942 distrik, 5.675 warga |

## 7. Bagian 3 — item

| Poin | Status | Rencana | Hasil akhir |
| :-- | :-- | :-- | :-- |
| 18 sub-kelas senjata | [PARTIAL] | Semua kelas dengan panjang, berat, kecepatan, handling | Selesai |
| 5 armor + 4 senjata + 2 kuda | [DONE] | — | Tetap ada |
| Slot banner | [MISSING] | Slot dan efek formasi | Selesai: 15 efek, 3 tingkat |
| Loadout Battle / Civilian / Stealth | [DONE] | — | Tetap ada |
| 6 grup material | [PARTIAL] | Scale dan lamellar | Selesai |
| Quality modifier | [PARTIAL] | Cracked/Rusty → Legendary, ±1,8x harga | Selesai |

## 8. Bagian 4 dan 5 — UI dan kontrol

| Poin | Status | Rencana | Hasil akhir |
| :-- | :-- | :-- | :-- |
| Palet perunggu dan emas | [PARTIAL] warna mendekati | Samakan token: `#161412` 88%, `#C9A45C`, `#7A6035`, `#6FA352`, `#B84A44`, `#E8C56E` | Selesai |
| Serif judul | [PARTIAL] | Berkas font Cinzel dan EB Garamond disimpan di proyek | Selesai |
| Bottom status bar dengan 6 tab bulat | [PARTIAL] sumber daya di atas, 8 tab persegi | Susun ulang | Selesai, 8 tombol karena ada Keluarga dan Ensiklopedia |
| Inventaris 3 kolom, filter cepat, 3D berputar | [DONE] | Kunci item, Jual Semua, slot banner, bar beban | Tetap ada |
| Komparasi otomatis | [DONE] | — | Tetap ada |
| HUD tempur biru vs merah, HP kiri bawah | [PARTIAL] | Pindah posisi, hapus kompas | Selesai |
| Roda perintah | [DONE] | Tambah Delegate dan Transfer | Selesai |
| Tab Fiefs / Clans / Policies / Armies / Diplomacy | [PARTIAL] | Tab Fiefs | Selesai |

## 9. Bagian 6 dan 7 — lore dan dunia hidup

| Poin | Status | Rencana | Hasil akhir |
| :-- | :-- | :-- | :-- |
| Penguasa, wangsa, falsafah 9 kerajaan | [PARTIAL] nama ada, falsafah belum | Teks dan motto | Selesai |
| Senjata dan kapal khas | [PARTIAL] | Masuk katalog item dan kapal | Selesai |
| Gelar terpisah: pemerintahan, lahan, militer, consort, heir | [PARTIAL] satu gelar per kultur | `data/db/titles.json` + `core/titles.ts` | Selesai |
| Julukan dinamis | [PARTIAL] hanya untuk pemain | Lima syarat, juga untuk NPC | Selesai |
| Exonym di dialog | [BUG/STUB] fungsi ada, tidak pernah dipanggil | Rumor kedai | Selesai |
| Nama berlapis | [BUG/STUB] `applyLayeredConquestName` tidak pernah dipanggil | Catat pemilik lebih dari 10 tahun | Selesai |
| Nama pusaka dan kapal | [MISSING] | Generator dan pelacakan | Selesai |
| Filter fonetik | [PARTIAL] | Suku kata per kultur | Selesai |
| Nama ringkas di peta | [PARTIAL] | `[Gelar] [Nama depan]` | Selesai |
| Motto wangsa | [MISSING] | Layar siege dan ensiklopedia | Selesai, juga di tirai pembuka pertempuran |

## 10. Rencana pengerjaan

1. **Fase 1** — `scripts/build-db.mts` membuat `src/data/db/*.json`; `scripts/validate-db.mts` memeriksa ID ganda dan rujukan putus. Data lama tetap memakai ID lama agar simpanan terbuka.
2. **Fase 2** — 21 skill, perk berpasangan, 6 peran, traits, pewarisan.
3. **Fase 3** — dunia besar, resep workshop, quest, kejahatan, eksekusi, kerajaan.
4. **Fase 4** — layar siege, OOB, komando tambahan, galangan kapal.
5. **Fase 5** — token UI, HUD, kontrol, performa, pemeriksaan akhir.

Setiap fase ditutup dengan `npx tsc --noEmit`, `npx tsx scripts/verify.mts`, validator data, dan pemeriksaan di browser.

## 11. Verifikasi akhir

| Pemeriksaan | Hasil |
| :-- | :-- |
| `npx tsc --noEmit`, `npm run build` | Bersih; hanya peringatan ukuran berkas teks di atas 500 kB |
| `npm run validate`, `npm run verify` | Semua lulus |
| Pertahanan benteng | Cacat ditemukan dan diperbaiki: pahlawan mulai di dalam gerbang, pembela kabur terlalu cepat |
| Panji | Cacat ditemukan dan diperbaiki: 45 panji ada di data tetapi tidak dapat dipasang |

Belum terukur: FPS di GPU dan HP asli, karena lingkungan uji hanya punya perender perangkat lunak.
Batas yang disengaja: tekstur dibuat saat permainan berjalan, sehingga kompresi ASTC/ETC2 tidak berlaku.

## 12. Grafis [1]–[31]

Semua angka per preset ada di `src/game/GraphicsProfile.ts`.

Urutan pass: bayangan bertingkat → refleksi air → adegan (MSAA) → SSAO → bright pass dan bloom → berkas cahaya → tone mapping (ACES **atau** Filmic).

| No | Efek | Tempat | Low | Medium | High |
| --: | :-- | :-- | :-- | :-- | :-- |
| [1] | Pustaka noise | `noise.ts` (Perlin, Simplex, Voronoi, fBm + GLSL) | Ya | Ya | Ya |
| [2] | Bump | `models.ts`, dari tinggi tekstur | Ya | Normal | Normal |
| [3] | Subsurface scattering | `SurfaceFx.ts` patchCharacterFx | Mati | Ya | Ya |
| [4] | Ambient occlusion | `bakeOcclusion` + SSAO di `PostPipeline.ts` | Panggang | Panggang | Panggang + SSAO 8 |
| [5] | Roughness | peta ORM per material | Ya | Ya | Ya |
| [6] | Fresnel rim | `SurfaceFx.ts` | Tipis | Ya | Ya |
| [7] | HDRI / IBL | PMREM dari langit prosedural | Ya | Ya | Ya |
| [8] | Bayangan bertingkat | cascade di `SolmarEngine.ts` | 1 | 2 | 3 |
| [9] | Bloom | `PostPipeline.ts` | Mati | Ya | Ya |
| [10] | ACES | bawaan | Ya | Ya | Ya |
| [11] | Kabut tinggi dan jarak | chunk kabut di `SurfaceFx.ts` | Ya | Ya | Ya |
| [12] | Refleksi planar | `WaterSurface.ts` | Tiruan langit | Ya | Ya |
| [13] | Rangka dan LOD | `CharacterRigManager.ts`, `CrowdRenderer.ts` | Ya | Ya | Ya |
| [14] | UV, tiling, mipmap | tekstur prosedural, anisotropi | Ya | Ya | Ya |
| [15] | Normal map | `models.ts`, `TerrainMaterial.ts` | Bump | Ya | Ya |
| [16] | Kubah langit | `SkySystem.ts` | Ya | Ya | Ya |
| [17] | FOV dan near/far adaptif | `LENS`, `CLIP` di `GraphicsProfile.ts` | Ya | Ya | Ya |
| [18] | Parallax | `SurfaceFx.ts`, `TerrainMaterial.ts` | Mati | Ya | Ya |
| [19] | Matahari tunggal | satu sumber dengan [8] | Ya + blob | Ya | Ya |
| [20] | Cahaya panggang | AO per verteks di jalan, arena, gelanggang | Ya | Ya | Ya |
| [21] | Geometri prosedural berbenih | `models.ts`, `Foliage.ts` | Ya | Ya | Ya |
| [22] | Tekstur prosedural | `noise.ts`, `models.ts` | Ya | Ya | Ya |
| [23] | Pelapukan | lumpur, lumut, karat di `SurfaceFx.ts` | Ringan | Ya | Ya |
| [24] | Instancing dan pooling | `CrowdRenderer.ts`, `Particles.ts` | Ya | Ya | Ya |
| [25] | PBR ORM | semua material | Ya | Ya | Ya |
| [26] | Glint | logam, salju, pasir | Mati | Ya | Ya |
| [27] | Rayleigh / Mie | `scatterTable` di `SkySystem.ts` | Mati | Ya | Ya |
| [28] | Partikel GPU | `Particles.ts` | 25% | 60% | 100% |
| [29] | Cahaya volumetrik | mesh berkas atau raymarch | 8 berkas | 14 berkas | Raymarch 6–8 |
| [30] | Filmic | pilihan pengganti [10], tidak menumpuk | Pilihan | Pilihan | Pilihan |
| [31] | Variasi per instance | `iPose` di `CrowdRenderer.ts` | Ya | Ya | Ya |

### Mengukur di Android

1. Aktifkan USB debugging, sambungkan HP, lalu buka `chrome://inspect` di Chrome desktop dan pilih halaman permainan.
2. Panel **Performance**, rekam 10 detik di peta, pertempuran 100 orang, dan pengepungan. Target per frame: 33 ms di Low, 16–22 ms di Medium/High.
3. Bila **Scripting** yang panjang, kecilkan ukuran pertempuran. Bila **GPU** yang panjang, turunkan preset atau skala resolusi.
4. Ulangi setelah 15 menit bermain untuk melihat penurunan akibat panas.
5. Untuk rincian GPU, pakai Android GPU Inspector pada perangkat yang didukung.
