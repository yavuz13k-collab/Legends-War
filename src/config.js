import { HEAL_CHARGES } from "../shared.js";

export const PROFILE_KEY = "legend-wars-profile-v2";
export const SETTINGS_KEY = "legend-wars-settings-v2";

export const GAME_CONFIG = Object.freeze({
  canvasWidth: 960,
  canvasHeight: 540,
  maxFrameDeltaSeconds: 0.045,
  onlineInputIntervalMs: 66,
  touchFrameRate: 30,
  mediumTouchFrameRate: 40,
  desktopFrameRate: 60,
  healCharges: HEAL_CHARGES
});

export const DEFAULT_BINDINGS = Object.freeze({
  attack: "j", skill0: "q", skill1: "e", skill2: "r",
  skill3: "f", guard: "c", heal: "v", jump: " "
});

export const TEXT = {
  en: {
    splash_subtitle:"THE CURSED ARENA OPENS",splash_tagline:"BUILT TO FIGHT. BORN FROM THE ABYSS.",enter_arena:"ENTER THE ARENA",
    menu_kicker:"ENTER THE FORGOTTEN PIT",menu_desc:"Choose your machine-beast. Master its powers. Fight for the crown.",solo_play:"SOLO BATTLE",online_play:"ONLINE DUEL",season_label:"CURRENT SEASON",
    characters:"BEAST ARMORY",characters_desc:"Select your fighter",pass:"FORGE PASS",pass_desc:"Earn free season rewards",trophy_road:"TROPHY ROAD",trophy_desc:"Claim five milestone prizes",crates:"RELIC VAULT",crates_desc:"Open earned free crates",friends:"FRIENDS",friends_desc:"Find and challenge players",settings:"SETTINGS",settings_desc:"Graphics, effects and language",
    back:"BACK",profile_title:"YOUR PROFILE",display_name:"DISPLAY NAME",avatar:"PROFILE EMBLEM",profile_local_note:"This preview saves your profile on this browser only. Online account sync is not enabled yet.",save_profile:"SAVE PROFILE",
    online_kicker:"TWO FIGHTERS · ONE RING",online_title:"ONLINE DUEL",online_desc:"Create a private room and share its six-digit code with a friend.",room_code:"ROOM CODE",create_room:"CREATE ROOM",join_room:"JOIN ROOM",share_code:"SHARE THIS CODE",copy_code:"COPY CODE",
    armory_title:"BEAST ARMORY",pass_note:"Play matches to earn XP and unlock every reward. No paid track.",pass_progress:"SEASON PROGRESS",trophy_title:"TROPHY ROAD",crate_title:"CRATE VAULT",crate_note:"Crates are earned through matches and progress. No paid random rewards.",
    friends_note:"Friend search, requests, block and report tools need persistent online player accounts. They are not active in this preview yet.",friend_name:"FRIEND USERNAME",friends_coming:"ONLINE FRIENDS — COMING NEXT",
    language:"LANGUAGE",language_desc:"Interface language",graphics:"GRAPHICS QUALITY",graphics_desc:"Lower settings help older devices",render_resolution:"GAME RENDER RESOLUTION",render_resolution_desc:"Auto is recommended; this does not change device display resolution",performance_mode:"SMOOTH MODE",performance_mode_desc:"Reduces particles, glow and rendering cost",effects:"EFFECT INTENSITY",effects_desc:"Keep at least basic hit feedback",low:"Low",medium:"Medium",high:"High",
    sound:"SOUND EFFECTS",sound_desc:"Turkish anime-style character voices and game sounds",music:"AMBIENT MUSIC",music_desc:"Quiet generated arena ambience",camera_shake:"CAMERA SHAKE",shake_desc:"Disable if motion feels uncomfortable",fullscreen:"TOGGLE FULLSCREEN",settings_saved:"Settings saved.",match_found:"MATCH FOUND",match_you:"YOU",match_opponent:"OPPONENT",emotes:"EMOTES",
    controls_title:"CONTROLS",move:"Move",depth:"Move through depth",jump:"Jump / fly",basic_attack:"Basic attack",skills:"Four unique skills",guard_heal:"Guard / heal",leave:"LEAVE",return_menu:"RETURN TO MENU",attack:"ATTACK",guard:"GUARD",heal:"HEAL",
    waiting:"Waiting for your opponent…",connected:"Connected to arena server.",not_connected:"Arena server is offline. The game is still available in solo mode.",invalid_code:"Enter a valid six-digit room code.",room_created:"Room created. Share the code with your friend.",time_up:"Time is up. The fighter with more health wins.",victory:"VICTORY",defeat:"DEFEAT",draw:"DRAW",reward_win:"You earned 110 XP, 25 shards and 20 trophies.",reward_loss:"You earned 45 XP. 10 XP was deducted from your current level progress.",profile_saved:"Profile saved on this browser.",crate_empty:"You do not have this crate yet.",crate_duplicate:"You already own every creature in this crate. Shards were added instead."
  },
  tr: {
    splash_subtitle:"LANETLİ ARENA AÇILIYOR",splash_tagline:"SAVAŞMAK İÇİN YARATILDI. UÇURUMDAN DOĞDU.",enter_arena:"ARENAYA GİR",
    menu_kicker:"UNUTULMUŞ ÇUKURA GİR",menu_desc:"Robot-canavarını seç. Güçlerini öğren. Taç için savaş.",solo_play:"TEK OYUNCULU",online_play:"ÇEVRİMİÇİ DÜELLO",season_label:"MEVCUT SEZON",
    characters:"YARATIK CEPhANELİĞİ",characters_desc:"Savaşçını seç",pass:"DEMİR YOLU",pass_desc:"Ücretsiz sezon ödüllerini kazan",trophy_road:"KUPA YOLU",trophy_desc:"Beş kilometre taşı ödülünü al",crates:"KASA ODASI",crates_desc:"Kazandığın kasaları aç",friends:"ARKADAŞLAR",friends_desc:"Oyuncuları bul ve düello yap",settings:"AYARLAR",settings_desc:"Grafik, efekt ve dil",
    back:"GERİ",profile_title:"PROFİLİN",display_name:"OYUNCU ADI",avatar:"PROFİL SİMGESİ",profile_local_note:"Bu önizleme profilini yalnızca bu tarayıcıya kaydeder. Çevrimiçi hesap eşitlemesi henüz etkin değil.",save_profile:"PROFİLİ KAYDET",
    online_kicker:"İKİ SAVAŞÇI · TEK RİNG",online_title:"ÇEVRİMİÇİ DÜELLO",online_desc:"Özel oda kur ve altı haneli kodu arkadaşınla paylaş.",room_code:"ODA KODU",create_room:"ODA OLUŞTUR",join_room:"ODAYA KATIL",share_code:"BU KODU PAYLAŞ",copy_code:"KODU KOPYALA",
    armory_title:"YARATIK CEPHANELİĞİ",pass_note:"XP kazanmak ve ödülleri açmak için maç yap. Ücretli yol yok.",pass_progress:"SEZON İLERLEMESİ",trophy_title:"KUPA YOLU",crate_title:"KASA ODASI",crate_note:"Kasalar maç ve ilerlemeyle kazanılır. Ücretli rastgele ödül yok.",
    friends_note:"Arkadaş arama, istek, engelleme ve bildirme için kalıcı çevrimiçi oyuncu hesapları gerekir. Bu önizlemede henüz aktif değil.",friend_name:"ARKADAŞ KULLANICI ADI",friends_coming:"ÇEVRİMİÇİ ARKADAŞLAR — YAKINDA",
    language:"DİL",language_desc:"Arayüz dili",graphics:"GRAFİK KALİTESİ",graphics_desc:"Düşük ayarlar eski cihazlara yardımcı olur",render_resolution:"OYUN İÇİ GÖRÜNTÜ ÇÖZÜNÜRLÜĞÜ",render_resolution_desc:"Otomatik önerilir; telefon veya bilgisayarın ekran çözünürlüğünü değiştirmez",performance_mode:"AKICILIK MODU",performance_mode_desc:"Parçacıkları ve ağır ışık efektlerini azaltır",effects:"EFEKT YOĞUNLUĞU",effects_desc:"Temel vuruş geri bildirimi açık kalır",low:"Düşük",medium:"Orta",high:"Yüksek",
    sound:"SES EFEKTLERİ",sound_desc:"Türkçe anime tarzı karakter sesleri ve oyun efektleri",music:"ORTAM MÜZİĞİ",music_desc:"Hafif arena ambiyansı",camera_shake:"KAMERA SARSINTISI",shake_desc:"Rahatsız ederse kapat",fullscreen:"TAM EKRANI AÇ/KAPAT",settings_saved:"Ayarlar kaydedildi.",match_found:"RAKİP BULUNDU",match_you:"SEN",match_opponent:"RAKİP",emotes:"İFADELER",
    controls_title:"KONTROLLER",move:"Hareket",depth:"Derinlikte ilerle",jump:"Zıpla / uç",basic_attack:"Normal saldırı",skills:"Dört özel güç",guard_heal:"Koru / iyileş",leave:"AYRIL",return_menu:"ANA MENÜYE DÖN",attack:"SALDIRI",guard:"KORUN",heal:"İYİLEŞ",
    waiting:"Rakibin bekleniyor…",connected:"Arena sunucusuna bağlandı.",not_connected:"Arena sunucusu çevrimdışı. Tek oyunculu mod açık.",invalid_code:"Altı haneli geçerli bir oda kodu gir.",room_created:"Oda oluşturuldu. Kodu arkadaşınla paylaş.",time_up:"Süre doldu. Daha çok canı kalan savaşçı kazandı.",victory:"KAZANDIN",defeat:"KAYBETTİN",draw:"BERABERE",reward_win:"110 XP, 25 kristal ve 20 kupa kazandın.",reward_loss:"45 XP kazandın. Mevcut seviye ilerlemenden 10 XP düşüldü.",profile_saved:"Profil bu tarayıcıya kaydedildi.",crate_empty:"Bu kasadan henüz yok.",crate_duplicate:"Bu kasadaki tüm yaratıklara sahipsin. Yerine kristal eklendi."
  },
  es: {
    settings_saved:"Ajustes guardados.",match_found:"ENFRENTAMIENTO LISTO",match_you:"TÚ",match_opponent:"RIVAL",emotes:"EMOTICONOS",enter_arena:"ENTRAR A LA ARENA",solo_play:"BATALLA EN SOLITARIO",online_play:"DUELO EN LÍNEA",back:"VOLVER",settings:"AJUSTES",characters:"CRIATURAS",attack:"ATACAR",guard:"DEFENDER",heal:"CURAR",return_menu:"VOLVER AL MENÚ",leave:"SALIR"},
  de: {
    settings_saved:"Einstellungen gespeichert.",match_found:"GEGNER GEFUNDEN",match_you:"DU",match_opponent:"GEGNER",emotes:"EMOTES",enter_arena:"ARENA BETRETEN",solo_play:"SOLO-KAMPF",online_play:"ONLINE-DUELL",back:"ZURÜCK",settings:"EINSTELLUNGEN",characters:"KREATUREN",attack:"ANGRIFF",guard:"BLOCKEN",heal:"HEILEN",return_menu:"ZUM MENÜ",leave:"VERLASSEN"},
  fr: {
    settings_saved:"Paramètres enregistrés.",match_found:"ADVERSAIRE TROUVÉ",match_you:"VOUS",match_opponent:"ADVERSAIRE",emotes:"ÉMOTIONS",enter_arena:"ENTRER DANS L'ARÈNE",solo_play:"COMBAT SOLO",online_play:"DUEL EN LIGNE",back:"RETOUR",settings:"PARAMÈTRES",characters:"CRÉATURES",attack:"ATTAQUER",guard:"GARDER",heal:"SOIGNER",return_menu:"MENU",leave:"QUITTER"}
};

