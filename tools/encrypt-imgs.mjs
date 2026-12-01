// 用法：CCNA_PW=密碼 node tools/encrypt-imgs.mjs <圖片資料夾> <清單.json> <輸出資料夾>
// 每張題目圖用與題庫相同的金鑰（PBKDF2-SHA256 → AES-256-GCM）加密成 <名稱>.bin = IV(12) + 密文 + 標籤。
// IV 由內容雜湊決定，同一張圖重跑結果相同，git 不會每次都改。
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { pbkdf2Sync, createCipheriv, createHmac } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const [srcDir, list, outDir] = process.argv.slice(2);
const pw = process.env.CCNA_PW || '';
if (!srcDir || !list || !outDir || pw.length < 8) { console.error('參數或密碼不足'); process.exit(1); }
const salt = Buffer.from(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'salt.txt'), 'utf8').trim(), 'base64');
const key = pbkdf2Sync(pw, salt, 600000, 32, 'sha256');
const names = JSON.parse(readFileSync(list, 'utf8'));
mkdirSync(outDir, { recursive: true });
let n = 0;
for (const name of names) {
  const data = readFileSync(join(srcDir, name));
  const iv = createHmac('sha256', key).update(name).update(data).digest().subarray(0, 12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const out = Buffer.concat([iv, c.update(data), c.final(), c.getAuthTag()]);
  const fp = join(outDir, name + '.bin');
  if (!existsSync(fp) || !readFileSync(fp).equals(out)) { writeFileSync(fp, out); n++; }
}
const keep = new Set(names.map(x => x + '.bin'));
for (const f of readdirSync(outDir)) if (f.endsWith('.bin') && !keep.has(f)) unlinkSync(join(outDir, f));
console.log(`已加密圖片：${names.length} 張（更新 ${n} 張）`);
