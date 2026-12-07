// 배포용 빌드: gt-crosscheck.js 에서 솜사탕 테마 두 개를 빼고 배포용 테마로 바꿔 gt-crosscheck-dist.js 를 만든다.
// 사용: node plugins/build-gt-crosscheck-dist.cjs
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'gt-crosscheck.js'), 'utf8');

const flat = (o) => Object.entries(o).map(([k, v]) => `      '${k}': ${JSON.stringify(v)},`).join('\n');
const theme = (key, label, vars) => `  ${key}: {\n    label: '${label}',\n    vars: {\n${flat(vars)}\n    },\n  },\n`;
const common = { '--font': 'FONT', '--radius': '10px', '--grid': 'none', '--head-border': '0', '--status-style': 'solid', '--radius-card': '12px', '--bw': '1px' };

const grid = (c) => `linear-gradient(${c} 1px, transparent 1px), linear-gradient(90deg, ${c} 1px, transparent 1px)`;
const soft = { '--scheme': 'light', '--font': 'FONT_SOFT', '--radius': '18px', '--head-border': '0', '--status-style': 'dashed', '--radius-card': '22px', '--bw': '2px',
  '--btn': '#ffffff', '--card': '#ffffff', '--accent-text': '#ffffff', '--btn2-text': '#ffffff', '--head-text': '#ffffff',
  '--hbtn': 'rgba(255,255,255,.55)', '--hbtn-border': '2px solid rgba(255,255,255,.85)', '--ok-border': '#a5e3ba', '--ok-text': '#356a2f', '--ins': '#d4f4dd' };

