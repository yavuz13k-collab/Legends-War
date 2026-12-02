export const MATCH_SECONDS = 180;
export const HEAL_CHARGES = 3;

export const CHARACTERS = [
  {
    id:"mizu",name:"NORMAL BÖCEK",rarity:"Başlangıç",unlockTrophies:0,hp:1420,damage:11,speed:3.7,color:"#e5a34b",accent:"#ffe0a3",shape:"roach",voicePitch:118,flight:false,
    voiceLines:["Ben bu mutfağın en hızlısıyım!","Vızır vızır geliyorum!","Kabuk sağlam, moral daha sağlam!","Beni yakalayamazsın!","Hadi bakalım!"],superShout:"BÖCEK GÜCÜ!",
    role:"Dengeli",description:"Klasik, çevik ve her mücadeleye hazır başlangıç böceği.",
    skills:[
      {name:"Kabuk Tokadı",icon:"✦",damage:46,cooldown:7,range:2.2,effect:"bite"},
      {name:"Hızlı Kaçış",icon:"➤",damage:64,cooldown:12,range:3.0,effect:"dash"},
      {name:"Vız Vız Dalgası",icon:"◉",damage:79,cooldown:18,range:3.8,effect:"wave"},
      {name:"Kocaman Zıplama",icon:"✧",damage:106,cooldown:27,range:6.2,effect:"beam"}
    ]
  },
  {
    id:"brik",name:"DİVA",rarity:"Süper Ender",unlockTrophies:250,hp:1380,damage:10,speed:3.8,color:"#ed72b9",accent:"#ffe0f2",shape:"diva",voicePitch:150,flight:false,
    voiceLines:["Sahne benim!","Işığı açın, Diva geliyor!","Bu tarzı kimse geçemez!","Harika görünüyorum!","Alkışları duyamıyorum!"],superShout:"DİVA SAHNEDE!",
    role:"Gösteri Yıldızı",description:"Parlak kanatları ve yıldız aksesuarıyla arenanın en gösterişli böceği.",
    skills:[
      {name:"Yıldız Pırıltısı",icon:"✦",damage:49,cooldown:7,range:2.5,effect:"claw"},
      {name:"Podyum Atılımı",icon:"➤",damage:66,cooldown:12,range:3.5,effect:"dash"},
      {name:"Işıltılı Halka",icon:"◎",damage:82,cooldown:18,range:4.2,effect:"wave"},
      {name:"Diva Dalgası",icon:"✧",damage:118,cooldown:28,range:6.1,effect:"beam"}
    ]
  },
  {
    id:"pyro",name:"MİVA",rarity:"Ender",unlockTrophies:600,hp:1290,damage:14,speed:3.55,color:"#ff754e",accent:"#ffd28b",shape:"miva",voicePitch:145,flight:false,
    voiceLines:["Miva geldi, yol ver!","Kıpır kıpır enerji!","Şimdi parlayacağım!","Beni durduramazsın!","Hızımı yakala!"],superShout:"MİVA ZAMANI!",
    role:"Enerjik",description:"Turuncu kabuğu ve kıvılcım desenleriyle hızlı bir arena böceği.",
    skills:[
      {name:"Köz Pençesi",icon:"✧",damage:48,cooldown:7,range:2.25,effect:"claw"},
      {name:"Alev Sıçrayışı",icon:"♨",damage:72,cooldown:12,range:3.5,effect:"dash"},
      {name:"Kor Halkası",icon:"◎",damage:86,cooldown:18,range:3.4,effect:"burst"},
      {name:"Magma Pufu",icon:"●",damage:123,cooldown:28,range:6.5,effect:"projectile"}
    ]
  },
  {
    id:"moss",name:"MUZO",rarity:"Süper Ender",unlockTrophies:1000,hp:1580,damage:9,speed:2.95,color:"#79c879",accent:"#d1f3a1",shape:"muzo",voicePitch:96,flight:false,
    voiceLines:["Muzo burada!","Yaprakların arasından geldim!","Kabuk sağlamdır!","Beni geçmek kolay değil!","Hadi biraz eğlenelim!"],superShout:"MUZO GÜMBÜRTÜSÜ!",
    role:"Dayanıklı",description:"Kalın yeşil kabuğu ve yaprak desenleriyle sağlam bir takım arkadaşı.",
    skills:[
      {name:"Kök Tokadı",icon:"♣",damage:44,cooldown:7,range:2.4,effect:"claw"},
      {name:"Sarmaşık Kapanı",icon:"⌘",damage:61,cooldown:12,range:4.2,effect:"snare"},
      {name:"Diken Kabuğu",icon:"✣",damage:0,cooldown:18,range:0,effect:"shield"},
      {name:"Yaprak Dalgası",icon:"❖",damage:112,cooldown:27,range:3.7,effect:"quake"}
    ]
  },
  {
    id:"zeph",name:"ŞAKİR",rarity:"Ender",unlockTrophies:1600,hp:1180,damage:12,speed:4.25,color:"#e8c65c",accent:"#fff0ad",shape:"shakir",voicePitch:172,flight:true,
    voiceLines:["Şak diye geldim!","Beni gören oldu mu?","Kanatlar hazır!","Hızlı olan kazanır!","Uçuş başlıyor!"],superShout:"ŞAKİR UÇUYOR!",
    role:"Hızlı Uçucu",description:"Hafif kanatlarıyla hızla yer değiştiren sarı bir böcek.",
    skills:[
      {name:"Kanat Çırpışı",icon:"⌁",damage:47,cooldown:7,range:2.7,effect:"claw"},
      {name:"Jet Sıçrayışı",icon:"➶",damage:68,cooldown:11,range:3.8,effect:"dash"},
      {name:"Rüzgâr Halkası",icon:"⟲",damage:84,cooldown:17,range:4.2,effect:"wave"},
      {name:"Gök Gürültüsü",icon:"ϟ",damage:114,cooldown:26,range:5.8,effect:"beam",flight:true}
    ]
  },
  {
    id:"wisp",name:"GÖLGE",rarity:"Efsanevi",unlockTrophies:null,hp:1260,damage:13,speed:3.8,color:"#a98cff",accent:"#e4d9ff",shape:"shade",voicePitch:132,flight:true,
    voiceLines:["Beni bulabilecek misin?","Gölge gibi geçtim!","Pıt diye kayboldum!","Işıklar sönsün!","Yine görünmez oldum!"],superShout:"GÖLGE DALGASI!",
    role:"Gizemli",description:"Mor parıltılı kabuğu ve sessiz kanatlarıyla gizemli bir böcek.",
    skills:[
      {name:"Faz Pençesi",icon:"◇",damage:53,cooldown:7,range:2.5,effect:"claw"},
      {name:"Hayalet Sıçrayış",icon:"⋈",damage:70,cooldown:12,range:3.5,effect:"dash",flight:true},
      {name:"Ruh Yankısı",icon:"◉",damage:90,cooldown:18,range:4.0,effect:"wave"},
      {name:"Boşluk Pırıltısı",icon:"✧",damage:132,cooldown:29,range:6.8,effect:"beam"}
    ]
  },
  {
    id:"aydinlatici",name:"AYDINLATICI BÖCEK",rarity:"Efsanevi",unlockTrophies:null,hp:1360,damage:15,speed:3.55,color:"#e6bd45",accent:"#fff3a6",shape:"beetle",voicePitch:124,flight:false,radio:true,
    voiceLines:["Burayı bi aydınlat hele!","Telsiz çekiyor mu?","Prizma hazır, ekip hazır!","Işıklar üzerimde!","Merkez, parıltı geliyor!"],superShout:"PRİZMA PATLAMASI!",
    role:"Işık Ustası",description:"El telsiziyle ekibi yönlendirir; renkli prizma ışıklarıyla arenayı aydınlatır.",
    skills:[
      {name:"Işık Küresi",icon:"✦",damage:42,cooldown:7,range:5.7,effect:"beam"},
      {name:"Kanat Sıçrayışı",icon:"➤",damage:55,cooldown:12,range:3.2,effect:"dash"},
      {name:"Prizma İşareti",icon:"◎",damage:70,cooldown:18,range:5.5,effect:"mark"},
      {name:"Prizma Dalgası",icon:"✧",damage:95,cooldown:27,range:7,effect:"wave"}
    ]
  },
  {
    id:"kivilcim",name:"KIVILCIM",rarity:"Ender",unlockTrophies:300,hp:1250,damage:8,speed:4.05,color:"#f2d34f",accent:"#fff8b0",shape:"spark",voicePitch:164,flight:false,
    voiceLines:["Çıt çıt, geldim!","Enerjim hiç bitmez!","Kıvılcım saçıyorum!","Hızımı yakala!","Bir tur daha!"],superShout:"ÇITIR ENERJİ!",
    role:"Çevik",description:"Sarı benekli kabuğuyla seri hareket eden minik bir yarışçı.",
    skills:[{name:"Çıtırtı",icon:"✦",damage:45,cooldown:7,range:2.4,effect:"claw"},{name:"Sürat Turu",icon:"➤",damage:62,cooldown:11,range:3.5,effect:"dash"},{name:"Parıltı Çemberi",icon:"◎",damage:78,cooldown:18,range:4,effect:"wave"},{name:"Kıvılcım Yağmuru",icon:"✧",damage:110,cooldown:27,range:5.8,effect:"beam"}]
  },
  {
    id:"minik",name:"MİNİK",rarity:"Ender",unlockTrophies:900,hp:1100,damage:16,speed:4.5,color:"#76d7d0",accent:"#d5fffb",shape:"mini",voicePitch:190,flight:false,
    voiceLines:["Ben küçüğüm ama hızlıyım!","Hop hop!","Beni yakalamak zor!","Minik ama cesur!","Zıp diye geldim!"],superShout:"MİNİK FIRTINA!",
    role:"Çok Hızlı",description:"Küçük gövdesiyle dar aralıklardan kıvrılarak geçen bir böcek.",
    skills:[{name:"Minik Isırık",icon:"◈",damage:40,cooldown:6,range:2,effect:"bite"},{name:"Zıp Zıp",icon:"➤",damage:58,cooldown:10,range:3.4,effect:"dash"},{name:"Baloncuk",icon:"◉",damage:72,cooldown:17,range:4.2,effect:"wave"},{name:"Hız Patlaması",icon:"✧",damage:105,cooldown:26,range:6,effect:"beam"}]
  },
  {
    id:"pasli",name:"PASLI",rarity:"Süper Ender",unlockTrophies:1250,hp:1700,damage:7,speed:2.7,color:"#ad855d",accent:"#f0d0a0",shape:"rust",voicePitch:88,flight:false,
    voiceLines:["Eskiyim ama sağlamım!","Tıkır tıkır çalışıyorum!","Pas tutmam ben!","Biraz yağ lazım!","Kabuğum hâlâ taş gibi!"],superShout:"TIKIR TIKIR!",
    role:"Ağır Kabuk",description:"Kalın, çizgili kabuğu sayesinde dayanıklı bir eski mahalle böceği.",
    skills:[{name:"Kabuk Vuruşu",icon:"✊",damage:50,cooldown:8,range:2.3,effect:"slam"},{name:"Ağır İlerleyiş",icon:"⬟",damage:64,cooldown:13,range:2.8,effect:"dash"},{name:"Metal Kalkan",icon:"⬡",damage:0,cooldown:19,range:0,effect:"shield"},{name:"Yer Sarsıntısı",icon:"✹",damage:116,cooldown:29,range:3.6,effect:"quake"}]
  },
  {
    id:"kral",name:"KRA(L) BÖCEK",rarity:"Efsanevi",unlockTrophies:2000,hp:1500,damage:17,speed:3.2,color:"#e6b94f",accent:"#fff0aa",shape:"king",voicePitch:104,flight:false,
    voiceLines:["Taç bende kalacak!","Kraliyet kabuğu geliyor!","Herkes sıraya!","Benim takımım hızlıdır!","Kral sahaya çıktı!"],superShout:"KRAL GELDİ!",
    role:"Lider",description:"Altın taçlı kabuğuyla takımına moral veren bir arena lideri.",
    skills:[{name:"Taç Sallantısı",icon:"♛",damage:50,cooldown:7,range:2.4,effect:"claw"},{name:"Kraliyet Atılımı",icon:"➤",damage:67,cooldown:12,range:3.2,effect:"dash"},{name:"Taç Kalkanı",icon:"⬡",damage:0,cooldown:18,range:0,effect:"shield"},{name:"Altın Dalga",icon:"✧",damage:125,cooldown:28,range:6.2,effect:"wave"}]
  },
  {
    id:"lokum",name:"LOKUM",rarity:"Efsanevi",unlockTrophies:null,hp:1320,damage:18,speed:3.65,color:"#f5a2ad",accent:"#ffe5cf",shape:"sweet",voicePitch:138,flight:false,
    voiceLines:["Tatlı tatlı geldim!","Lokum gibi hareket!","Biraz renk katalım!","Şeker gibi hızlıyım!","Hadi eğlenelim!"],superShout:"LOKUM PATİRTISI!",
    role:"Destek",description:"Pembe kabuklu, tatlı desenli ve renkli dalgalar kullanan bir böcek.",
    skills:[{name:"Şeker Pırıltısı",icon:"✦",damage:46,cooldown:7,range:2.4,effect:"claw"},{name:"Lokum Zıplayışı",icon:"➤",damage:62,cooldown:12,range:3.3,effect:"dash"},{name:"Şeker Kalkanı",icon:"⬡",damage:0,cooldown:18,range:0,effect:"shield"},{name:"Renk Dalgası",icon:"✧",damage:116,cooldown:27,range:6,effect:"wave"}]
  }
];

