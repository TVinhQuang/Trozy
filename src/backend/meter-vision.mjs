import {GEMINI_VISION_DIGEST} from '../ai/gemini.mjs';
import {id,now} from './model.mjs';
import {fail} from './domain.mjs';
import {assertMeterSubmissionBaseline} from './meter-workflow.mjs';

export const ENGINE='gemini-vision';
export const PROPOSAL_TTL_MS=31*24*60*60*1000;
const unit=utility=>utility==='electric'?'kWh':'m3';
const must=(condition,message,status=400)=>{if(!condition)fail(status,message);};

export function visionStatus(enabled){
 return {available:enabled,automaticAvailable:enabled,engine:ENGINE,
  message:enabled?'Gemini Vision đề xuất phần nguyên. Hãy đối chiếu ảnh trước khi lưu.':'Gemini Vision chưa sẵn sàng. Hãy xem ảnh và nhập chỉ số thủ công.'};
}

export function assertReadable(store,row,version){
 must(Number.isSafeInteger(version)&&version>=1,'Phiên bản bộ ảnh không hợp lệ.');
 must(row.status==='pending'&&row.version===version,'Bộ ảnh đã thay đổi. Hãy tải lại dữ liệu.',409);
 assertMeterSubmissionBaseline(store,row);
 if(row.source!=='owner'){
  const tenant=store.get('tenants',row.tenantId);
  must(tenant?.status==='active'&&tenant.roomId===row.roomId&&store.list('contracts',row.ownerId).some(contract=>contract.tenantId===row.tenantId&&contract.roomId===row.roomId&&contract.status==='active'&&row.period>=contract.startDate.slice(0,7)&&row.period<=contract.endDate.slice(0,7)),'Lượt thuê đã thay đổi. Hãy kiểm tra dữ liệu trước khi đọc ảnh.',409);
 }
}

export function validProposal(proposal,row,fileId){
 const reading=proposal?.reading;
 return proposal?.engine===ENGINE&&proposal.modelDigest===GEMINI_VISION_DIGEST&&
  proposal.status==='ready'&&proposal.requiresConfirmation===true&&proposal.fileId===fileId&&
  proposal.submissionVersion===row.version&&proposal.submissionId===row.id&&Date.parse(proposal.expiresAt)>Date.now()&&
  typeof proposal.model==='string'&&proposal.model.length>0&&proposal.model.length<=120&&
  proposal.visionEvidence?.provider==='gemini'&&proposal.visionEvidence.model===proposal.model&&
  reading?.unit===unit(row.utility)&&Number.isSafeInteger(reading.integerValue)&&
  reading.integerValue>=0&&reading.integerValue<=999999999&&reading.displayText===String(reading.integerValue);
}

export function visionOutcome(result,row,fileId){
 if(result?.status==='needs_review'&&!result.reading)return {
  status:'needs_review',proposal:null,reason:'Gemini Vision chưa đọc rõ phần nguyên. Hãy xem ảnh và nhập tay hoặc yêu cầu chụp lại.'
 };
 const {reading,model,modelDigest,engine,status,visionEvidence}=result||{};
 const proposal={
  id:id('meter_prop'),submissionId:row.id,submissionVersion:row.version,fileId,
  createdAt:now(),expiresAt:new Date(Date.now()+PROPOSAL_TTL_MS).toISOString(),
  engine,model,modelDigest,status,requiresConfirmation:true,
  reading:{integerValue:reading?.integerValue,displayText:reading?.displayText,unit:reading?.unit},
  visionEvidence:{provider:visionEvidence?.provider,model:visionEvidence?.model}
 };
 must(validProposal(proposal,row,fileId),'Đề xuất Gemini Vision không hợp lệ.',502);
 return {status:'ready',proposal,reason:'Hãy kiểm tra chỉ số với ảnh gốc trước khi lưu.'};
}

export function confirmVision(proposal,row,input,fileId){
 must(validProposal(proposal,row,fileId)&&proposal.id===input.proposalId,'Đề xuất không còn khớp với ảnh. Hãy đọc lại.',409);
 must(proposal.reading.integerValue===input.value,'Chỉ số đã sửa khác đề xuất. Hãy xác minh như chỉ số nhập tay.');
 return proposal;
}
