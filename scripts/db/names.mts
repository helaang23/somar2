/** Sound stock of each people: places, given names, houses. Everything on the map is spelled from here. */
export type Cul = 'aurelia' | 'brevand' | 'qazari' | 'gaeloc' | 'volgrad' | 'khorgan' | 'skarheim';
const s = (t: string): string[] => t.split(' ').map((x) => x.replace(/_/g, ' '));
export const SYLLABLES: Record<Cul, { place: { syllables_prefix: string[]; syllables_mid: string[]; syllables_suffix: string[] }; keep: { syllables_prefix: string[]; syllables_suffix: string[] }; male: { syllables_prefix: string[]; syllables_suffix: string[] }; female: { syllables_prefix: string[]; syllables_suffix: string[] }; house: { syllables_prefix: string[]; syllables_suffix: string[] } }> = {
  aurelia: {
    place: { syllables_prefix: s('Aqu Flav Mar Sept Vall Cor Lav Pin Host Ter Fabr Nov Arc Salv Pal Tib'), syllables_mid: s('en in er ell on an'), syllables_suffix: s('ia um is ona aria ium') },
    keep: { syllables_prefix: s('Castrum_ Arx_ Murus_ Turris_ Porta_'), syllables_suffix: s('Novum Corvi Aurea Longa Hiberna Fortis Aquilae Vetus') },
    male: { syllables_prefix: s('Cass Luc Mar Dec Val Aur Sev Quint Tib Fab Oct Jul Cor Ser Gal'), syllables_suffix: s('ius ian us ianus') }, female: { syllables_prefix: s('Hel Aem Oct Val Liv Dom Sab Cor Fla Jun Ter Aur Vit'), syllables_suffix: s('ena ilia avia eria ina itia') },
    house: { syllables_prefix: s('Ost Peth Vor Cors Mar Val Ser'), syllables_suffix: s('ia ra en ini ano') },
  },
  brevand: {
    place: { syllables_prefix: s('Ash Elm Stone Fox Long Hazel Martin Beck Thorn Lark West Cold Brook Apple Raven Swan'), syllables_mid: s('er en ing'), syllables_suffix: s('ford ville field wick mont mere bridge garde') },
    keep: { syllables_prefix: s('Fort- Garde- Mont- Roche- Haut-'), syllables_suffix: s('Clair Royal Vert Rouge Lion Cerf Vaillant Gris') },
    male: { syllables_prefix: s('Al Rol Gui Ber Ed Hugh Thi Gau Ray Os God Rein Am'), syllables_suffix: s('aric and laume trand mund bault tier mond win ard') }, female: { syllables_prefix: s('Is El Ade Mar Ros Ave Cla Beat Mel Gen'), syllables_suffix: s('olde eanor line got amund rice isande ora ette') },
    house: { syllables_prefix: s('Mer Clair Alden Roch Val'), syllables_suffix: s('oc mont ford en court') },
  },
  qazari: {
    place: { syllables_prefix: s('Ain- Bir- Wadi- Tell- Suk- Dar- Umm- Kafr-'), syllables_mid: s('Sa Ra Na Zu Ha Ma Ja Fa Qa La'), syllables_suffix: s('mira had fir wan bil yad khla dir riya sun') },
    keep: { syllables_prefix: s('Qasr_ Hisn- Burj_ Qalat_'), syllables_suffix: s('Al-Nasr Al-Fahd Zubair Marjan Al-Asad Rimal Safwan Al-Badr') },
    male: { syllables_prefix: s('Ta Ha Na Ra Fa Ja Sa Ya Za Ka Ma'), syllables_suffix: s('riq kim dir shid ris mal lim sir hir reem jid') }, female: { syllables_prefix: s('Ya La Za Na Sa Ra Ma Fa Ha'), syllables_suffix: s('smin yla hra dia mira nia ryam tima lima') },
    house: { syllables_prefix: s('Banu- Al-'), syllables_suffix: s('Hulyan Rashid Zahir Marwan Samir Jazira') },
  },
  gaeloc: {
    place: { syllables_prefix: s('Fern Moss Heath Rowan Alder Stag Hollow Briar Sedge Loch Otter Crag Bracken Thistle Heron Holly'), syllables_mid: s('en a'), syllables_suffix: s('moor glen fold brook wick burn cross leigh') },
    keep: { syllables_prefix: s('Dun- Cairn- Tor- Caer-'), syllables_suffix: s('Mor Sgian Bran Liath Righ Fada Conn Eilean') },
    male: { syllables_prefix: s('Cae Con Fin Bra Ru Ai Ea Mur Lor Tad'), syllables_suffix: s('lan all nan airc dan den mon dach can hg') }, female: { syllables_prefix: s('Mae Nia Sio Bri Ais Or Ei Mui Cao Deir'), syllables_suffix: s('ve mh bhan gid ling laith thne reann ilin dre') },
    house: { syllables_prefix: s('fen-'), syllables_suffix: s('Dorn Carrick Lorcan Tarran Brae Munro') },
  },
  volgrad: {
    place: { syllables_prefix: s('Ber Kal Sosn Medv Rech Star Zim Lis Vetr Kamen Sok Orl Gorn Dub Ryb Sol'), syllables_mid: s('in ov en'), syllables_suffix: s('ovka ino sk ov ye itsa evka') },
    keep: { syllables_prefix: s('Kreml- Gora- Tor- Ostrog-'), syllables_suffix: s('Severny Vysoky Cherny Zolot Ledyan Volka Sokol Beloy') },
    male: { syllables_prefix: s('Dmi Vla Bor Ste Yar Mir Rad Sve Kon Rosti Vse'), syllables_suffix: s('tri dimir is pan opolk oslav omir toslav stantin slav volod') }, female: { syllables_prefix: s('Ka Lyu Ol Svet Zor Mil Yel Vas Dar'), syllables_suffix: s('tya dmila ga lana ina ena ilisa ya') },
    house: { syllables_prefix: s('Volk Bel Sever Gorsk Morev'), syllables_suffix: s('ovich ovich ovich ovich ovich') },
  },
  khorgan: {
    place: { syllables_prefix: s('Ak- Kara- Kok- Sary- Altan- Tuz- Bor- Ulu-'), syllables_mid: s('Bu Ta Ku Su Jai To'), syllables_suffix: s('lak qan rgan mak tai la buk') },
    keep: { syllables_prefix: s('Orda- Aul- Qara- Tash-'), syllables_suffix: s('Temir Bori Tulpar Kuray Berkut Arslan Sulde Tobe') },
    male: { syllables_prefix: s('Te Ba Al To Og Ar Ku Jo Bu Se'), syllables_suffix: s('mur tu tan ghrul edei slan bilai chi rilgi') }, female: { syllables_prefix: s('Al Bor Sa Oy Tu Ay Kho Na'), syllables_suffix: s('tani te rnai un rakina lun ran mulun') },
    house: { syllables_prefix: s('Urkh Bork Khong Jal Oir'), syllables_suffix: s('un tai irat air at') },
  },
  skarheim: {
    place: { syllables_prefix: s('Ash Salt Gull Seal Storm Birch Wolf Oar Kelp Sund Haug Frost Stein Tor Eik Lang'), syllables_mid: s('e a'), syllables_suffix: s('vik holt ey strand nes heim dal fjord') },
    keep: { syllables_prefix: s('Brim- Frost- Hrafn- Sker- Jarl-'), syllables_suffix: s('Borg Halla Garð Vakt Klif Tinn Hald Varg') },
    male: { syllables_prefix: s('Hal Tor Sig Ei Rag Gun Bjor Leif Ul As Ing'), syllables_suffix: s('dor sten urd nar nar n ric f mund var') }, female: { syllables_prefix: s('Frey As Sig Ra Gud Ing Hel Thor Yr'), syllables_suffix: s('ja trid rid gna run rid ga dis sa') },
    house: { syllables_prefix: s('Thor Hjal Skar Ulf Grim'), syllables_suffix: s('son son ring son ring') },
  },
};
/** Refuses what no mouth would say: three of a letter, stacked consonants, awkward doubles. */
export function pronounceable(n: string): boolean {
  const w = n.toLowerCase().replace(/[^a-zðæí]/g, ' ');
  return !/(.)\1\1|[bcdfghjklmnpqrstvwxz]{5}|[aeiou]{4}|aa|ii|uu|^.{0,2}$/.test(w);
}
export function combine(a: string, b: string): string { return a.slice(-1).toLowerCase() === b[0].toLowerCase() && !/[- ]$/.test(a) ? a + b.slice(1) : a + b; }