export const MAPS = [
  {id:"reef",name:"MUTFAK MEYDANI",subtitle:"Renkli mutfak arenası",sky:"#16314c",glow:"#f1a64f",floor:"#496f44",accent:"#ffe08a",hazard:"#f8c45a"},
  {id:"ember",name:"BALKON BAHÇESİ",subtitle:"Çiçekli balkon yolu",sky:"#23445a",glow:"#f38b56",floor:"#426f4b",accent:"#ffe69b",hazard:"#ffad73"},
  {id:"neon",name:"GECE PAZARI",subtitle:"Neon ışıklı sokak",sky:"#24244f",glow:"#ee70ba",floor:"#38386f",accent:"#f5a8e0",hazard:"#bd91ff"},
  {id:"grove",name:"KANAL PARKI",subtitle:"Yeşil ve kıvrımlı yollar",sky:"#153e35",glow:"#68c97e",floor:"#35684a",accent:"#c4f39a",hazard:"#81e1a3"},
  {id:"crystal",name:"OYUNCAK ATÖLYESİ",subtitle:"Parlak renkli atölye",sky:"#233d61",glow:"#75c5ee",floor:"#3c557e",accent:"#b6ecff",hazard:"#7dcfff"}
];

export const SKINS = [
  {id:"classic",name:"ORİJİNAL",costCoins:0,costGems:0,color:null,accent:null},
  {id:"gilded",name:"ALTIN KABUK",costCoins:450,costGems:0,color:"#e7b84f",accent:"#fff0a5"},
  {id:"frost",name:"BUZ MAVİSİ",costCoins:0,costGems:35,color:"#7dc9e9",accent:"#e5fbff"},
  {id:"nova",name:"NEON",costCoins:650,costGems:0,color:"#bb83ef",accent:"#f5d8ff"},
  {id:"inferno",name:"MERCAN",costCoins:0,costGems:55,color:"#f06a4f",accent:"#ffe0a0"}
];

export function getCharacter(id) {
  return CHARACTERS.find((character) => character.id === id) ?? CHARACTERS[0];
}

export function sanitizeName(value) {
  const cleaned = String(value ?? "Player")
    .normalize("NFKC")
    .replace(/[<>\u0000-\u001f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 16);
  return cleaned || "Player";
}

export function createRoomCode(existingRooms, random = Math.random) {
  for (let attempt = 0; attempt < 10000; attempt += 1) {
    const code = String(100000 + Math.floor(random() * 900000));
    if (!existingRooms.has(code)) return code;
  }
  throw new Error("Could not allocate a room code.");
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function xpForLevel(level) {
  return 100 + Math.max(0, level - 1) * 35;
}
