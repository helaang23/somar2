/** Sound stock of each people: places, given names, houses. Everything on the map is spelled from here. */
export type Cul = 'aurelia' | 'brevand' | 'qazari' | 'gaeloc' | 'volgrad' | 'khorgan' | 'skarheim';
const s = (t: string): string[] => t.split(' ').map((x) => x.replace(/_/g, ' '));
export const SYLLABLES: Record<Cul, { place: { syllables_prefix: string[]; syllables_mid: string[]; syllables_suffix: string[] }; keep: { syllables_prefix: string[]; syllables_suffix: string[] }; male: { syllables_prefix: string[]; syllables_suffix: string[] }; female: { syllables_prefix: string[]; syllables_suffix: string[] }; house: { syllables_prefix: string[]; syllables_suffix: string[] } }> = {
  aurelia: {
    place: { syllables_prefix: s('Aqu Flav Mar Sept Vall Cor Lav Pin Host Ter Fabr Nov Arc Salv Pal Tib'), syllables_mid: s('en in er ell on an'), syllables_suffix: s('ia um is ona aria ium') },
    keep: { syllables_prefix: s('Castrum_ Arx_ Murus_ Turris_ Porta_'), syllables_suffix: s('Novum Corvi Aurea Longa Hiberna Fortis Aquilae Vetus') },
    male: { syllables_prefix: s('Cass Luc Mar Dec Val Aur Sev Quint Tib Fab Oct Jul Cor Ser Gal'), syllables_suffix: s('ius ian us ianus') }, female: { syllables_prefix: s('Hel Aem Oct Val Liv Dom Sab Cor Fla Jun Ter Aur Vit'), syllables_suffix: s('ena ilia avia eria ina itia') },
    house: { syllables_prefix: s('Valt Corv Serr Aquil Domit Flavr'), syllables_suffix: s('ar ian ano ari en') },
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

/** Names beyond the sixty the Solmar data gives (arsantara.json): more towns, harbours, keeps and villages in the same tongues. */
export const SEED_PLACES: Record<Cul, { towns: string[]; castles: string[]; ports: string[]; villages: string[] }> = {
  aurelia: { towns: s('Solenna Auvera Domitia Lacerna Calvera Tiveran'), castles: ['Arx Aurea', 'Castrum Corvi', 'Murus Altus', 'Turris Alba'], ports: ['Portus Drava', 'Porta Vesper'], villages: ['Agricola', 'Oliva', 'Vinea', 'Granum', 'Pagus Alba', 'Campo Lapis'] },
  brevand: { towns: s('Clairmont Rochebrune Valombre Hautmarche'), castles: ['Fort Noirmont', 'Fort Hautcerf', 'Garde Rousse', 'Fort Beaulion'], ports: ['Port Merle', 'Port Sable', 'Port Rochelle-Vieux', 'Anse-Claire'], villages: s('Chenebois Moulinet Ferrevoie Laubrais Grandpre Courtavel') },
  qazari: { towns: s('Zafirad Samarqah Dar_Miran Qasr_Amud'), castles: ['Hisn Raml', 'Hisn Najm', 'Burj Safra', 'Qalat Jabal'], ports: ['Marsa Drava', 'Mina Sahran', 'Ras Lulu', 'Mina Zahir'], villages: ['Ain Shams', 'Wadi Zayt', 'Bahr Tamr', 'Bir Safa', 'Suk Harr', 'Wahat Qir'] },
  gaeloc: { towns: s('Dun_Cairn Glenmorrag Bryn_Loch Caer_Lann'), castles: ['Dun Aran', 'Dun Dubh', 'Tor Gael', 'Dun Vane'], ports: ['Aber Moor', 'Aber Derwen', 'Inver Loch', 'Inver Ruadh'], villages: s('Mossglen Yewbrook Heathfold Birchwick Stonecross Fernleigh') },
  volgrad: { towns: s('Jernborg Severnes'), castles: ['Jernhald', 'Tor-Buran', 'Vokovhall', 'Gora-Jern'], ports: ['Novohavn', 'Ledvik'], villages: s('Bereza Lesnoye Zernovka Snezhnaya Volkovka Kholod') },
  khorgan: { towns: s('Tengri_Qan Sarytai Batukhan Kara_Kur'), castles: ['Tash Kale', 'Qara Kale', 'Boz Kale', 'Temir Kale'], ports: ['Tuz Kol', 'Kok Yar'], villages: s('Altai_Kemp Yurtbashi Koshbulak Sarysu Akkum Atyol') },
  skarheim: { towns: s('Hrafnvik Gretysfjord'), castles: ['Frostborg', 'Skerborg', 'Jarlsborg', 'Brimborg'], ports: ['Skagvik', 'Oarhavn', 'Sundvik'], villages: s('Eikholt Saelvik Askevik Saltstrand Furunes Langbrygge') },
};

type T = [m: string, f: string];
/** Titles by dignity. An entry under a realm's own id would override its people's. */
export const TITLES: Record<string, { surname: string; ruler: T; consort: T; heir: T; land: T[]; military: string[]; navy: string; captain: string }> = {
  aurelia: { surname: 'Wangsa {n}', ruler: ['Kaisar', 'Kaisarina'], consort: ['Sebastokrator', 'Augusta'], heir: ['Caesar', 'Caesarissa'], land: [['Doux', 'Doukissa'], ['Archon', 'Archontissa'], ['Komes', 'Komitissa'], ['Kyrios', 'Kyria']], military: ['Strategos', 'Tagmatarch', 'Centurion', 'Decanus'], navy: 'Navarch', captain: 'Kapitanos' },
  brevand: { surname: 'House {n}', ruler: ['King', 'Queen'], consort: ['Prince Consort', 'Queen'], heir: ['Crown Prince', 'Crown Princess'], land: [['Duke', 'Duchess'], ['Count', 'Countess'], ['Baron', 'Baroness'], ['Chevalier', 'Dame']], military: ['Marshal', 'Banneret', 'Captain', 'Sergeant'], navy: 'High Admiral', captain: 'Captain' },
  qazari: { surname: '{n}', ruler: ['Emir', 'Emirah'], consort: ['Emir Consort', 'Emirah Consort'], heir: ['Amir-ul-Ahd', 'Amirat-ul-Ahd'], land: [['Shaykh', 'Shaykhah'], ['Wali', 'Waliyah'], ['Qa\'id', 'Qa\'idah'], ['Sayyid', 'Sayyidah']], military: ['Sardar', 'Muqaddam', 'Naqib', 'Faris'], navy: 'Rais al-Bahr', captain: 'Sardar' },
  gaeloc: { surname: 'Klan {n}', ruler: ['Ard Rí', 'Ard Banríon'], consort: ['Rí Consort', 'Banríon'], heir: ['Tánaiste', 'Tánaiste'], land: [['Mormaer', 'Bantiarna'], ['Warden', 'High Chief'], ['Thane', 'Dúnach'], ['Flaith', 'Banflaith']], military: ['Ríoch', 'Taoiseach', 'Spear-Leader', 'Kernsman'], navy: 'Sea-Warden', captain: 'Taoiseach' },
  volgrad: { surname: 'Wangsa {n}', ruler: ['Grand Prince', 'Grand Princess'], consort: ['Prince Consort', 'Princess Consort'], heir: ['Knyazhich', 'Knyazhna'], land: [['Knyaz', 'Knyaginya'], ['Boyar', 'Boyarynya'], ['Voivode', 'Voivodeva'], ['Druzhina Noble', 'Druzhina Noble']], military: ['Tysyatsky', 'Sotnik', 'Desyatnik', 'Ratnik'], navy: 'River-Lord', captain: 'Sotnik' },
  khorgan: { surname: 'Ordu {n}', ruler: ['Khagan', 'Khatun'], consort: ['Khan Consort', 'Khanum'], heir: ['Jinong', 'Jinong'], land: [['Khan', 'Khanum'], ['Noyan', 'Noyan'], ['Beg', 'Begum'], ['Baghatur', 'Baghatur']], military: ['Tumen-Bashi', 'Mingghan', 'Jaghun', 'Arban'], navy: 'Tumen-Bashi', captain: 'Tarkhan' },
  skarheim: { surname: 'Wangsa {n}', ruler: ['Great Jarl', 'Great Jarl'], consort: ['Consort', 'Frú'], heir: ['Konungsson', 'Konungsdóttir'], land: [['High Jarl', 'High Jarl'], ['Hersir', 'Hersir'], ['Thegn', 'Hirdmann'], ['Herra', 'Frú']], military: ['Stýrimaðr', 'Skeppare', 'Merkismaðr', 'Huscarl'], navy: 'Stýrimaðr', captain: 'Hersir' },
};

type M = [house: string, en: string, ind: string, culture?: Cul];
/** Eight houses to a realm, the ruling one first, each with words for its banner. The first six of each are the clans of the Solmar data. */
export const HOUSES: Record<string, M[]> = {
  aurelia_north: [['Valtar', 'Law Outlives the Sword', 'Hukum Melampaui Pedang'], ['Corvian', 'Ink Before Iron', 'Tinta Mendahului Besi'], ['Serrano', 'We Count Every Vote', 'Setiap Suara Kami Hitung'], ['Aquilar', 'Spears Carry the Walls', 'Tombak Memikul Tembok'], ['Domitar', 'Speak, Then Stand', 'Bicaralah, Lalu Berdiri'], ['Flavran', 'Bread Holds the Wall', 'Roti Menjaga Tembok'], ['Severian', 'First Up the Ladder', 'Pertama Menaiki Tangga'], ['Marmora', 'Carved, Never Broken', 'Terpahat, Tak Terpatahkan']],
  brevand: [['Aurelmont', 'Iron Does Not Bow', 'Besi Tidak Membungkuk'], ['Grisval', 'Honour Pays in Full', 'Kehormatan Membayar Lunas'], ['Rochelune', 'Stone Keeps Its Word', 'Batu Menepati Janji'], ['Montclar', 'Lances Before Letters', 'Tombak Sebelum Surat'], ['Beaufer', 'We Hold the Crossing', 'Kami Menjaga Penyeberangan'], ['Valcoeur', 'The Bell Calls Us Home', 'Lonceng Memanggil Kami Pulang'], ['Tournel', 'One Oath, One Road', 'Satu Sumpah, Satu Jalan'], ['Clairbois', 'Patient as the Vine', 'Sabar Seperti Anggur']],
  qazari: [['Sahran', 'The Well Is Ours', 'Sumur Ini Milik Kami'], ['Qasr', 'Patience Buys Kingdoms', 'Kesabaran Membeli Kerajaan'], ['Barqan', 'Wind Bends to Riders', 'Angin Tunduk pada Penunggang'], ['Hisnar', 'Night Guards the Caravan', 'Malam Menjaga Karavan'], ['Wadira', 'Salt Seals the Oath', 'Garam Mengikat Sumpah'], ['Nujum', 'The Stars Keep the Road', 'Bintang Menjaga Jalan'], ['Marwan', 'Shade Is Shared', 'Keteduhan Itu Dibagi'], ['Zahir', 'Seen From Every Dune', 'Terlihat dari Setiap Bukit Pasir']],
  gaeloc: [['Brennoc', 'Roots Break the Stone', 'Akar Menembus Batu'], ['Caerwyn', 'The Mist Answers Us', 'Kabut Menjawab Kami'], ['Duncraig', 'Silent Bow, Sure Aim', 'Busur Senyap, Bidikan Pasti'], ['Faelan', 'Thunder Walks the Glen', 'Guntur Berjalan di Lembah'], ['Glenmor', 'No Wall but Kin', 'Tiada Tembok Selain Kerabat'], ['Strathen', 'The Stag Stands Last', 'Rusa Berdiri Paling Akhir'], ['Lorcan', 'Quiet Feet, Long Memory', 'Langkah Senyap, Ingatan Panjang'], ['Tarran', 'Oak Before Gold', 'Kayu Ek Mendahului Emas']],
  khorgan: [['Orghun', 'The Horizon Is Home', 'Cakrawala Adalah Rumah'], ['Kharuz', 'Ten Thousand, One Arrow', 'Sepuluh Ribu, Satu Panah'], ['Tengrin', 'The Sky Counts Hooves', 'Langit Menghitung Tapak Kuda'], ['Altun', 'Milk for Friends, Bows for Foes', 'Susu untuk Kawan, Busur untuk Lawan'], ['Borjan', 'Never Dismount in Sorrow', 'Jangan Turun Saat Berduka'], ['Yeke', 'The Felt Remembers', 'Kain Tenda Mengingat'], ['Sarykol', 'Ride Before the Dawn', 'Berkuda Mendahului Fajar'], ['Temurtau', 'Iron Under the Grass', 'Besi di Bawah Rumput']],
  skarheim: [['Hravn', 'Bring Waves, Bring Silver', 'Bawa Ombak, Bawa Perak'], ['Jernhand', 'Winter Is Our Ally', 'Musim Dingin Sekutu Kami', 'volgrad'], ['Skarn', 'The Scar Is the Map', 'Bekas Luka Adalah Peta'], ['Isfjall', 'Ice Bears No Traitor', 'Es Menolak Pengkhianat'], ['Ulvdal', 'Hunt as One Pack', 'Berburu Sebagai Satu Kawanan'], ['Belovar', 'White Snow, Clear Name', 'Salju Putih, Nama Bersih', 'volgrad'], ['Stormr', 'Laugh at the Storm', 'Tertawalah pada Badai'], ['Sokolvar', 'The Hill Remembers Hunger', 'Bukit Mengingat Lapar', 'volgrad']],
};
