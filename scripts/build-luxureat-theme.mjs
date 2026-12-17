import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

const source = path.resolve(process.argv[2] || '.');
const output = path.resolve(process.argv[3] || '.deploy');
const themeSource = path.join(source, 'theme');
const themeOutput = path.join(output, 'luxureat-static');
if (themeOutput === themeSource || themeOutput.startsWith(themeSource + path.sep)) throw new Error('Build output must be outside the theme source.');
fs.mkdirSync(output, {recursive:true});
fs.rmSync(themeOutput, {recursive:true,force:true});
fs.cpSync(themeSource,themeOutput,{recursive:true});
const functionsFile = path.join(themeOutput,'functions.php');
const buildId = String(process.env.GITHUB_SHA || 'development').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,64);
fs.writeFileSync(functionsFile,fs.readFileSync(functionsFile,'utf8').replaceAll('__LUXUREAT_BUILD_ID__',buildId));
const archive = path.join(output,'luxureat-static-theme.zip');
fs.rmSync(archive,{force:true});
execFileSync('zip',['-qr',archive,'luxureat-static'],{cwd:output});
console.log(`Built the visual theme from ${themeSource}; content and business media remain in WordPress.`);
