// Concatenates src/*.js (sorted) + template.html into dist/index.html (single self-contained page).
const fs = require('fs'), path = require('path');
const root = __dirname, srcDir = path.join(root, 'src');

function stripNative(src) {
  const open = (src.match(/\/\*native\{\*\//g) || []).length;
  const close = (src.match(/\/\*\}native\*\//g) || []).length;
  if (open !== close) throw new Error('unbalanced /*native{*/ markers: ' + open + ' open, ' + close + ' close');
  const out = src.replace(/\/\*native\{\*\/[\s\S]*?\/\*\}native\*\//g, '');
  if (out.includes('/*native{*/') || out.includes('/*}native*/')) throw new Error('unbalanced /*native{*/ markers');
  return { out, n: open };
}

const files = fs.readdirSync(srcDir).filter(f => f.endsWith('.js')).sort();
let js = '';
for (const f of files) js += '\n// ===== ' + f + ' =====\n' + fs.readFileSync(path.join(srcDir, f), 'utf8');
const stripped = stripNative(js);
js = stripped.out;
js = js.replace("'__BUILD_HASH__'", () => "'" + require('crypto').createHash('sha1').update(js).digest('hex').slice(0, 16) + "'");

let tpl = fs.readFileSync(path.join(root, 'template.html'), 'utf8');
{
  const fd = path.join(root, 'assets', 'fonts');
  const css = fs.readFileSync(path.join(fd, 'fonts.css'), 'utf8').replace(/\/\*[\s\S]*?\*\/\s*/g, '')
    .replace(/url\(\.\/([\w.-]+\.woff2)\)/g, (_, f) => 'url(data:font/woff2;base64,' + fs.readFileSync(path.join(fd, f)).toString('base64') + ')');
  if (!tpl.includes('<style>')) throw new Error('template.html: no <style> to put the faces before');
  tpl = tpl.replace('<style>', () => '<style id="faces">' + css.trim() + '</style>\n<style>');
}

const out = tpl.replace('/*__JS__*/', () => js);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });

let outMin = out;
if (process.env.MIN !== '0') {
  try {
    const tmp = path.join(root, 'dist', '.squeeze.tmp.js');
    fs.writeFileSync(tmp, js);
    const min = require('child_process').execFileSync(
      'npx',
      ['--yes', 'esbuild@0.24.2', tmp, '--minify-whitespace', '--minify-syntax', '--charset=utf8', '--legal-comments=none', '--log-level=warning'],
      { cwd: root, maxBuffer: 64 << 20 }
    ).toString();
    fs.unlinkSync(tmp);
    outMin = tpl.replace('/*__JS__*/', () => min);
  } catch (e) {
    console.warn('esbuild not available, dist/index.html left unsqueezed:', e.message.split('\n')[0]);
  }
}

fs.writeFileSync(path.join(root, 'dist', 'index.html'), outMin);
fs.writeFileSync(path.join(root, 'dist', 'dev.html'), '<!doctype html><html><head><meta charset="utf-8"></head><body>' + out + '</body></html>');
console.log('built', (outMin.length / 1024).toFixed(1) + ' KB (dev.html ' + (out.length / 1024).toFixed(1) + ' KB)', files.length, 'files', 'left out', stripped.n, 'native blocks');
