/** Seventy-eight wanderers. One row: name | m/f | culture | byname en | byname id | craft | words en | words id */
type Skills = Record<string, number>;
/** A craft sets which skills lead; the second number of a role's key skill makes a natural officer. */
export const CRAFTS: Record<string, { role: string | null; skills: Skills; arm: string[] }> = {
  healer: { role: 'surgeon', skills: { medicine: 86, scouting: 42, charm: 46, one_handed: 30 }, arm: ['sword_1h', 'shield'] }, steward: { role: 'quartermaster', skills: { steward: 88, trade: 66, leadership: 48, one_handed: 34 }, arm: ['sword_1h', 'shield'] },
  scout: { role: 'scout', skills: { scouting: 88, riding: 66, bow: 58, athletics: 50 }, arm: ['bow', 'sword_1h'] }, engineer: { role: 'engineer', skills: { engineering: 86, smithing: 62, crossbow: 52, steward: 40 }, arm: ['crossbow', 'mace_1h'] },
  smith: { role: null, skills: { smithing: 88, two_handed: 58, engineering: 44, athletics: 46 }, arm: ['mace_2h', 'axe_1h'] }, blade: { role: null, skills: { one_handed: 90, athletics: 70, tactics: 40, leadership: 44 }, arm: ['sword_1h', 'shield'] },
  breaker: { role: null, skills: { two_handed: 90, athletics: 72, one_handed: 46, leadership: 38 }, arm: ['sword_2h', 'sword_1h'] }, spear: { role: null, skills: { polearms: 88, athletics: 66, one_handed: 48, tactics: 44 }, arm: ['spear', 'shield'] },
  archer: { role: null, skills: { bow: 92, scouting: 52, athletics: 60, one_handed: 36 }, arm: ['bow', 'sword_1h'] }, arbalest: { role: null, skills: { crossbow: 90, engineering: 46, athletics: 48, one_handed: 40 }, arm: ['crossbow', 'sword_1h'] },
  thrower: { role: null, skills: { throwing: 90, athletics: 66, one_handed: 50, scouting: 40 }, arm: ['javelin', 'shield'] }, lancer: { role: null, skills: { riding: 88, polearms: 78, one_handed: 48, leadership: 46 }, arm: ['lance', 'sword_1h'] },
  rider: { role: null, skills: { riding: 90, bow: 78, scouting: 56, tactics: 44 }, arm: ['bow', 'sword_1h'] }, captain: { role: null, skills: { leadership: 84, tactics: 80, one_handed: 58, charm: 46 }, arm: ['sword_1h', 'shield'] },
  rogue: { role: null, skills: { roguery: 88, throwing: 62, charm: 52, athletics: 60 }, arm: ['dagger', 'throwing_knife'] }, trader: { role: null, skills: { trade: 90, charm: 64, steward: 52, riding: 40 }, arm: ['sword_1h', 'dagger'] },
  envoy: { role: null, skills: { charm: 90, leadership: 56, trade: 50, steward: 48 }, arm: ['sword_1h', 'shield'] }, navigator: { role: 'navigator', skills: { shipmaster: 88, mariner: 60, scouting: 54, one_handed: 46 }, arm: ['sword_1h', 'shield'] },
  mate: { role: 'first_mate', skills: { boatswain: 88, mariner: 62, leadership: 50, one_handed: 50 }, arm: ['axe_1h', 'shield'] }, marine: { role: null, skills: { mariner: 90, one_handed: 72, athletics: 60, throwing: 50 }, arm: ['axe_1h', 'throwing_axe'] },
};
const C: Record<string, string> = { A: 'aurelia', B: 'brevand', Q: 'qazari', G: 'gaeloc', V: 'volgrad', K: 'khorgan', S: 'skarheim' };
const ROWS = `
Severa|f|A|the Unsworn|Tanpa Sumpah|captain|My legion was sold to the south by a signature. I kept the standard.|Legiunku dijual ke selatan lewat selembar tanda tangan. Panjinya kusimpan.
Corvin|m|A|of the Aqueduct|dari Saluran Air|engineer|I raised arches for Valerius. Now lords pay me to knock them down.|Aku mendirikan lengkung batu untuk Valerius. Kini para tuan membayarku merobohkannya.
Livia|f|A|the Poulticer|si Peramu|healer|Honey, linen, and a steady hand. Most men live if you do not hurry.|Madu, linen, dan tangan yang tenang. Kebanyakan orang selamat bila kau tak tergesa.
Decian|m|A|Short-Vote|si Suara Tipis|envoy|I lost a senate seat by one vote. I count better these days.|Aku kehilangan kursi senat karena satu suara. Sekarang hitunganku lebih teliti.
Octavian|m|A|the Last Eagle|si Elang Terakhir|spear|I carried a menavlion at the split. Nobody told the front rank it was over.|Aku memanggul menavlion saat mahkota terbelah. Tak ada yang memberi tahu barisan depan bahwa semuanya usai.
Fabia|f|A|Grain-Eye|si Mata Gandum|steward|Show me your stores and I will tell you the day you starve.|Tunjukkan lumbungmu, dan akan kusebut hari kau kelaparan.
Tiberon|m|A|the Doorkeeper|si Penjaga Pintu|blade|Twenty years at one gate. Every thief in Valtarans knows my name.|Dua puluh tahun di satu gerbang. Semua pencuri di Valtarans kenal namaku.
Junara|f|A|Quick-Coin|si Koin Kilat|trader|Oil goes north, fur comes south, and I sleep on the profit.|Minyak ke utara, bulu ke selatan, dan aku tidur di atas labanya.
Galenus|m|A|the Hammer of Lycaon|Palu dari Lycaon|smith|I forged parade armour until a boy died in it. Now I forge armour.|Dulu kutempa zirah pawai sampai seorang bocah gugur memakainya. Kini kutempa zirah sungguhan.
Vitoria|f|A|Two-Shadows|Dua Bayangan|rogue|The Silent Hand trained me. I left by the window.|Tangan Sunyi melatihku. Aku pergi lewat jendela.
Aric|m|B|of the Empty Hall|dari Balai Kosong|lancer|My father wagered our keep on a joust. I was the one riding.|Ayahku mempertaruhkan kastel kami di adu tombak. Akulah penunggangnya.
Rosamund|f|B|Oak-Arm|Lengan Ek|breaker|They said a greatsword was no thing for a miller's girl. They said it once.|Kata mereka pedang besar bukan untuk gadis penggiling. Mereka mengatakannya sekali saja.
Guimond|m|B|the Patient|si Sabar|arbalest|One bolt a minute. One man a bolt. The sum is simple.|Satu baut semenit. Satu orang per baut. Hitungannya mudah.
Clarice|f|B|the Seneschal|si Kepala Rumah|steward|I ran a duke's castle while he ran after hinds.|Aku mengurus kastel seorang duke sementara dia mengejar rusa.
Hughes|m|B|the Penitent|si Penyesal|healer|I took many lives under the oak banner. I am paying them back.|Banyak nyawa kuambil di bawah panji ek. Kini kubayar kembali.
Osric|m|B|Bridge-Ward|Penjaga Jembatan|spear|Six of us held Crowned Bridge till dusk. I still count the planks.|Kami berenam menahan Jembatan Mahkota sampai senja. Papannya masih kuhitung.
Avenor|f|B|the Heraldess|si Juru Lambang|envoy|I know whose grandmother insulted whose. It is worth an army.|Aku tahu nenek siapa menghina siapa. Nilainya setara satu pasukan.
Thibert|m|B|Nail-Biter|si Penggigit Paku|engineer|A trebuchet is only a door that has lost its temper.|Trebuset hanyalah pintu yang kehilangan kesabaran.
Beatrix|f|B|of the Lists|dari Gelanggang|lancer|Banned from three tourneys for winning them.|Dilarang ikut tiga turnamen karena memenangkannya.
Rainald|m|B|Half-Banner|Setengah Panji|captain|My company burned, so I recruit slowly and well.|Kompiku habis terbakar, maka aku merekrut pelan dan cermat.
Samira|f|Q|Star-Reader|si Pembaca Bintang|scout|Sand moves, stars do not. I walk by the honest one.|Pasir berpindah, bintang tidak. Aku berjalan mengikuti yang jujur.
Hakim|m|Q|the Ledger-Prince|Pangeran Buku Besar|trader|I inherited nine camels and a debt. Now I have ninety and own the debt.|Aku mewarisi sembilan unta dan satu utang. Kini untaku sembilan puluh dan utang itu milikku.
Nadira|f|Q|of the White Tent|dari Tenda Putih|healer|The desert closes wounds quickly. I only persuade it to do so cleanly.|Gurun cepat menutup luka. Aku hanya membujuknya agar menutup dengan bersih.
Jalil|m|Q|Twin-Saif|Saif Kembar|blade|The Ghulami bought me at eight. I bought myself at thirty.|Korps Ghulami membeliku saat umur delapan. Aku menebus diriku di umur tiga puluh.
Yasira|f|Q|Dust-Feather|Bulu Debu|thrower|A jarid flies true if you insult the target first.|Jarid terbang lurus kalau sasarannya kau hina dulu.
Karim|m|Q|Camel-Father|Bapak Unta|rider|A horse flatters you. A camel tells the truth.|Kuda menyanjungmu. Unta berkata jujur.
Faryal|f|Q|the Cartographer|si Pembuat Peta|scout|Three sultans asked me for maps. I drew each a different world.|Tiga sultan meminta peta kepadaku. Kugambarkan dunia berbeda untuk masing-masing.
Rashad|m|Q|Water-Judge|Hakim Air|steward|I shared one well among eleven clans for six summers. No blade was drawn.|Kubagi satu sumur untuk sebelas kabilah selama enam musim panas. Tak ada pedang terhunus.
Zahira|f|Q|the Veil|si Cadar|rogue|I have been invited into every treasury I ever emptied.|Aku selalu diundang masuk ke setiap perbendaharaan yang kukosongkan.
Majid|m|Q|Sun-Maul|Palu Surya|breaker|The palace guard has no shields. We were told not to need them.|Pengawal istana tak membawa perisai. Kami diajari untuk tak membutuhkannya.
Brannoc|m|G|Peat-Walker|si Penapak Gambut|scout|The bog speaks. Mostly it says go back.|Rawa itu berbicara. Biasanya ia menyuruh pulang.
Niamh|f|G|Yew-Daughter|Putri Yew|archer|My bow is older than your king. It misses less, too.|Busurku lebih tua dari rajamu. Dan lebih jarang meleset.
Fionnlagh|m|G|the Loud|si Lantang|captain|Half of command is being heard over the rain.|Separuh kepemimpinan adalah terdengar di tengah hujan.
Aisling|f|G|Nettle-Hand|Tangan Jelatang|healer|It stings first. Then it mends. So do I.|Mula-mula perih. Lalu sembuh. Begitu pula aku.
Conlan|m|G|Falx-Brother|Saudara Falx|breaker|There were two of us with one blade. He told me to keep it.|Kami berdua berbagi satu bilah. Dia menyuruhku menyimpannya.
Orlaith|f|G|the Rhymer|si Penyair|envoy|A good insult ends a war. A good song ends a feud.|Hinaan yang bagus mengakhiri perang. Lagu yang bagus mengakhiri dendam.
Tadgh|m|G|Stag-Runner|Pelari Rusa|thrower|I hunted on foot because we ate the horse.|Aku berburu jalan kaki karena kudanya sudah kami makan.
Deirdre|f|G|of the Mist|dari Kabut|rogue|You walked past me twice on the way in here.|Kau melewatiku dua kali sebelum masuk ke sini.
Murdach|m|G|Iron-Bog|Besi Rawa|smith|Our ore comes from the marsh. It remembers how to bend.|Bijih kami dari rawa. Ia ingat cara melentur.
Boryslav|m|V|Bear-Tired|si Lelah Beruang|spear|The bear was tired as well. That is how I won.|Beruangnya juga lelah. Begitulah aku menang.
Katya|f|V|Frost-Eye|si Mata Beku|archer|Breathe out, wait for the snow to settle, let go.|Hembuskan napas, tunggu salju tenang, lepaskan.
Yaropolk|m|V|the Unbowed|si Pantang Tunduk|breaker|My lord asked me to kneel on ice. I asked him to go first.|Tuanku menyuruhku berlutut di atas es. Kupersilakan dia lebih dulu.
Lyudmila|f|V|Stove-Mother|Ibu Tungku|steward|Forty mouths, one winter, no graves. Ask anyone in Kholod.|Empat puluh mulut, satu musim dingin, tanpa satu kubur pun. Tanyalah siapa saja di Kholod.
Radomir|m|V|Log-Splitter|Pembelah Balok|engineer|If it is wood it will hold. If it is stone I will find where it does not.|Kalau kayu, ia akan bertahan. Kalau batu, kucari titik lemahnya.
Svetlana|f|V|the Bone-Setter|si Penyambung Tulang|healer|Bite on this. No, harder.|Gigit ini. Bukan begitu, lebih kuat.
Miroslav|m|V|Sled-Captain|Kapten Kereta Salju|captain|I retreated forty leagues in snow and lost two men and a goose.|Aku mundur empat puluh mil di salju dan hanya kehilangan dua orang dan seekor angsa.
Zorina|f|V|Fox-Fur|Bulu Rubah|trader|Every lady in Valtarans wears an animal I met personally.|Setiap nyonya di Valtarans memakai hewan yang pernah kutemui langsung.
Vsevolod|m|V|Axe-Twice|Dua Kapak|blade|First swing for the shield, second for the argument.|Ayunan pertama untuk perisainya, kedua untuk perdebatannya.
Temur|m|K|the Horseless|Tanpa Kuda|spear|I lost my mare on a bet. I walk until I deserve another.|Kudaku hilang karena taruhan. Aku berjalan sampai pantas punya lagi.
Altani|f|K|Wind-Braid|Kepang Angin|rider|Ride past, shoot back. My mother taught me before I could sew.|Lewati, lalu panah ke belakang. Ibuku mengajariku sebelum aku bisa menjahit.
Batuhan|m|K|Nine-Tents|Sembilan Tenda|captain|I led a hundred men and never raised my voice. The drum did that.|Aku memimpin seratus orang tanpa meninggikan suara. Genderang yang melakukannya.
Sarnai|f|K|Milk-Tea|Teh Susu|steward|A camp that packs in a minute never burns in one.|Kemah yang bisa dilipat semenit takkan terbakar dalam semenit.
Jochan|m|K|the Tracker|si Pelacak|scout|Grass forgets in three days. I read quickly.|Rumput lupa dalam tiga hari. Aku membaca dengan cepat.
Oyrun|f|K|Lance-Song|Nyanyian Tombak|lancer|Hold it loosely. The horse does the rest.|Pegang longgar saja. Sisanya urusan kuda.
Khojin|f|K|the Exile|si Terbuang|rogue|I stole a khan's hat. It was the principle of the thing.|Aku mencuri topi seorang khan. Ini soal prinsip.
Arslan|m|K|Coal-Hands|Tangan Arang|smith|The steppe has no trees and no ore. So I learned to waste nothing.|Stepa tak punya pohon dan bijih. Maka aku belajar tak membuang apa pun.
Sigurd|m|S|Ash-Beard|Janggut Abu|breaker|A Dane axe wants room. Stand somewhere else.|Kapak Dane butuh ruang. Berdirilah di tempat lain.
Freydis|f|S|Shield-Biter|Penggigit Perisai|blade|I was told to guard the ship. The ship was fine.|Aku disuruh menjaga kapal. Kapalnya baik-baik saja.
Ragnhild|f|S|Law-Speaker|Penutur Hukum|envoy|I know every law of the Thing, and three ways round each.|Aku hafal semua hukum majelis, dan tiga jalan memutarinya.
Eindar|m|S|Salt-Trader|Saudagar Garam|trader|Amber out, silver home, and one good storm to tell of.|Ambar berangkat, perak pulang, dan satu badai bagus untuk diceritakan.
Gudrid|f|S|Herb-Wife|Nyai Jamu|healer|Sea water, seaweed, and a sharp word. Up you get.|Air laut, ganggang, dan kata tajam. Ayo bangun.
Ulfar|m|S|Two-Throw|Dua Lemparan|thrower|The first axe opens the shield. The second is polite enough to wait.|Kapak pertama membuka perisai. Yang kedua cukup sopan untuk menunggu.
#
Haldis|f|S|Star-Oar|Dayung Bintang|navigator|I can smell land two days out. It smells of trouble.|Aku mencium daratan dua hari sebelumnya. Baunya seperti masalah.
Orm|m|S|the Bilge|si Lambung Kapal|mate|A happy crew bails faster. So I make them laugh.|Awak yang gembira menimba lebih cepat. Jadi kubuat mereka tertawa.
Thyra|f|S|Raven-Prow|Haluan Gagak|marine|First over the rail, last back.|Pertama melompati pagar kapal, terakhir kembali.
Nikanor|m|A|the Bay-Pilot|Pandu Teluk|navigator|Every rock in Ostium Bay has my paint on it.|Setiap karang di Teluk Ostium pernah terkena catku.
Thalassa|f|A|Drum-Voice|Suara Genderang|mate|I called the stroke on a dromon for nine years. I still sleep in time.|Sembilan tahun aku mengatur irama dayung di dromon. Tidurku pun masih berirama.
Salman|m|Q|Monsoon-Born|Anak Muson|navigator|The wind keeps a calendar. I merely read it.|Angin punya penanggalan. Aku sekadar membacanya.
Rukhsana|f|Q|the Corsair's Widow|Janda Korsair|marine|I inherited his ship and his enemies. I kept the ship.|Aku mewarisi kapal dan musuhnya. Kapalnya kusimpan.
Cormac|m|G|Skin-Boat|Perahu Kulit|navigator|A curragh floats on dew if you ask it nicely.|Curragh mengapung di atas embun kalau kau minta baik-baik.
Vadim|m|V|Ice-Hook|Kait Es|mate|I have carried a ship overland. Twice in the wrong direction.|Aku pernah memanggul kapal lewat daratan. Dua kali ke arah yang salah.
Marguerite|f|B|the Harbourer|si Penjaga Dermaga|mate|Rope, tar, biscuits, and discipline. In that order.|Tali, ter, biskuit, dan disiplin. Urutannya begitu.
Bertrand|m|B|Deck-Knight|Ksatria Geladak|marine|A knight sinks. So I took the armour off and kept the manners.|Ksatria pasti tenggelam. Jadi zirahnya kulepas, sopan santunnya kusimpan.`;
export interface Wanderer { id: string; name: string; gender: 'male' | 'female'; culture: string; epithet: [string, string]; craft: string; bio: [string, string]; level: number; naval: boolean; skills: Skills; role: string | null }
export function buildWanderers(): Wanderer[] {
  let naval = false;
  const h = (s: string): number => { let v = 11; for (const c of s) v = (v * 33 + c.charCodeAt(0)) >>> 0; return v; };
  return ROWS.trim().split('\n').flatMap((line) => {
    if (line === '#') { naval = true; return []; }
    const [name, g, c, en, ind, craft, bioEn, bioId] = line.split('|');
    if (!bioId || !CRAFTS[craft]) throw new Error(`bad wanderer row: ${line}`);
    const seed = h(name);
    const level = 6 + (seed % 9);
    // Curated chance: the leading craft moves little, the lesser ones more
    const skills = Object.fromEntries(Object.entries(CRAFTS[craft].skills).map(([k, v], i) => [k, Math.max(15, Math.round(v * (0.86 + level * 0.014) + ((h(name + k) % 17) - 8) * (i ? 1 : 0.4)))]));
    return [{ id: `cmp_${name.normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase()}`, name, gender: g === 'f' ? 'female' as const : 'male' as const, culture: C[c], epithet: [en, ind] as [string, string], craft, bio: [bioEn, bioId] as [string, string], level, naval, skills, role: CRAFTS[craft].role }];
  });
}