export const SEED_PLACES: Record<Cul, { towns: string[]; castles: string[]; ports: string[]; villages: string[] }> = {
  aurelia: { towns: s('Solmaris Aurelon Vorenum Cassia Valeria Lycaon Syrum'), castles: ['Castrum Ruber', 'Murus Altus', 'Lapis Ver', 'Arx Solis', 'Ferrum Gate'], ports: ['Portus Solis', 'Thalassia', 'Ostium Bay', 'Marmor Dock'], villages: ['Agricola', 'Oliva', 'Vinea', 'Granum', 'Pagus Alba', 'Campo Lapis'] },
  brevand: { towns: s('Brevamont Clermont Aldenford Rochenburg Valville'), castles: ['Garde-Noir', 'Hochburg', 'Ironmont', 'Beauclair Keep', 'Crowned Bridge'], ports: ['Port-Vail', 'Sableharbor', 'Westmere Quay'], villages: s('Oakhill Millford Wheatfield Briarvale Redbarn Greymoor') },
  qazari: { towns: s('Qazariya Al-Samar Zafirad Qazr-el-Nur Dar-Miran'), castles: ['Qasr Al-Hajar', 'Hisn-Raml', 'Burj Al-Sams', 'Qalat Jabal'], ports: s('Mina-Zahir Bandar-Qazar Ras-Al-Malah'), villages: ['Ain-Shams', 'Wadi-Zayt', 'Bahr-Tamr', 'Bir-Safa', 'Suk-Harr', 'Oasis Qir'] },
  gaeloc: { towns: s('Gaeloc Dun-Cairn Glen-Moor Bryn-Loch Tír-Or'), castles: ['Dun-Aran', 'Cairn-Dubh', 'Tor-Gael', 'Loch-Vane Keep'], ports: s('Aber-Moor Inver-Loch Salt-Cairn'), villages: s('Ferna Mossglen Yewbrook Heathfold Birchwick Stonecross') },
  volgrad: { towns: s('Volgrad Severov Belograd Karsensk Ozergrad'), castles: ['Kreml-Zima', 'Tor-Buran', 'Vokov Keep', 'Gora-Zelez'], ports: ['Novoport', 'Ledsk Quay', 'Reka-Mouth'], villages: s('Bereza Lesnoye Zernovka Snezhnaya Volkovka Kholod') },
  khorgan: { towns: s('Khorgan-Or Tengri-Qan Sary-Tai Batu-Uk Kara-Kur'), castles: s('Aul-Tash Qara-Buka Orda-Wall Steppe-Watch'), ports: ['Tuz-Kol'], villages: s('Altai-Camp Yurt-Bashi Kosh-Bulak Sary-Su Ak-Kum At-Yol') },
  skarheim: { towns: s('Skarheim Hrafnvik Gretysfjord Valgarð Kaldvik'), castles: s('Brim-Garð Frost-Halla Sker-Borg Jarl-Stone'), ports: s('Skagvik Oar-Haven Tide-Fjord'), villages: s('Eikholt Sælvik Ash-Cove Salt-Strand Pine-Ridge Long-Pier') },
};

