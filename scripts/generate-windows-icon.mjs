import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import pngToIco from "png-to-ico";

const root=path.resolve(".");
const svg=await readFile(path.join(root,"icon.svg"));
const png=await sharp(svg,{density:384}).resize(256,256,{fit:"contain"}).png().toBuffer();
const ico=await pngToIco(png);
const output=path.join(root,"build");
await mkdir(output,{recursive:true});
await writeFile(path.join(output,"icon.ico"),ico);
console.log("Branded Legend Wars Windows icon generated from icon.svg.");
