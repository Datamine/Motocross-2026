import fs from 'node:fs';
import path from 'node:path';
import '../public/rider-art.js';

const directory=process.argv[2];
if(!directory){
  console.error('Usage: node scripts/extract-rider-art.mjs <output-directory>');
  process.exitCode=1;
}else{
  fs.mkdirSync(directory,{recursive:true});
  for(const {asset,src} of Object.values(globalThis.DustlineRiderArt)){
    const output=path.join(directory,path.basename(asset));
    const bytes=Buffer.from(src.split(',')[1],'base64');
    if(fs.existsSync(output)){
      if(!fs.readFileSync(output).equals(bytes))throw new Error(`Refusing to overwrite different artwork: ${output}`);
    }else fs.writeFileSync(output,bytes,{flag:'wx'});
    console.log(output);
  }
}
