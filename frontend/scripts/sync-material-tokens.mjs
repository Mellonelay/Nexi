import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Keep the established reference source and calibrated CSS. This narrow
// generator owns only direct material, edge, radius and density counterparts.
const source = JSON.parse(readFileSync(new URL('../design-tokens/tokens-studio/nexi-reference.tokens.json', import.meta.url), 'utf8'));
const destination = fileURLToPath(new URL('../app/styles/nexi-tokens.generated.css', import.meta.url));
const input = readFileSync(destination, 'utf8');
const entries = new Map();
const value = token => {
  if (!token || !Object.hasOwn(token, '$value')) throw new Error('Missing required design token');
  return token.$value;
};
const rgba = token => {
  const hex = value(token);
  if (typeof hex !== 'string' || !/^#[0-9a-f]{8}$/i.test(hex)) throw new Error('Expected RGBA token');
  const bytes = hex.slice(1).match(/../g).map(part => parseInt(part,16));
  return 'rgba(' + bytes.slice(0,3).join(', ') + ', ' + (bytes[3]/255).toFixed(2) + ')';
};
const glass = source.material.glass;
for (const role of ['shell','panel','raised','execution']) {
  entries.set('--nexi-glass-'+role+'-bg',rgba(glass[role].background));
  entries.set('--nexi-glass-blur-'+role,value(glass[role].blur));
  entries.set('--nexi-glass-saturation-'+role,String(Math.round(value(glass[role].saturation)*100))+'%');
}
for (const [key,token] of Object.entries({
  '--nexi-glass-row-bg':glass.row.background,
  '--nexi-glass-row-hover':glass.row.hover,
  '--nexi-glass-row-active':glass.row.active,
  '--nexi-glass-overlay':glass.overlay,
  '--nexi-specular-edge':source.material.edge.specular,
  '--nexi-violet-rim':source.material.edge.violetRim,
  '--nexi-cyan-rim':source.material.edge.cyanRim,
})) entries.set(key,rgba(token));
entries.set('--nexi-noise-opacity',String(value(glass.noiseOpacity)));
for (const [key,token] of Object.entries(source.radius)) entries.set('--nexi-radius-'+key,value(token));
for (const [key,name] of Object.entries({
  marketRowHeight:'row-height-market',compactRowHeight:'row-height-compact',
  controlHeight:'control-height',tableHeaderHeight:'table-header-height',
  mobileDockHeight:'mobile-dock-height',contentGap:'density-gap',
})) entries.set('--nexi-'+name,value(source.density[key]));
let output=input;
for (const [key,val] of entries) {
  const pattern=new RegExp('(^[ \\t]*'+key+':[ \\t]*)[^;]+;','gm');
  if ([...output.matchAll(pattern)].length!==1) throw new Error('Expected one declaration for '+key);
  output=output.replace(pattern,(_,prefix)=>prefix+val+';');
}
if (process.argv.includes('--check')) {
  if (input!==output) { console.error('Material tokens are out of sync; run npm run tokens:sync'); process.exitCode=1; }
} else if (input!==output) writeFileSync(destination,output);
