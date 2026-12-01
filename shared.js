export const MATCH_SECONDS = 180;
export const HEAL_CHARGES = 3;
export const CHARACTERS = [
  {
    id:"mizu",name:"MIZU",rarity:"Ender",unlockTrophies:0,hp:1420,damage:11,speed:3.7,color:"#4bcce8",accent:"#b7f7ff",shape:"abyss",voicePitch:118,flight:false,
    voiceLines:["Dalgalar benimle!","Çok yavaşsın!","Derinliğin gücünü hisset!","Bu akıntıdan kaçamazsın!","Şimdi dibe bat!"],superShout:"YAAAAH!",
    role:"Dalgıç",description:"Zırhlı çene, uzun kuyruk ve basınç çekirdeği.",
    skills:[
      {name:"Basınç Isırığı",icon:"◈",damage:46,cooldown:7,range:2.2,effect:"bite"},
      {name:"Gelgit Atılımı",icon:"➤",damage:64,cooldown:12,range:3.0,effect:"dash"},
      {name:"Derinlik Dalgası",icon:"◉",damage:79,cooldown:18,range:3.8,effect:"wave"},
      {name:"Leviathan Işını",icon:"✦",damage:106,cooldown:27,range:6.2,effect:"beam"}
    ]
  },
  {
    id:"brik",name:"BRIK",rarity:"Süper Ender",unlockTrophies:250,hp:1680,damage:9,speed:2.65,color:"#9a83ed",accent:"#ded5ff",shape:"bastion",voicePitch:82,flight:false,
    voiceLines:["Beni yerimden oynatamazsın!","Bu duvarı aşamazsın!","Şimdi gücümü hissedeceksin!","Sarsılmaya hazır ol!","Yıkılmaz iradem var!"],superShout:"HUUUAAA!",
    role:"Ağır Tank",description:"Taş kabuk, dev çekiç kolu ve kristal zırh.",
    skills:[
      {name:"Sismik Yumruk",icon:"✊",damage:53,cooldown:8,range:2.3,effect:"slam"},
      {name:"Duvar Koşusu",icon:"⬟",damage:68,cooldown:13,range:2.8,effect:"dash"},
      {name:"Kristal Kubbe",icon:"⬡",damage:0,cooldown:19,range:0,effect:"shield"},
      {name:"Yer Kıran",icon:"✹",damage:119,cooldown:29,range:3.6,effect:"quake"}
    ]
  },
  {
    id:"pyro",name:"PYRO",rarity:"Ender",unlockTrophies:600,hp:1290,damage:14,speed:3.55,color:"#ff754e",accent:"#ffd28b",shape:"cinder",voicePitch:145,flight:false,
    voiceLines:["Alevler yükseliyor!","Daha yeni ısınıyorum!","Ateşin gücünü gör!","Kıvılcımlardan kaçamazsın!","Her şeyi küle çevireceğim!"],superShout:"YAAAAAA!",
    role:"Alev Avcısı",description:"Tek devasa metal kol, lav plakaları ve kor boynuzları.",
    skills:[
      {name:"Köz Pençesi",icon:"✧",damage:48,cooldown:7,range:2.25,effect:"claw"},
      {name:"Alev Sıçrayışı",icon:"♨",damage:72,cooldown:12,range:3.5,effect:"dash"},
      {name:"Kor Halkası",icon:"◎",damage:86,cooldown:18,range:3.4,effect:"burst"},
      {name:"Magma Topu",icon:"●",damage:123,cooldown:28,range:6.5,effect:"projectile"}
    ]
  },
  {
    id:"moss",name:"MOSSBACK",rarity:"Süper Ender",unlockTrophies:1000,hp:1580,damage:10,speed:2.95,color:"#79c879",accent:"#d1f3a1",shape:"thorn",voicePitch:96,flight:false,
    voiceLines:["Doğa benimle savaşıyor!","Köklerimden kaçamazsın!","Orman seni unutmayacak!","Her hatanın bedeli var!","Dikenlerim seni durduracak!"],superShout:"GRAAAAA!",
    role:"Kök Muhafızı",description:"Kabuklu böcek gövdesi, sarmaşık zırh ve kemiksi kollar.",
    skills:[
      {name:"Kök Tokadı",icon:"♣",damage:44,cooldown:7,range:2.4,effect:"claw"},
      {name:"Sarmaşık Kapanı",icon:"⌘",damage:61,cooldown:12,range:4.2,effect:"snare"},
      {name:"Diken Zırhı",icon:"✣",damage:0,cooldown:18,range:0,effect:"shield"},
      {name:"Orman Çöküşü",icon:"❖",damage:112,cooldown:27,range:3.7,effect:"quake"}
    ]
  },
  {
    id:"zeph",name:"ZEPH",rarity:"Ender",unlockTrophies:1600,hp:1180,damage:12,speed:4.25,color:"#e8c65c",accent:"#fff0ad",shape:"mantis",voicePitch:172,flight:true,
    voiceLines:["Rüzgârı yakalayamazsın!","Gökyüzü benim alanım!","Hızımı görebiliyor musun!","Bir hamle yeter!","Şimdi göğe yüksel!"],superShout:"SHAAAAA!",
    role:"Hava Avcısı",description:"Yüzen metal manta, tırpan uzuvlar ve itici motorlar.",
    skills:[
      {name:"Hava Tırpanı",icon:"⌁",damage:47,cooldown:7,range:2.7,effect:"claw"},
      {name:"Jet Atılımı",icon:"➶",damage:68,cooldown:11,range:3.8,effect:"dash"},
      {name:"Fırtına Halkası",icon:"⟲",damage:84,cooldown:17,range:4.2,effect:"wave"},
      {name:"Gök Gürültüsü",icon:"ϟ",damage:114,cooldown:26,range:5.8,effect:"beam",flight:true}
    ]
  },
  {
    id:"wisp",name:"WISP",rarity:"Efsanevi",unlockTrophies:null,hp:1260,damage:13,speed:3.8,color:"#a98cff",accent:"#e4d9ff",shape:"specter",voicePitch:132,flight:true,
    voiceLines:["Beni asla göremezsin!","Boşluk seni fark etti!","Bir gölgeyi yakalayamazsın!","Sislerin içinde kaybol!","Yok oluş benim sanatım!"],superShout:"VAAAAAA!",
    role:"Ruh Makinesi",description:"Yüzen hayalet çekirdek, akrep kuyruğu ve kayıp zırh parçaları.",
    skills:[
      {name:"Faz Pençesi",icon:"◇",damage:53,cooldown:7,range:2.5,effect:"claw"},
      {name:"Hayalet Sıçrayış",icon:"⋈",damage:70,cooldown:12,range:3.5,effect:"dash",flight:true},
      {name:"Ruh Yankısı",icon:"◉",damage:90,cooldown:18,range:4.0,effect:"wave"},
      {name:"Boşluk Yarığı",icon:"✧",damage:132,cooldown:29,range:6.8,effect:"beam"}
    ]
  }
  ,{
    id:"aydinlatici",name:"AYDINLATICI BÖCEK",rarity:"Efsanevi",unlockTrophies:null,hp:1360,damage:42,speed:3.55,color:"#e6bd45",accent:"#fff3a6",shape:"beetle",voicePitch:124,flight:false,
    voiceLines:["Hedef kilitlendi!","Gökyüzü desteği geliyor!","Işıklar üzerimde!","Bombalar hazır!","Hava desteği!"],superShout:"FÜZELERİ GÖNDER!",
    role:"Hava Desteği",description:"Başının üstündeki F-16 ile bomba bırakır; süperinde beş güçlü füze yollar.",
    skills:[
      {name:"F-16 Bombası",icon:"✈",damage:42,cooldown:1,range:5.7,effect:"airstrike"},
      {name:"Kanat Desteği",icon:"➤",damage:55,cooldown:12,range:3.2,effect:"dash"},
      {name:"Hedef İşaretle",icon:"◎",damage:70,cooldown:18,range:5.5,effect:"mark"},
      {name:"Beşli Füze",icon:"🚀",damage:95,cooldown:27,range:7,effect:"missiles"}
    ]
  }
];