type T = [m: string, f: string];
/** Titles by dignity. `realm` overrides the crown of the three Aurelias. */
export const TITLES: Record<string, { surname: string; ruler: T; consort: T; heir: T; land: T[]; military: string[]; navy: string; captain: string }> = {
  aurelia: { surname: 'Wangsa {n}', ruler: ['Emperor', 'Empress'], consort: ['Sebastokrator', 'Augusta'], heir: ['Caesar', 'Caesarissa'], land: [['Doux', 'Doukissa'], ['Archon', 'Archontissa'], ['Komes', 'Komitissa'], ['Kyrios', 'Kyria']], military: ['Strategos', 'Tagmatarch', 'Centurion', 'Decanus'], navy: 'Navarch', captain: 'Kapitanos' },
  aurelia_north: { surname: 'Wangsa {n}', ruler: ['First Senator', 'First Senator'], consort: ['Augustus', 'Augusta'], heir: ['Proconsul', 'Proconsul'], land: [['Doux', 'Doukissa'], ['Archon', 'Archontissa'], ['Komes', 'Komitissa'], ['Kyrios', 'Kyria']], military: ['Strategos', 'Tagmatarch', 'Centurion', 'Decanus'], navy: 'Navarch', captain: 'Kapitanos' },
  aurelia_west: { surname: 'Wangsa {n}', ruler: ['Imperator-Marshal', 'Imperatrix-Marshal'], consort: ['Dominus', 'Domina'], heir: ['Tribunus', 'Tribuna'], land: [['Doux', 'Doukissa'], ['Archon', 'Archontissa'], ['Komes', 'Komitissa'], ['Kyrios', 'Kyria']], military: ['Strategos', 'Tagmatarch', 'Centurion', 'Decanus'], navy: 'Navarch', captain: 'Kapitanos' },
  brevand: { surname: 'House {n}', ruler: ['High King', 'High Queen'], consort: ['Prince Consort', 'Queen'], heir: ['Crown Prince', 'Crown Princess'], land: [['Duke', 'Duchess'], ['Count', 'Countess'], ['Baron', 'Baroness'], ['Chevalier', 'Dame']], military: ['Marshal', 'Banneret', 'Captain', 'Sergeant'], navy: 'High Admiral', captain: 'Captain' },
  qazari: { surname: '{n}', ruler: ['Sultan', 'Sultana'], consort: ['Emir Consort', 'Sultana Consort'], heir: ['Amir-ul-Ahd', 'Amirat-ul-Ahd'], land: [['Emir', 'Emirah'], ['Wali', 'Waliyah'], ['Qa\'id', 'Qa\'idah'], ['Sayyid', 'Sayyidah']], military: ['Sardar', 'Muqaddam', 'Naqib', 'Faris'], navy: 'Rais al-Bahr', captain: 'Sardar' },
  gaeloc: { surname: 'Klan {n}', ruler: ['Ard Rí', 'Ard Banríon'], consort: ['Rí Consort', 'Banríon'], heir: ['Tánaiste', 'Tánaiste'], land: [['Mormaer', 'Bantiarna'], ['Warden', 'High Chief'], ['Thane', 'Dúnach'], ['Flaith', 'Banflaith']], military: ['Ríoch', 'Taoiseach', 'Spear-Leader', 'Kernsman'], navy: 'Sea-Warden', captain: 'Taoiseach' },
  volgrad: { surname: 'Wangsa {n}', ruler: ['Grand Prince', 'Grand Princess'], consort: ['Prince Consort', 'Princess Consort'], heir: ['Knyazhich', 'Knyazhna'], land: [['Knyaz', 'Knyaginya'], ['Boyar', 'Boyarynya'], ['Voivode', 'Voivodeva'], ['Druzhina Noble', 'Druzhina Noble']], military: ['Tysyatsky', 'Sotnik', 'Desyatnik', 'Ratnik'], navy: 'River-Lord', captain: 'Sotnik' },
  khorgan: { surname: 'Ordu {n}', ruler: ['Great Khan', 'Khatun'], consort: ['Khan Consort', 'Khanum'], heir: ['Jinong', 'Jinong'], land: [['Khan', 'Khanum'], ['Noyan', 'Noyan'], ['Beg', 'Begum'], ['Baghatur', 'Baghatur']], military: ['Tumen-Bashi', 'Mingghan', 'Jaghun', 'Arban'], navy: 'Tumen-Bashi', captain: 'Tarkhan' },
  skarheim: { surname: 'Wangsa {n}', ruler: ['Sea-King', 'Dróttning'], consort: ['Consort', 'Dróttning'], heir: ['Konungsson', 'Konungsdóttir'], land: [['High Jarl', 'High Jarl'], ['Hersir', 'Hersir'], ['Thegn', 'Hirdmann'], ['Herra', 'Frú']], military: ['Stýrimaðr', 'Skeppare', 'Merkismaðr', 'Huscarl'], navy: 'Stýrimaðr', captain: 'Hersir' },
};

