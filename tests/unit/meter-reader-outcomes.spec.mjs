import sharp from 'sharp';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGeminiClient } from '../../src/ai/gemini.mjs';
import { createMeterReaderService } from '../../src/backend/meter-reader-service.mjs';
import { createMeterAutomaticService } from '../../src/backend/meter-automatic.mjs';
import { createMeterSubmissionService } from '../../src/backend/meter-submissions.mjs';
import { fixture, note } from '../fixtures/manual-meter-fixture.mjs';
import { corners, ready } from '../fixtures/meter-readout.mjs';

describe('Bằng chứng đọc đồng hồ và thao tác duyệt ảnh', () => {
  let f, bytes, close;
  beforeAll(async () => {
    bytes = await sharp({create:{width:240,height:90,channels:3,background:'#ddd'}}).png().toBuffer();
  });
  beforeEach(() => { f = fixture({after: fn => { close = fn; }}); });
  afterEach(() => close());

  function submit(utility = 'electric') {
    const fileId = f.file({bytes});
    const receipt = f.service.submitPhotos(f.tenant, f.request(utility, fileId));
    return { id: receipt.id, input: { fileId, version: 1 } };
  }
  function reader(options = {}) {
    return createMeterReaderService(f.store, {status: async () => ({automaticAvailable:false}),
      visionEnabled: () => false, ...options});
  }
  function finance() { return [f.store.list('readings'), f.store.list('invoices')]; }
  function proposals() { return f.store.db.prepare('SELECT id, used_at FROM meter_reader_proposals').all(); }
  function approval(input, value, proposalId) {
    return { decision:'approve', version:input.version, value, selectedFileId:input.fileId, imageChecked:true, note, proposalId };
  }
  function vision(reply) {
    const fetchImpl = vi.fn(async () => Response.json({candidates:[{finishReason:'STOP', content:{parts:[{text:JSON.stringify(reply)}]}}]}));
    const client = createGeminiClient({env:() => ({GEMINI_API_KEY:'fixture',GEMINI_MODELS:'test-model'}), fetchImpl});
    return {visionEnabled:() => true, visionFallback:client.geminiVisionMeter};
  }

  it.each(['electric','water'])('Kết quả %s tại máy ghi đúng bằng chứng và không gọi bộ đọc dự phòng', async utility => {
    const {id,input} = submit(utility), before = finance();
    const fallback = vi.fn();
    const service = reader({run:ready, visionEnabled:() => true, visionFallback:fallback});
    const outcome = await service.automatic(f.owner,id,input,null);
    expect(outcome.proposal).toMatchObject({profileSource:'image', submissionVersion:1, fileId:input.fileId,
      requiresConfirmation:true, layoutEvidence:{complete:true}, reading:{displayText:'13010.4',integerValue:13010}});
    expect(outcome.trace.map(s => [s.stage,s.status])).toEqual([
      ['normalize','ok'],['local_ocr','ok'],['gemini_vision','skipped'],['final','ok']]);
    expect(fallback).not.toHaveBeenCalled();
    expect(proposals()).toEqual([{id:outcome.proposal.id,used_at:null}]);
    expect(finance()).toEqual(before);
  });

  it('Chọn vùng tay cho điện và đối chiếu phần lẻ trước khi dùng đề xuất', async () => {
    const {id,input} = submit(), before = finance();
    const run = vi.fn(async request => request.mode === 'locate'
      ? {width:240,height:90,status:'selected',candidates:[{corners,confidence:0.94}],warnings:[]}
      : ready({...request, profile:{digits:request.digits,decimals:request.decimals}}));
    const service = reader({run}), digits = {digits:6,decimals:1};
    expect(await service.preview(f.owner,id,input.fileId)).toMatchObject({width:240,height:90});
    const located = await service.locate(f.owner,id,{...input,...digits});
    expect(located.candidates).toEqual([{corners,confidence:0.94}]);
    const {proposal} = await service.read(f.owner,id,{...input,...digits,corners:located.candidates[0].corners,regionConfirmed:true});
    expect(proposal.ocrEvidence.scope).toBe('owner-region');
    expect(finance()).toEqual(before);
    const review = approval(input,proposal.reading.integerValue,proposal.id);
    expect(() => f.service.review(f.owner,id,review)).toThrow(/phần lẻ/);
    expect(proposals()[0].used_at).toBeNull();
    const done = f.service.review(f.owner,id,{...review,fractionalChecked:true});
    expect(done.submission.verificationSource).toBe('paddleocr-and-human');
    expect(done.reading).toMatchObject({electricNew:13010,confirmed:false});
    expect(proposals()[0].used_at).toBeTruthy();
  });

  it('Hàng đợi chỉ ghi nhớ cấu hình suy ra từ ảnh sau khi chủ nhà đối chiếu và duyệt thành công', async () => {
    const {id,input} = submit();
    const queue = createMeterAutomaticService(f.store,reader({run:ready}));
    try {
      queue.enqueue(id);
      queue.enqueue(id);
      const poll = () => queue.get(f.owner,id,input.fileId);
      await vi.waitFor(() => expect(poll().status).toBe('ready'));
      const {proposal} = poll();
      expect(queue.revision(f.owner)).toHaveLength(1);
      expect(queue.getProfile(f.owner,'room_101','electric').profile).toBeNull();
      const service = createMeterSubmissionService(f.store,{onReviewed:queue.rememberVerifiedLayout});
      const review = approval(input,proposal.reading.integerValue,proposal.id);
      expect(() => service.review(f.owner,id,review)).toThrow(/phần lẻ/);
      expect(queue.getProfile(f.owner,'room_101','electric').profile).toBeNull();
      service.review(f.owner,id,{...review,fractionalChecked:true});
      expect(queue.getProfile(f.owner,'room_101','electric').profile).toMatchObject({digits:6,decimals:1,version:1});
      expect(f.store.list('meterProfiles',f.owner.id)).toEqual([expect.objectContaining({source:'image-and-review',sourceSubmissionId:id})]);
    } finally { await queue.close(); }
  });

  it('Bộ định vị trả vùng sai hình học không tạo đề xuất', async () => {
    const {id,input} = submit();
    const service = reader({run:async () => ({status:'selected',width:240,height:90,candidates:[{corners:[[0,0]],confidence:1}]})});
    await expect(service.locate(f.owner,id,input)).rejects.toMatchObject({status:502});
    expect(proposals()).toEqual([]);
  });
  it('Luồng duyệt tay kết thúc trong lúc bộ đọc chạy thì kết quả đến sau bị bỏ', async () => {
    const {id,input} = submit();
    const service = reader({run:async request => {
      f.service.review(f.owner,id,approval(input,f.prior.electricNew + 1,undefined));
      return ready(request);
    }});
    await expect(service.automatic(f.owner,id,input,null)).rejects.toMatchObject({status:409});
    expect(proposals()).toEqual([]);
    expect(f.store.get('meterSubmissions',id)).toMatchObject({version:2,verificationSource:'manual'});
  });
  it('Chỉ khi chủ nhà duyệt ảnh mới ghi đề xuất số nguyên của dịch vụ dự phòng vào kỳ nước', async () => {
    const {id,input} = submit('water'), value = f.prior.waterNew + 1, before = finance();
    const service = reader(vision({readable:true,uncertain:false,reading:value,unit:'m3',reason:'Số nguyên rõ'}));
    const outcome = await service.automatic(f.owner,id,input,null);
    expect(outcome.proposal).toMatchObject({source:'automatic',profileSource:'gemini-vision',fallbackFrom:'local_unavailable',
      reading:{integerValue:value,unit:'m3',fractionalDigits:''}});
    expect(outcome.trace.map(s => s.status)).toEqual(['ok','skipped','ok','ok']);
    expect(finance()).toEqual(before);
    const reviewed = f.service.review(f.owner,id,approval(input,value,outcome.proposal.id));
    expect(reviewed.reading).toMatchObject({waterNew:value,confirmed:false});
    expect(proposals()[0].used_at).toBeTruthy();
  });
  it('Ảnh không rõ ở dịch vụ dự phòng chuyển cho chủ nhà kiểm tra thủ công', async () => {
    const {id,input} = submit('water'), before = finance();
    const service = reader(vision({readable:false,uncertain:true,reading:null,unit:'m3',reason:'Lóa sáng'}));
    const outcome = await service.automatic(f.owner,id,input,null);
    expect(outcome).toMatchObject({status:'needs_review',proposal:null});
    expect(outcome.trace.map(s => s.status)).toEqual(['ok','skipped','miss','miss']);
    expect(proposals()).toEqual([]);
    expect(finance()).toEqual(before);
  });
  it('Cả hai bộ đọc mất kết nối vẫn cho xem ảnh gốc và nhập tay', async () => {
    const {id,input} = submit();
    const service = reader({run:async () => {throw new Error('local offline');}, visionEnabled:() => true,
      visionFallback:async () => {throw new Error('provider offline');}});
    await expect(service.automatic(f.owner,id,input,null)).rejects.toMatchObject({status:503, trace:[
      expect.objectContaining({status:'ok'}),expect.objectContaining({status:'error'}),expect.objectContaining({status:'error'})]});
    expect(proposals()).toEqual([]);
    expect(await service.preview(f.owner,id,input.fileId)).toMatchObject({width:240,height:90});
    expect(f.service.review(f.owner,id,approval(input,f.prior.electricNew + 1,undefined)).submission.verificationSource).toBe('manual');
  });
});
