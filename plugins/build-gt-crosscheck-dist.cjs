// 배포용 빌드: gt-crosscheck.js 에서 솜사탕 테마 두 개를 빼고 배포용 테마로 바꿔 gt-crosscheck-dist.js 를 만든다.
// 사용: node plugins/build-gt-crosscheck-dist.cjs
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'gt-crosscheck.js'), 'utf8');

const flat = (o) => Object.entries(o).map(([k, v]) => `      '${k}': ${JSON.stringify(v)},`).join('\n');
const theme = (key, label, vars) => `  ${key}: {\n    label: '${label}',\n    vars: {\n${flat(vars)}\n    },\n  },\n`;
const common = { '--font': 'FONT', '--radius': '10px', '--grid': 'none', '--head-border': '0', '--status-style': 'solid', '--radius-card': '12px', '--bw': '1px' };

const themes = {
  ivory: ['아이보리 골드', {
    ...common, '--scheme': 'light',
    '--bg': '#f6f1e7', '--head': 'linear-gradient(90deg, #2b241b 0%, #4a3c28 100%)', '--panel': '#fbf7ef', '--card': '#fffdf8', '--input': '#fffdf8',
    '--border': '#e2d6bf', '--border2': '#cdbd9c',
    '--text': '#2f2a22', '--text2': '#7a6f5c',
    '--btn': '#fffdf8', '--btn-text': '#2f2a22',
    '--accent': 'linear-gradient(135deg, #9a7a3a 0%, #7d6029 100%)', '--accent-border': '#7d6029', '--accent-text': '#ffffff', '--accent-glow': '0 2px 8px rgba(125, 96, 41, .25)',
    '--danger-border': '#b98a7c', '--danger-text': '#8a3b2c',
    '--err-border': '#d3a79b', '--err-text': '#8a3b2c', '--ok-border': '#a9b88f', '--ok-text': '#4a6130',
    '--active-border': '#9a7a3a', '--ring': '0 0 0 2px rgba(154, 122, 58, .22)',
    '--del': '#f5d5cc', '--ins': '#dfe9c8',
    '--head-text': '#f0dfb8', '--head-shadow': 'none',
    '--hbtn': 'rgba(240, 223, 184, .10)', '--hbtn-border': '1px solid rgba(240, 223, 184, .45)', '--hbtn-text': '#f0dfb8', '--hbtn-glow': 'none',
    '--btn2': '#2f281e', '--btn2-text': '#f0dfb8', '--btn2-border': '#2f281e', '--btn2-glow': 'none',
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
  burgundy: ['버건디 로즈골드', {
    ...common, '--scheme': 'dark',
    '--bg': '#170f12', '--head': 'linear-gradient(90deg, #2a0d17 0%, #5a1a2c 100%)', '--panel': '#1e1418', '--card': '#261a1f', '--input': '#120b0e',
    '--border': '#44303a', '--border2': '#5a404b',
    '--text': '#f3e9e6', '--text2': '#bfa6a4',
    '--btn': '#261a1f', '--btn-text': '#f3e9e6',
    '--accent': 'linear-gradient(135deg, #e3b5a0 0%, #c48a72 100%)', '--accent-border': '#d39c85', '--accent-text': '#2a1410', '--accent-glow': '0 2px 10px rgba(211, 156, 133, .25)',
    '--danger-border': '#b0606e', '--danger-text': '#f5b5c0',
    '--err-border': '#b0606e', '--err-text': '#f5b5c0', '--ok-border': '#7f9a78', '--ok-text': '#c8e2c0',
    '--active-border': '#d39c85', '--ring': '0 0 0 2px rgba(211, 156, 133, .28)',
    '--del': '#5e2331', '--ins': '#2c4a33',
    '--head-text': '#f0cdbd', '--head-shadow': 'none',
    '--hbtn': 'rgba(240, 205, 189, .08)', '--hbtn-border': '1px solid rgba(240, 205, 189, .40)', '--hbtn-text': '#f0cdbd', '--hbtn-glow': 'none',
    '--btn2': '#5a1a2c', '--btn2-text': '#f3e9e6', '--btn2-border': '#7a2a40', '--btn2-glow': 'none',
  }],
};

const start = src.indexOf('  pastel: {');
const end = src.indexOf("const THEME_ORDER");
const orderEnd = src.indexOf('\n', end);
if (start < 0 || end < 0) throw new Error('테마 블록을 찾지 못했습니다');
const block = Object.entries(themes).map(([k, [label, vars]]) => theme(k, label, vars)).join('').replace(/"FONT"/g, 'FONT_BASE');
let out = src.slice(0, start) + block + '};\n' + `const THEME_ORDER = ['light', 'dark', ${Object.keys(themes).map(k => `'${k}'`).join(', ')}];` + src.slice(orderEnd);
out = out.replace(/^const FONT_PASTEL = .*\n/m, '').replace('// light | dark | pastel | pasteldark', '// light | dark | ' + Object.keys(themes).join(' | '));
if (/pastel|솜사탕/i.test(out)) throw new Error('솜사탕 테마 흔적이 남아 있습니다');
fs.writeFileSync(path.join(__dirname, 'gt-crosscheck-dist.js'), out);
console.log('gt-crosscheck-dist.js 생성 완료');