type M = [house: string, en: string, ind: string];
/** Five houses to a realm, the ruling one first, each with words for its banner. */
export const HOUSES: Record<string, M[]> = {
  aurelia_north: [['Ostia', 'Law Outlives the Sword', 'Hukum Melampaui Pedang'], ['Corsini', 'Ink Before Iron', 'Tinta Mendahului Besi'], ['Severian', 'We Count Every Vote', 'Setiap Suara Kami Hitung'], ['Fabrian', 'Bread Holds the Wall', 'Roti Menjaga Tembok'], ['Decimus', 'Speak, Then Stand', 'Bicaralah, Lalu Berdiri']],
  aurelia_south: [['Pethra', 'One Crown From Heaven', 'Satu Mahkota dari Langit'], ['Thalassan', 'The Tide Knows Us', 'Pasang Mengenal Kami'], ['Livian', 'Grace Is a Fortress', 'Keanggunan Adalah Benteng'], ['Marmora', 'Carved, Never Broken', 'Terpahat, Tak Terpatahkan'], ['Aurelianus', 'The Old Sun Remembers', 'Surya Lama Mengingat']],
  aurelia_west: [['Voren', 'Spears Carry the Walls', 'Tombak Memikul Tembok'], ['Galerian', 'First Up the Ladder', 'Pertama Menaiki Tangga'], ['Lycaonid', 'March While They Sleep', 'Berbaris Saat Mereka Tidur'], ['Tiberan', 'Dust Is Our Purple', 'Debu Adalah Ungu Kami'], ['Quintar', 'No Step Is Given', 'Selangkah Pun Tak Diberi']],
  brevand: [['de Meroc', 'Iron Does Not Bow', 'Besi Tidak Membungkuk'], ['de Clermont', 'Honour Pays in Full', 'Kehormatan Membayar Lunas'], ['du Valcourt', 'Lances Before Letters', 'Tombak Sebelum Surat'], ['de Rochen', 'Stone Keeps Its Word', 'Batu Menepati Janji'], ['of Aldenford', 'We Hold the Crossing', 'Kami Menjaga Penyeberangan']],
  qazari: [['Banu-Hulyan', 'The Well Is Ours', 'Sumur Ini Milik Kami'], ['Al-Rashid', 'Patience Buys Kingdoms', 'Kesabaran Membeli Kerajaan'], ['Banu-Marwan', 'Wind Bends to Riders', 'Angin Tunduk pada Penunggang'], ['Al-Samir', 'Night Guards the Caravan', 'Malam Menjaga Karavan'], ['Banu-Jazira', 'Salt Seals the Oath', 'Garam Mengikat Sumpah']],
  gaeloc: [['fen-Dorn', 'Roots Break the Stone', 'Akar Menembus Batu'], ['fen-Carrick', 'The Mist Answers Us', 'Kabut Menjawab Kami'], ['fen-Lorcan', 'Silent Bow, Sure Grave', 'Busur Senyap, Bidikan Pasti'], ['fen-Tarran', 'Thunder Walks the Glen', 'Guntur Berjalan di Lembah'], ['fen-Brae', 'No Wall but Kin', 'Tiada Tembok Selain Kerabat']],
  volgrad: [['Volkovich', 'Winter Is Our Ally', 'Musim Dingin Sekutu Kami'], ['Severovich', 'Rivers Choose Their Lords', 'Sungai Memilih Tuannya'], ['Belovich', 'White Snow, Clear Name', 'Salju Putih, Nama Bersih'], ['Gorskovich', 'The Hill Remembers Hunger', 'Bukit Mengingat Lapar'], ['Morevich', 'Ice Bears No Traitor', 'Es Menolak Pengkhianat']],
  khorgan: [['Urkhun', 'The Horizon Is Home', 'Cakrawala Adalah Rumah'], ['Borktai', 'Ten Thousand, One Arrow', 'Sepuluh Ribu, Satu Panah'], ['Khongirat', 'Milk for Friends, Bows for Foes', 'Susu Untuk Kawan, Busur Untuk Lawan'], ['Jalair', 'Never Dismount in Sorrow', 'Jangan Turun Saat Berduka'], ['Oirat', 'The Sky Counts Hooves', 'Langit Menghitung Tapak Kuda']],
  skarheim: [['Thorson', 'Bring Waves, Bring Silver', 'Bawa Ombak, Bawa Perak'], ['Hjalson', 'Oars Up, Fear Down', 'Dayung Naik, Takut Turun'], ['Skarring', 'The Scar Is the Map', 'Bekas Luka Adalah Peta'], ['Ulfson', 'Hunt as One Pack', 'Berburu Sebagai Satu Kawanan'], ['Grimring', 'Laugh at the Storm', 'Tertawalah pada Badai']],
};
