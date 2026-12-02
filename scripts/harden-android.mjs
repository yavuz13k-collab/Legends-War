import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const manifestPath=path.resolve("android/app/src/main/AndroidManifest.xml");
let manifest=await readFile(manifestPath,"utf8");
if(!manifest.includes("android:allowBackup="))manifest=manifest.replace("<application",'<application android:allowBackup="false"');
if(!manifest.includes("android:usesCleartextTraffic="))manifest=manifest.replace("<application",'<application android:usesCleartextTraffic="false"');
if(!manifest.includes("android:networkSecurityConfig="))manifest=manifest.replace("<application",'<application android:networkSecurityConfig="@xml/network_security_config"');
manifest=manifest.replace(/android:icon="@mipmap\/ic_launcher_round"/g,'android:icon="@mipmap/ic_launcher"');
const activityStart=manifest.indexOf("<activity"),activityEnd=manifest.indexOf(">",activityStart);
if(activityStart<0||activityEnd<0)throw new Error("MainActivity missing");
let activity=manifest.slice(activityStart,activityEnd+1);
if(!activity.includes("android:screenOrientation="))activity=activity.replace("<activity",'<activity android:screenOrientation="landscape"');
manifest=manifest.slice(0,activityStart)+activity+manifest.slice(activityEnd+1);
await writeFile(manifestPath,manifest,"utf8");

const values=path.resolve("android/app/src/main/res/values");
await mkdir(values,{recursive:true});
const stylesPath=path.join(values,"styles.xml");
let styles=await readFile(stylesPath,"utf8");
let pos=0;
while(true){
 const start=styles.indexOf('<style name="AppTheme',pos);
 if(start<0)break;
 const openEnd=styles.indexOf(">",start),closeEnd=styles.indexOf("</style>",openEnd);
 if(openEnd<0||closeEnd<0)break;
 const block=styles.slice(start,closeEnd+8);
 if(!block.includes("android:windowFullscreen")){
  const next=block.replace(">",'>\n        <item name="android:windowFullscreen">true</item>');
  styles=styles.slice(0,start)+next+styles.slice(closeEnd+8);
  pos=start+next.length;
 }else pos=closeEnd+8;
}
await writeFile(stylesPath,styles,"utf8");

const xml=path.resolve("android/app/src/main/res/xml");
await mkdir(xml,{recursive:true});
await writeFile(path.join(xml,"network_security_config.xml"),'<?xml version="1.0" encoding="utf-8"?>\n<network-security-config><base-config cleartextTrafficPermitted="false"><trust-anchors><certificates src="system"/></trust-anchors></base-config></network-security-config>\n',"utf8");

const res=path.resolve("android/app/src/main/res");
const drawable=path.join(res,"drawable");
const adaptive=path.join(res,"mipmap-anydpi-v26");
await mkdir(drawable,{recursive:true});
await mkdir(adaptive,{recursive:true});
const foreground='<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108"><path android:fillColor="#071222" android:strokeColor="#F7B94E" android:strokeWidth="5" android:pathData="M54,8 L82,33 L94,44 L82,56 L75,82 L54,100 L33,82 L26,56 L14,44 L26,33Z"/><path android:fillColor="#3189B7" android:strokeColor="#E5FBFF" android:strokeWidth="3" android:pathData="M54,18 L78,39 L72,63 L54,78 L36,63 L30,39Z"/><path android:fillColor="#10263F" android:strokeColor="#D7F8FF" android:strokeWidth="3" android:pathData="M34,42 L54,29 L74,42 L68,57 L54,67 L40,57Z"/><path android:fillColor="#74F5FF" android:strokeColor="#FFFFFF" android:strokeWidth="2" android:pathData="M39,45 L54,37 L69,45 L64,53 L54,58 L44,53Z"/><path android:fillColor="#FFFFFF" android:pathData="M43,46 L51,42 L48,48Z M65,46 L57,42 L60,48Z"/><path android:fillColor="#F7B94E" android:pathData="M54,7 L62,27 L54,23 L46,27Z M54,69 L61,80 L54,94 L47,80Z"/><path android:fillColor="#F7B94E" android:pathData="M24,55 L12,68 L29,70Z M84,55 L96,68 L79,70Z"/></vector>\n';
await writeFile(path.join(drawable,"ic_launcher_foreground.xml"),foreground,"utf8");
const adaptiveXml='<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/ic_launcher_background"/><foreground android:drawable="@drawable/ic_launcher_foreground"/></adaptive-icon>\n';
for(const name of ["ic_launcher.xml","ic_launcher_round.xml"])await writeFile(path.join(adaptive,name),adaptiveXml,"utf8");

const colorsPath=path.join(values,"colors.xml");
let colors=await readFile(colorsPath,"utf8").catch(()=>'<?xml version="1.0" encoding="utf-8"?>\n<resources/>');
if(colors.includes('name="ic_launcher_background"'))colors=colors.replace(/<color name="ic_launcher_background">.*?<\/color>/,'<color name="ic_launcher_background">#08182D</color>');
else colors=colors.replace("</resources>",'<color name="ic_launcher_background">#08182D</color></resources>');
await writeFile(colorsPath,colors,"utf8");

const iconPng=await readFile(path.resolve("icons/icon-512.png"));
for(const density of ["mdpi","hdpi","xhdpi","xxhdpi","xxxhdpi"]){
 const folder=path.join(res,`mipmap-${density}`);
 await mkdir(folder,{recursive:true});
 await writeFile(path.join(folder,"ic_launcher.png"),iconPng);
 await writeFile(path.join(folder,"ic_launcher_round.png"),iconPng);
}
console.log("Legend Wars adaptive and legacy launcher icons generated.");
