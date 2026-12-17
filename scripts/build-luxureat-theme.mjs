import fs from 'node:fs';
import {createHash} from 'node:crypto';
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
// Version static resources by their bytes, independent of checkout time or release ID.
const assets = ['integration.css', 'assets/fonts/chinese/fonts.css'];
for (const dir of ['assets/css', 'assets/js', 'assets/js/vendor', 'assets/fonts/chinese/headings']) {
    for (const name of fs.readdirSync(path.join(themeOutput, dir))) {
        if (/^[a-zA-Z0-9._-]+\.(?:css|js|woff2)$/.test(name)) assets.push(dir + '/' + name);
    }
}
const digests = assets.sort().map(file => {
    const hash = createHash('sha256').update(fs.readFileSync(path.join(themeOutput, file))).digest('hex');
    return "        '" + file + "' => '" + hash + "',";
});
const versionsFile = path.join(themeOutput, 'asset-versions.php');
const versions = fs.readFileSync(versionsFile, 'utf8');
const marker = '/* __LUXUREAT_ASSET_DIGESTS__ */';
if (!versions.includes(marker)) throw new Error('Missing theme asset digest marker');
fs.writeFileSync(versionsFile, versions.replace(marker, '\n' + digests.join('\n') + '\n    '));
const archive = path.join(output,'luxureat-static-theme.zip');
fs.rmSync(archive,{force:true});
execFileSync('zip',['-qr',archive,'luxureat-static'],{cwd:output});
console.log(`Built the visual theme from ${themeSource}; content and business media remain in WordPress.`);
