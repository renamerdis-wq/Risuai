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
    }
  }
  // 프레임별 자리 보정과 머리 기준점
  if (existsSync(join(dir, 'motion.json'))) {
    const motion = JSON.parse(readFileSync(join(dir, 'motion.json'), 'utf8'));
    for (const name of Object.keys(out)) {
      if (motion.offset?.[name]) out[name].offset = motion.offset[name];
      if (motion.anchors?.[name]) out[name].anchors = motion.anchors[name];
      out[name].size = motion.size || 416;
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
  const src = readFileSync(join(root, 'src/ui/mascotAssets.ts'), 'utf8');
  const types = src.replace(/export const SPRITES[^\n]*\n/, '').replace(/export const SHOP[^\n]*\n/, '').replace("'../core/shop'", "'../core/shop'");
  writeFileSync(
    join(root, 'src/ui/mascotAssets.generated.ts'),
    `${types}\nexport const SPRITES: Record<string, SpriteDef> = ${JSON.stringify(out)};\nexport const SHOP: ShopCatalog | null = ${JSON.stringify(shop)};\n`,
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
  `// EngliSu ${pkg.version} · MIT License · 이 파일은 빌드 결과물입니다. 소스는 저장소의 englisu/src 를 보세요.`,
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
