// 잉글리수 빌드: TypeScript → 메타데이터 머리말이 붙은 단일 JS 파일.
//   node scripts/build.mjs            → dist/englisu.js (RisuAI에 가져올 설치 파일)
//   node scripts/build.mjs --dev      → dist-dev/ (가상 채팅으로 여는 개발 화면)
//   node scripts/build.mjs --dev --serve
import { build, context } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const dev = process.argv.includes('--dev');
const serve = process.argv.includes('--serve');

// 잉수 스프라이트를 data URI 로 묶는다. 파일이 없으면 이모지로 대신 나온다.
function writeMascotAssets() {
  const dir = join(root, 'assets/mascot');
  const out = {};
  if (existsSync(join(dir, 'manifest.json'))) {
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    const files = readdirSync(dir);
    for (const [name, def] of Object.entries(manifest)) {
      const file = files.find((f) => f.replace(/\.(png|webp)$/, '') === name && /\.(png|webp)$/.test(f));
      if (!file) continue;
      const mime = file.endsWith('.png') ? 'image/png' : 'image/webp';
      out[name] = { uri: `data:${mime};base64,${readFileSync(join(dir, file)).toString('base64')}`, frames: def.frames, fps: def.fps, loop: !!def.loop, alternate: !!def.alternate };
      // 돌봄 모션(v0.6.2): 반복 횟수, 동작 줄이기용 정지 프레임, 얼룩 여부, 도토리를 놓는 프레임
      for (const k of ['plays', 'still', 'dirty', 'releaseFrame', 'durations', 'sequence', 'breathe', 'fx']) if (def[k] !== undefined) out[name][k] = def[k];
      // 공통 접지점(contact)이 기존 그림의 접지점 [200, 396] 에 오도록 모든 프레임을 같은 양만큼 옮긴다(프레임마다 다시 가운데 맞추지 않는다).
      if (def.contact) out[name].offset = Array.from({ length: def.frames }, () => [200 - def.contact[0], 396 - def.contact[1]]);
    }
  }
  // 프레임별 자리 보정과 머리 기준점
  if (existsSync(join(dir, 'motion.json'))) {
    const motion = JSON.parse(readFileSync(join(dir, 'motion.json'), 'utf8'));
    for (const name of Object.keys(out)) {
      if (motion.offset?.[name] && !out[name].offset) out[name].offset = motion.offset[name];
      if (motion.anchors?.[name]) out[name].anchors = motion.anchors[name];
      out[name].size = motion.size || 416;
    }
  }
  // 정지 포즈: 한 컷짜리 그림은 프레임을 복제하지 않고 따로 묶는다(재생기를 거치지 않는다).
  const poses = {};
  const poseDir = join(dir, 'poses');
  if (existsSync(join(poseDir, 'manifest.json'))) {
    const pm = JSON.parse(readFileSync(join(poseDir, 'manifest.json'), 'utf8'));
    const [rx, ry] = pm.reference || [200, 396];
    const size = pm.size || 416;
    for (const [name, def] of Object.entries(pm.poses || {})) {
      const file = join(poseDir, def.file);
      if (!existsSync(file)) continue;
      // 방석에 닿는 점이 기존 그림의 접지점과 같은 자리에 오도록 옮길 양(그림 한 변에 대한 %)
      const shift = def.contact ? [((rx - def.contact[0]) / size) * 100, ((ry - def.contact[1]) / size) * 100] : [0, 0];
      poses[name] = { uri: `data:image/webp;base64,${readFileSync(file).toString('base64')}`, shift, subject: def.subject || 'ingsu', dirty: !!def.dirty };
    }
  }
  // 꾸미기 상점 카탈로그. 아이템 그림은 한 번씩만 묶는다(잉수 스프라이트는 위의 것을 그대로 쓴다).
  let shop = null;
  const manifestPath = join(root, 'assets/shop/manifest.json');
  if (existsSync(manifestPath)) {
    shop = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const mimeOf = (f) => (f.endsWith('.png') ? 'image/png' : f.endsWith('.jpg') ? 'image/jpeg' : 'image/webp');
    shop.items = shop.items.map((item) => {
      if (!item.asset) return item;
      const file = join(root, 'assets', item.asset);
      if (!existsSync(file)) throw new Error(`상점 아이템 ${item.id} 의 그림이 없어요: assets/${item.asset}`);
      return { ...item, uri: `data:${mimeOf(file)};base64,${readFileSync(file).toString('base64')}` };
    });
    // 화면 곳곳에서 쓰는 작은 그림(도토리, 가게). 묶음 안에 한 번만 들어가고 모두 이 값을 가리킨다.
    for (const [k, rel] of Object.entries(shop.ui || {})) {
      const file = join(root, 'assets', rel);
      if (!existsSync(file)) throw new Error(`그림이 없어요: assets/${rel}`);
      shop.ui[k] = `data:${mimeOf(file)};base64,${readFileSync(file).toString('base64')}`;
    }
  }
  // 업적 배지: 파일 이름이 업적 ID다(R01.webp …). locked 는 아직 받지 못한 업적에 쓴다.
  const badges = {};
  const badgeDir = join(root, 'assets/badges');
  if (existsSync(badgeDir)) for (const f of readdirSync(badgeDir).sort()) if (f.endsWith('.webp')) badges[f.replace(/\.webp$/, '')] = `data:image/webp;base64,${readFileSync(join(badgeDir, f)).toString('base64')}`;
  // 자랑 카드 전용 정지 그림(assets/card). 딸기 잉수는 카드에서만 쓴다(의상 장착은 아직 없다).
  const cardArt = {};
  const cardDir = join(root, 'assets/card');
  if (existsSync(cardDir)) for (const f of readdirSync(cardDir).sort()) if (f.endsWith('.webp')) cardArt[f.replace(/\.webp$/, '')] = `data:image/webp;base64,${readFileSync(join(cardDir, f)).toString('base64')}`;
  // 작은 저장고: 먹기 동작 시트(assets/snacks, 416px 아홉 칸)와 먹이·선물 아이콘(assets/pantry).
  const dirArt = (rel) => {
    const out = {};
    const dir = join(root, rel);
    if (existsSync(dir)) for (const f of readdirSync(dir).sort()) if (f.endsWith('.webp')) out[f.replace(/\.webp$/, '')] = `data:image/webp;base64,${readFileSync(join(dir, f)).toString('base64')}`;
    return out;
  };
  const snackArt = dirArt('assets/snacks');
  const pantryArt = dirArt('assets/pantry');
  // 선물 2단계 그림(편지 쓰는 잉수, 선물 방석, 등 뒤에서 꺼내는 9칸).
  // 앱에서 쓰는 그림만 배포 파일에 넣는다.
  const replyArt = Object.fromEntries(Object.entries(dirArt('assets/reply')).filter(([k]) => ['writing', 'surprise', 'present', 'hug'].includes(k)));
  // 선물 그림: 앱에서 쓰는 것만 넣는다(계절 선물 4종과 잉수의 손편지).
  const giftArt = Object.fromEntries(Object.entries(dirArt('assets/gifts')).filter(([k]) => ['petal', 'shell', 'maple', 'snow', 'note', 'button', 'twig', 'feather', 'tiny', 'leaf', 'pouch', 'tea', 'daisy', 'cookie', 'book', 'blanket', 'plush'].includes(k)));
  // 잠잘 때 곁에 두는 소장품: 권장 경량판(정지 그림 세 장 + 공통 꿈 효과 한 장)만 넣는다.
  const bedArt = dirArt('assets/bedtime/layers');
  // 산책에서 돌아온 장면: 바구니, 혼자 다녀온 잉수 두 장, 킁킁대는 고슴도치(세 칸). 예전 친구 정지 그림은 넣지 않는다.
  const walkArt = Object.fromEntries(Object.entries(dirArt('assets/walk')).filter(([k]) => ['basket', 'solo', 'puffy', 'sniff'].includes(k)));
  // 잉수 탐정단의 배역 그림: 탐정과 꿀벌의 대기 시트(416px 아홉 칸). 탐정단의 배역과 옷장(딸기 소풍은 입는 옷, 꿀벌 · 탐정은 미리보기)에서 함께 쓴다.
  const castArt = {};
  for (const k of ['detective', 'bee', 'strawberry']) {
    const f = join(root, 'assets/outfits', k, 'idle.webp');
    if (existsSync(f)) castArt[k] = `data:image/webp;base64,${readFileSync(f).toString('base64')}`;
    // 옷마다의 바구니 두 장(빈 바구니 대기 hungry · 흔들기 starving). 기본 잉수와 같은 순서로 재생한다.
    // 딸기 소풍 V6 대기 동작의 세 장(몸 9칸 · 꼬리 6칸 · 모자 8칸). 승인 영상과 비교 사진은 넣지 않는다.
    if (k === 'strawberry')
      for (const m of ['v6idle', 'v6tail', 'v6hat']) {
        const g = join(root, 'assets/outfits', k, m + '.webp');
        if (existsSync(g)) castArt[`${k}.${m}`] = `data:image/webp;base64,${readFileSync(g).toString('base64')}`;
      }
    for (const m of ['hungry', 'starving']) {
      const g = join(root, 'assets/outfits', k, m + '.webp');
      if (existsSync(g)) castArt[`${k}.${m}`] = `data:image/webp;base64,${readFileSync(g).toString('base64')}`;
    }
  }
  // 교감 네 동작(416px 아홉 칸 투명 시트): 기본 · 꿀벌 · 딸기 소풍 · 꼬마 탐정. 원본(docs/meet의 각 app · base-v2)은 그대로 두고, 거기서 직접 WebP 화질 65로 인코딩해 담는다(칸 416×416 · 아홉 칸 유지, 🐰 결정 C).
  for (const o of ['base', 'bee', 'strawberry', 'detective'])
    for (const k of ['poke', 'pat', 'hug', 'tail']) {
      const f = join(root, 'assets/touch', o, k + '.webp');
      if (existsSync(f)) castArt[`touch.${o}.${k}`] = `data:image/webp;base64,${readFileSync(f).toString('base64')}`;
    }
  // 첫인사 v2: 왼쪽에서 책상 위로 뛰어오는 아홉 칸(416px). 신규 사용자에게 한 번 재생한다.
  if (existsSync(join(root, 'assets/mascot/hello-v2.webp'))) castArt.hello = `data:image/webp;base64,${readFileSync(join(root, 'assets/mascot/hello-v2.webp')).toString('base64')}`;
  // 탐정단 첫 의뢰: 편지를 든 꿀벌 배달부(한 번 재생하는 투명 애니메이션 82칸)와 그 마지막 칸 정지 그림
  for (const [k, f] of [['postbee', 'postbee.webp'], ['postbeeStill', 'postbee-still.webp']]) {
    const file = join(root, 'assets/detective', f);
    if (existsSync(file)) castArt[k] = `data:image/webp;base64,${readFileSync(file).toString('base64')}`;
  }
  // 탐정단 시즌 기념사진 두 장(1536×1024, 원본 PNG에서 WebP로. 축소판과 크게 보기 · 저장이 같은 한 벌을 쓴다)
  for (const n of [1, 2]) {
    const f = join(root, 'assets/detective', `album-s${n}.webp`);
    if (existsSync(f)) castArt[`album.detective-s${n}`] = `data:image/webp;base64,${readFileSync(f).toString('base64')}`;
  }
  // 목욕 도구 세 가지와 무지개 거품(투명 256px 네 장)
  const bathArt = dirArt('assets/bath');
  const src = readFileSync(join(root, 'src/ui/mascotAssets.ts'), 'utf8');
  const types = src.replace(/export const SPRITES[^\n]*\n/, '').replace(/export const SHOP[^\n]*\n/, '').replace(/export const POSES[^\n]*\n/, '').replace(/export const BADGES[^\n]*\n/, '').replace(/export const CARD_ART[^\n]*\n/, '').replace(/export const SNACK_ART[^\n]*\n/, '').replace(/export const PANTRY_ART[^\n]*\n/, '').replace(/export const REPLY_ART[^\n]*\n/, '').replace(/export const GIFT_ART[^\n]*\n/, '').replace(/export const WALK_ART[^\n]*\n/, '').replace(/export const BED_ART[^\n]*\n/, '').replace(/export const CAST_ART[^\n]*\n/, '').replace(/export const BATH_ART[^\n]*\n/, '').replace("'../core/shop'", "'../core/shop'");
  writeFileSync(
    join(root, 'src/ui/mascotAssets.generated.ts'),
    `${types}\nexport const SPRITES: Record<string, SpriteDef> = ${JSON.stringify(out)};\nexport const SHOP: ShopCatalog | null = ${JSON.stringify(shop)};\nexport const POSES: Record<string, PoseDef> = ${JSON.stringify(poses)};\nexport const BADGES: Record<string, string> = ${JSON.stringify(badges)};\nexport const CARD_ART: Record<string, string> = ${JSON.stringify(cardArt)};\n\nexport const SNACK_ART: Record<string, string> = ${JSON.stringify(snackArt)};\nexport const PANTRY_ART: Record<string, string> = ${JSON.stringify(pantryArt)};\nexport const REPLY_ART: Record<string, string> = ${JSON.stringify(replyArt)};\nexport const GIFT_ART: Record<string, string> = ${JSON.stringify(giftArt)};\nexport const WALK_ART: Record<string, string> = ${JSON.stringify(walkArt)};\nexport const BED_ART: Record<string, string> = ${JSON.stringify(bedArt)};\nexport const CAST_ART: Record<string, string> = ${JSON.stringify(castArt)};\nexport const BATH_ART: Record<string, string> = ${JSON.stringify(bathArt)};`,
  );
}
writeMascotAssets();

