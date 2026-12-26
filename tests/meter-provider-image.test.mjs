import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {providerImage} from '../src/cloudflare/provider-image.mjs';

for(const type of ['jpeg','png','webp']){
 test('UC28 · '+type+' metadata never leaves the Worker, including on retry',async()=>{
  const marker='ONLY_FOR_TROZY';
  const original=await sharp('tests/fixtures/meter-synthetic.png').withExif({IFD0:{Artist:marker}})[type]().toBuffer();
  assert.ok(original.includes(marker));
  const sent=providerImage(original);
  assert.equal(sent.bytes.includes(marker),false);
  assert.ok(original.includes(marker));
  assert.equal(sent.mime,'image/'+type);
  const decoded=b=>sharp(b).removeAlpha().raw().toBuffer();
  assert.deepEqual(await decoded(sent.bytes),await decoded(original));
  const tiny=await sharp(original).resize(1,1)[type]().toBuffer();
  assert.equal(providerImage(tiny),null);
  assert.equal(providerImage(original.subarray(0,original.length-8)),null);
 });
}
test('UC28 · unsupported and truncated photos stay available for manual review only',()=>{
 for(const value of [[],[255,216,255],[0,1,2]])assert.equal(providerImage(Buffer.from(value)),null);
});
