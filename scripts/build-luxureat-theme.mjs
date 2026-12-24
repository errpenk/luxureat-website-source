import {buildHomeAssets} from './home-assets.mjs';
import {createHash} from 'node:crypto';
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
await buildHomeAssets(themeOutput);

// The WordPress deployer rewrites mtimes even when a file is unchanged.
// Hash the final bytes, including any home bundle transformations.
const versions = new Map();
for (const dir of ['assets/css', 'assets/fonts', 'assets/fonts/chinese', 'assets/js', '']) {
  for (const file of fs.readdirSync(path.join(themeOutput, dir)).sort()) {
    if (!/^[a-zA-Z0-9_-]+\.(css|js|woff2)$/.test(file) || (!dir && file !== 'integration.css')) continue;
    if (/^(body|heading)-\d+\.woff2$/.test(file)) continue; // versioned by fonts.css
    const name = path.posix.join(dir, file);
    const bytes = fs.readFileSync(path.join(themeOutput, name));
    versions.set(name, createHash('sha256').update(bytes).digest('hex').slice(0, 12));
  }
}
// Dynamically imported scripts inherit their loader's query string.
const scripts = [...versions].filter(([name]) => name.endsWith('.js'));
const runtime = createHash('sha256').update(JSON.stringify(scripts)).digest('hex').slice(0, 12);
for (const [name] of scripts) versions.set(name, runtime);
const rows = [...versions].map(([name, version]) => "    '" + name + "' => '" + version + "',");
fs.writeFileSync(path.join(themeOutput, 'asset-versions.php'),
  ["<?php", "defined('ABSPATH') || exit;", "return array(", ...rows, ");", ""].join('\n'));
const functionsFile = path.join(themeOutput,'functions.php');
const buildId = String(process.env.GITHUB_SHA || 'development').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,64);
fs.writeFileSync(functionsFile,fs.readFileSync(functionsFile,'utf8').replaceAll('__LUXUREAT_BUILD_ID__',buildId));
const archive = path.join(output,'luxureat-static-theme.zip');
fs.rmSync(archive,{force:true});
execFileSync('zip',['-qr',archive,'luxureat-static'],{cwd:output});
console.log(`Built the visual theme from ${themeSource}; content and business media remain in WordPress.`);