const meta = pkg.englisu;
const banner = [
  `//@name ${meta.pluginName}`,
  `//@display-name ${meta.displayName}`,
  `//@api 3.0`,
  `//@version ${pkg.version}`,
  meta.updateUrl ? `//@update-url ${meta.updateUrl}` : null,
  meta.homepage ? `//@link ${meta.homepage} 사용 설명서` : null,
  `// EngliSu ${pkg.version} · MIT License · 이 파일은 빌드 결과물입니다.`,
]
  .filter(Boolean)
  .join('\n');

const common = {
  bundle: true,
  format: 'iife',
  target: 'es2020',
  legalComments: 'none',
  define: { __VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    {
      name: 'mascot-assets',
      setup(b) {
        b.onResolve({ filter: /\/mascotAssets$/ }, () => ({ path: join(root, 'src/ui/mascotAssets.generated.ts') }));
      },
    },
  ],
  logLevel: 'info',
};

if (!dev) {
  mkdirSync(join(root, 'dist'), { recursive: true });
  await build({ ...common, entryPoints: [join(root, 'src/main.ts')], outfile: join(root, 'dist/englisu.js'), minify: true, banner: { js: banner } });
  const size = readFileSync(join(root, 'dist/englisu.js')).length;
  // 배포 파일에는 HTML 주석 여는 표기가 있으면 안 된다(리수가 플러그인을 HTML 안에 넣는다). 있으면 빌드를 실패시킨다.
  const opener = '\x3C!--';
  if (readFileSync(join(root, 'dist/englisu.js'), 'utf8').includes(opener)) {
    console.error('빌드 실패: dist/englisu.js 에 HTML 주석 여는 표기가 들어 있어요. 정규식이나 문자열에서 \\x3C!-- 로 바꿔 주세요.');
    process.exit(1);
  }
  // 배포 파일에 만든 사람들의 별명이 들어가면 안 된다. 번들은 한글을 \\uXXXX 로 적으므로 풀어서 찾는다(그대로 찾으면 늘 0건으로 보인다).
  // 별명은 이 파일에 글자로 적지 않고 코드값으로 둔다.
  const plain = readFileSync(join(root, 'dist/englisu.js'), 'utf8').replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const nick = [[0xcba0], [0xcc0c, 0xc090, 0xc090], [0xd074, 0xb85c, 0xca29]].map((c) => String.fromCharCode(...c)).filter((n) => plain.includes(n));
  if (nick.length) {
    console.error(`빌드 실패: dist/englisu.js 에 별명 ${nick.length}종이 들어 있어요(문자열 안의 CSS 주석 등). src 에서 지워 주세요.`);
    process.exit(1);
  }
  console.log(`dist/englisu.js ${(size / 1024).toFixed(0)} KB · v${pkg.version}`);
} else {
  mkdirSync(join(root, 'dist-dev'), { recursive: true });
  writeFileSync(
    join(root, 'dist-dev/index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>EngliSu dev</title></head><body><script src="./dev.js"></script></body></html>`,
  );
  const opts = { ...common, entryPoints: [join(root, 'src/dev/main.ts')], outfile: join(root, 'dist-dev/dev.js'), sourcemap: 'inline' };
  if (serve) {
    const ctx = await context(opts);
    await ctx.watch();
    const { port } = await ctx.serve({ servedir: join(root, 'dist-dev'), port: 5199 });
    console.log(`가상 채팅 개발 화면: http://localhost:${port}/`);
  } else {
    await build(opts);
  }
}
