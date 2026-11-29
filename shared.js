export const MATCH_SECONDS = 180;
export const CHARACTERS = [
  {
    id:"mizu",name:"MIZU",rarity:"Ender",unlockTrophies:0,hp:6000,damage:10,speed:3.7,color:"#4bcce8",accent:"#b7f7ff",shape:"abyss",
    role:"Dalgıç",description:"Zırhlı çene, uzun kuyruk ve basınç çekirdeği.",
    skills:[
      {name:"Basınç Isırığı",icon:"◈",damage:42,cooldown:7,range:2.2,effect:"bite"},
      {name:"Gelgit Atılımı",icon:"➤",damage:58,cooldown:12,range:3.0,effect:"dash"},
      {name:"Derinlik Dalgası",icon:"◉",damage:72,cooldown:18,range:3.8,effect:"wave"},
      {name:"Leviathan Işını",icon:"✦",damage:96,cooldown:27,range:6.2,effect:"beam"}
    ]
  },
  {
    id:"brik",name:"BRIK",rarity:"Süper Ender",unlockTrophies:250,hp:7600,damage:11,speed:2.65,color:"#9a83ed",accent:"#ded5ff",shape:"bastion",
    role:"Ağır Tank",description:"Taş kabuk, dev çekiç kolu ve kristal zırh.",
    skills:[
      {name:"Sismik Yumruk",icon:"✊",damage:48,cooldown:8,range:2.3,effect:"slam"},
      {name:"Duvar Koşusu",icon:"⬟",damage:62,cooldown:13,range:2.8,effect:"dash"},
      {name:"Kristal Kubbe",icon:"⬡",damage:0,cooldown:19,range:0,effect:"shield"},
      {name:"Yer Kıran",icon:"✹",damage:108,cooldown:29,range:3.6,effect:"quake"}
    ]
  },
  {
    id:"pyro",name:"PYRO",rarity:"Ender",unlockTrophies:600,hp:5700,damage:12,speed:3.55,color:"#ff754e",accent:"#ffd28b",shape:"cinder",
    role:"Alev Avcısı",description:"Tek devasa metal kol, lav plakaları ve kor boynuzları.",
    skills:[
      {name:"Köz Pençesi",icon:"✧",damage:44,cooldown:7,range:2.25,effect:"claw"},
      {name:"Alev Sıçrayışı",icon:"♨",damage:65,cooldown:12,range:3.5,effect:"dash"},
      {name:"Kor Halkası",icon:"◎",damage:78,cooldown:18,range:3.4,effect:"burst"},
      {name:"Magma Topu",icon:"●",damage:112,cooldown:28,range:6.5,effect:"projectile"}
    ]
  },
  {
    id:"moss",name:"MOSSBACK",rarity:"Süper Ender",unlockTrophies:1000,hp:7100,damage:10,speed:2.95,color:"#79c879",accent:"#d1f3a1",shape:"thorn",
    role:"Kök Muhafızı",description:"Kabuklu böcek gövdesi, sarmaşık zırh ve kemiksi kollar.",
    skills:[
      {name:"Kök Tokadı",icon:"♣",damage:40,cooldown:7,range:2.4,effect:"claw"},
      {name:"Sarmaşık Kapanı",icon:"⌘",damage:55,cooldown:12,range:4.2,effect:"snare"},
      {name:"Diken Zırhı",icon:"✣",damage:0,cooldown:18,range:0,effect:"shield"},
      {name:"Orman Çöküşü",icon:"❖",damage:102,cooldown:27,range:3.7,effect:"quake"}
    ]
  },
  {
    id:"zeph",name:"ZEPH",rarity:"Ender",unlockTrophies:1600,hp:5500,damage:9,speed:4.25,color:"#e8c65c",accent:"#fff0ad",shape:"mantis",
    role:"Hava Avcısı",description:"Yüzen metal manta, tırpan uzuvlar ve itici motorlar.",
    skills:[
      {name:"Hava Tırpanı",icon:"⌁",damage:43,cooldown:7,range:2.7,effect:"claw"},
      {name:"Jet Atılımı",icon:"➶",damage:62,cooldown:11,range:3.8,effect:"dash"},
      {name:"Fırtına Halkası",icon:"⟲",damage:76,cooldown:17,range:4.2,effect:"wave"},
      {name:"Gök Gürültüsü",icon:"ϟ",damage:104,cooldown:26,range:5.8,effect:"beam",flight:true}
    ]
  },
  {
    id:"wisp",name:"WISP",rarity:"Efsanevi",unlockTrophies:null,hp:5900,damage:10,speed:3.8,color:"#a98cff",accent:"#e4d9ff",shape:"specter",
    role:"Ruh Makinesi",description:"Yüzen hayalet çekirdek, akrep kuyruğu ve kayıp zırh parçaları.",
    skills:[
      {name:"Faz Pençesi",icon:"◇",damage:48,cooldown:7,range:2.5,effect:"claw"},
      {name:"Hayalet Sıçrayış",icon:"⋈",damage:64,cooldown:12,range:3.5,effect:"dash",flight:true},
      {name:"Ruh Yankısı",icon:"◉",damage:82,cooldown:18,range:4.0,effect:"wave"},
      {name:"Boşluk Yarığı",icon:"✧",damage:120,cooldown:29,range:6.8,effect:"beam"}
    ]
  }
];

export function getCharacter(id) {
  return CHARACTERS.find((character) => character.id === id) ?? CHARACTERS[0];
}

export function sanitizeName(value) {
  const cleaned = String(value ?? "Player")
    .normalize("NFKC")
    .replace(/[<>\\u0000-\\u001f]/g, "")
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