const themes = {
  peach: ['피치 밀크', {
    ...soft, '--grid': grid('rgba(255, 190, 160, 0.16)'),
    '--bg': '#fffaf5', '--head': 'linear-gradient(90deg, #ffc9b5 0%, #ffd6c2 45%, #ffe6b8 100%)', '--panel': '#fff5ee', '--input': '#fffaf5',
    '--border': '#ffd9c7', '--border2': '#ffd9c7',
    '--text': '#7a5548', '--text2': '#a57f70', '--btn-text': '#7a5548',
    '--accent': 'linear-gradient(135deg, #ff9c85 0%, #ee7862 100%)', '--accent-border': '#f08a74',
    '--accent-glow': '0 4px 12px rgba(255,170,145,.38), inset 0 -2px 8px rgba(255,255,255,.5)',
    '--danger-border': '#ffb4a3', '--danger-text': '#b5483a', '--err-border': '#ffb4a3', '--err-text': '#b5483a',
    '--active-border': '#ffb4a3', '--ring': '0 4px 12px rgba(255, 180, 163, 0.32)',
    '--del': 'rgba(255, 150, 130, .35)',
    '--head-shadow': '0 1px 3px rgba(200, 110, 80, .55)', '--hbtn-text': '#a57f70', '--hbtn-glow': '0 4px 12px rgba(240,160,120,.25)',
    '--btn2': 'linear-gradient(135deg, #f7b266 0%, #e8923f 100%)', '--btn2-border': '#eca052',
    '--btn2-glow': '0 4px 12px rgba(250,195,120,.35), inset 0 -2px 8px rgba(255,255,255,.45)',
  }],
  lavender: ['라벤더 드림', {
    ...soft, '--grid': grid('rgba(200, 180, 245, 0.16)'),
    '--bg': '#fcfaff', '--head': 'linear-gradient(90deg, #d5c4f7 0%, #e3cdf5 50%, #f7cfe6 100%)', '--panel': '#f8f4ff', '--input': '#fcfaff',
    '--border': '#e2d6fa', '--border2': '#e2d6fa',
    '--text': '#5f5280', '--text2': '#8878a8', '--btn-text': '#5f5280',
    '--accent': 'linear-gradient(135deg, #b79cf2 0%, #9779de 100%)', '--accent-border': '#a88ae8',
    '--accent-glow': '0 4px 12px rgba(183,156,242,.38), inset 0 -2px 8px rgba(255,255,255,.5)',
    '--danger-border': '#f2b3d5', '--danger-text': '#a8457c', '--err-border': '#f2b3d5', '--err-text': '#a8457c',
    '--active-border': '#c4aef5', '--ring': '0 4px 12px rgba(196, 174, 245, 0.34)',
    '--del': 'rgba(240, 160, 205, .38)',
    '--head-shadow': '0 1px 3px rgba(120, 95, 180, .55)', '--hbtn-text': '#8878a8', '--hbtn-glow': '0 4px 12px rgba(170,145,225,.25)',
    '--btn2': 'linear-gradient(135deg, #f5b8dc 0%, #e893c4 100%)', '--btn2-border': '#eea6d0',
    '--btn2-glow': '0 4px 12px rgba(240,170,210,.35), inset 0 -2px 8px rgba(255,255,255,.45)',
  }],
  mint: ['민트 소다', {
    ...soft, '--grid': grid('rgba(150, 220, 200, 0.18)'),
    '--bg': '#fafffc', '--head': 'linear-gradient(90deg, #b5ecd9 0%, #bfe9ee 50%, #fdf0b8 100%)', '--panel': '#f2fcf8', '--input': '#fafffc',
    '--border': '#c9efe2', '--border2': '#c9efe2',
    '--text': '#46695f', '--text2': '#6f9488', '--btn-text': '#46695f',
    '--accent': 'linear-gradient(135deg, #5fcfae 0%, #3eb391 100%)', '--accent-border': '#4fc1a0',
    '--accent-glow': '0 4px 12px rgba(110,210,180,.38), inset 0 -2px 8px rgba(255,255,255,.5)',
    '--danger-border': '#ffb9c2', '--danger-text': '#b0485a', '--err-border': '#ffb9c2', '--err-text': '#b0485a',
    '--active-border': '#8fdcc5', '--ring': '0 4px 12px rgba(143, 220, 197, 0.36)',
    '--del': 'rgba(255, 160, 175, .38)',
    '--head-shadow': '0 1px 3px rgba(60, 140, 120, .6)', '--hbtn-text': '#6f9488', '--hbtn-glow': '0 4px 12px rgba(110,200,175,.25)',
    '--btn2': 'linear-gradient(135deg, #8fd0ec 0%, #62b4d9 100%)', '--btn2-border': '#79c2e3',
    '--btn2-glow': '0 4px 12px rgba(130,200,235,.35), inset 0 -2px 8px rgba(255,255,255,.45)',
  }],
  midnight: ['미드나잇 네이비', {
    ...common, '--scheme': 'dark',
    '--bg': '#0e1422', '--head': 'linear-gradient(90deg, #0b1020 0%, #1c2a4a 100%)', '--panel': '#131b2d', '--card': '#182238', '--input': '#0b111d',
    '--border': '#2a3754', '--border2': '#3a4a6c',
    '--text': '#e9ecf4', '--text2': '#9eabc6',
    '--btn': '#182238', '--btn-text': '#e9ecf4',
    '--accent': 'linear-gradient(135deg, #d9bb7a 0%, #b8944c 100%)', '--accent-border': '#c8a45c', '--accent-text': '#1a1408', '--accent-glow': '0 2px 10px rgba(200, 164, 92, .25)',
    '--danger-border': '#a8626a', '--danger-text': '#f2b3b8',
    '--err-border': '#a8626a', '--err-text': '#f2b3b8', '--ok-border': '#5f9480', '--ok-text': '#b5e3cf',
    '--active-border': '#c8a45c', '--ring': '0 0 0 2px rgba(200, 164, 92, .28)',
    '--del': '#5a2630', '--ins': '#1f4a3c',
    '--head-text': '#e6cf9a', '--head-shadow': 'none',
    '--hbtn': 'rgba(230, 207, 154, .08)', '--hbtn-border': '1px solid rgba(230, 207, 154, .40)', '--hbtn-text': '#e6cf9a', '--hbtn-glow': 'none',
    '--btn2': '#24345a', '--btn2-text': '#e9ecf4', '--btn2-border': '#3a4f80', '--btn2-glow': 'none',
  }],
};

const start = src.indexOf('  pastel: {');
const end = src.indexOf("const THEME_ORDER");
const orderEnd = src.indexOf('\n', end);
if (start < 0 || end < 0) throw new Error('테마 블록을 찾지 못했습니다');
const block = Object.entries(themes).map(([k, [label, vars]]) => theme(k, label, vars)).join('').replace(/"FONT"/g, 'FONT_BASE').replace(/"FONT_SOFT"/g, 'FONT_SOFT');
let out = src.slice(0, start) + block + '};\n' + `const THEME_ORDER = ['light', 'dark', ${Object.keys(themes).map(k => `'${k}'`).join(', ')}];` + src.slice(orderEnd);
out = out.replace(/FONT_PASTEL/g, 'FONT_SOFT').replace('// light | dark | pastel | pasteldark', '// light | dark | ' + Object.keys(themes).join(' | '));
if (/pastel|솜사탕/i.test(out)) throw new Error('솜사탕 테마 흔적이 남아 있습니다');
fs.writeFileSync(path.join(__dirname, 'gt-crosscheck-dist.js'), out);
console.log('gt-crosscheck-dist.js 생성 완료');
