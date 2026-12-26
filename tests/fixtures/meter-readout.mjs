import {GEMINI_VISION_DIGEST} from '../../src/ai/gemini.mjs';

export function ready(input,{integerValue=13010}={}){
 const model='fixture-vision';
 return {
  status:'ready',engine:'gemini-vision',model,modelDigest:GEMINI_VISION_DIGEST,
  visionEvidence:{provider:'gemini',model},
  reading:{integerValue,displayText:String(integerValue),unit:input.utility==='water'?'m3':'kWh'}
 };
}