export const MAPS = [
  {id:"reef",name:"ABYSS REEF",subtitle:"Sunken arena",sky:"#081c2a",glow:"#287d91",floor:"#183b4a",accent:"#70e3ee",hazard:"#4bcce8"},
  {id:"ember",name:"EMBER SHRINE",subtitle:"Ash and fire",sky:"#2a100d",glow:"#a84429",floor:"#48251d",accent:"#ff9860",hazard:"#ff754e"},
  {id:"neon",name:"NEON RIFT",subtitle:"Electric night",sky:"#140d2b",glow:"#7044bf",floor:"#2b1d4c",accent:"#c6a0ff",hazard:"#a98cff"},
  {id:"grove",name:"SKY GARDEN",subtitle:"Ancient canopy",sky:"#10251f",glow:"#3e805d",floor:"#254b3b",accent:"#c1e88b",hazard:"#79c879"},
  {id:"crystal",name:"CRYSTAL PIT",subtitle:"Frozen prism",sky:"#101b31",glow:"#4d78ae",floor:"#263b5d",accent:"#a6e6ff",hazard:"#7dc6ff"}
];

export const SKINS = [
  {id:"classic",name:"ORIGINAL",costCoins:0,costGems:0,color:null,accent:null},
  {id:"gilded",name:"GILDED",costCoins:450,costGems:0,color:"#e7b84f",accent:"#fff0a5"},
  {id:"frost",name:"FROSTBYTE",costCoins:0,costGems:35,color:"#7dc9e9",accent:"#e5fbff"},
  {id:"nova",name:"NOVA",costCoins:650,costGems:0,color:"#bb83ef",accent:"#f5d8ff"},
  {id:"inferno",name:"INFERNO",costCoins:0,costGems:55,color:"#f06a4f",accent:"#ffe0a0"}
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