export const createDefaultProfile = () => ({
  name:"RiftRunner",avatar:"◈",level:1,xp:0,passXp:0,coins:0,gems:0,trophies:0,wins:0,losses:0,
  unlocked:["mizu"],selected:"mizu",selectedSkin:"classic",ownedSkins:["classic"],characterSkins:{},characterTrophies:{mizu:0},selectedMap:"reef",funMode:false,
  crates:{scrap:1,relic:0,cursed:0,void:0},
  passClaimed:[],trophyClaims:[],matches:0,dailyGiftDate:""
});

export function normalizeSettings(value = {}) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const graphics = new Set(["low","medium","high"]);
  const languages = new Set(["tr","en","es","de","fr"]);
  const reserved = new Set(["w","a","s","d"]);
  const fallback = ["j","q","e","r","f","c","v"," "];
  const incoming = source.bindings && typeof source.bindings === "object" && !Array.isArray(source.bindings) ? source.bindings : {};
  const bindings = {};
  const used = new Set();
  for (const action of Object.keys(DEFAULT_BINDINGS)) {
    let key = String(incoming[action] ?? DEFAULT_BINDINGS[action]).toLowerCase();
    if (key !== " " && !/^[a-z0-9]$/.test(key)) key = DEFAULT_BINDINGS[action];
    if (reserved.has(key) || used.has(key)) key = DEFAULT_BINDINGS[action];
    if (used.has(key)) key = fallback.find(candidate => !used.has(candidate) && !reserved.has(candidate));
    bindings[action] = key;
    used.add(key);
  }
  return {
    graphics: graphics.has(source.graphics) ? source.graphics : "medium",
    renderResolution: new Set(["auto","960x540","1280x720","1366x768"]).has(source.renderResolution) ? source.renderResolution : "auto",
    performanceMode: source.performanceMode !== false,
    effects: graphics.has(source.effects) ? source.effects : "medium",
    sound: source.sound !== false,
    music: source.music !== false,
    shake: source.shake !== false,
    language: languages.has(source.language) ? source.language : "tr",
    bindings
  };
}
