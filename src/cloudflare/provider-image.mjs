import {rasterMimeFromBytes} from '../shared/raster-image.mjs';

// Worker has no sharp. Copy only raster chunks into a separate request buffer.
// Never mutate the evidence or fall back to forwarding the source on failure.
export function providerImage(source){
  if(!Buffer.isBuffer(source)||source.length>5*1024*1024)return null;
  const mime=rasterMimeFromBytes(source);
  const frame=mime==='image/jpeg'?jpeg(source):mime==='image/png'?png(source):mime==='image/webp'?webp(source):null;
  if(!frame)return null;
  const {width,height}=frame;
  if(Math.max(width,height)<180||Math.min(width,height)<28||Math.max(width,height)>8000||width*height>12000000)return null;
  return {...frame,mime};
}

function jpeg(b){
  let pos=2,width,height,scans=0;
  const chunks=[b.subarray(0,2)];
  while(pos<b.length&&chunks.length<2048){
    const start=pos;
    if(b[pos]!==255)return null;
    while(b[pos]===255)pos++;
    const marker=b[pos++];
    if(marker===0xd9){
      if(!width||!height||!scans)return null;
      chunks.push(b.subarray(start,pos));
      return {width,height,bytes:Buffer.concat(chunks)};
    }
    if(pos+2>b.length)return null;
    const length=b.readUInt16BE(pos),end=pos+length;
    if(length<2||end>b.length)return null;
    if([0xc0,0xc1,0xc2].includes(marker)){
      if(length<8||width)return null;
      height=b.readUInt16BE(pos+3);
      width=b.readUInt16BE(pos+5);
    }
    // Drop all APP segments (EXIF, IPTC, XMP, thumbnails, ICC) and comments.
    if(marker===0xda){
      if(!width||++scans>100)return null;
      pos=end;
      while(pos<b.length){
        if(b[pos]!==255){pos++;continue;}
        if(b[pos+1]===0||(b[pos+1]>=0xd0&&b[pos+1]<=0xd7)){pos+=2;continue;}
        break;
      }
      if(pos===end)return null;
      chunks.push(b.subarray(start,pos));
      continue;
    }
    if([0xc0,0xc1,0xc2,0xdb,0xc4,0xdd].includes(marker))chunks.push(b.subarray(start,end));
    else if(marker!==0xfe&&(marker<0xe0||marker>0xef))return null;
    pos=end;
  }
  return null;
}

function png(b){
  const chunks=[b.subarray(0,8)];
  let width,height,hasPixels=false;
  for(let p=8;p+12<=b.length&&chunks.length<4096;){
    const size=b.readUInt32BE(p),end=p+size+12;
    const tag=b.toString('latin1',p+4,p+8);
    if(end>b.length||tag==='acTL')return null;
    if(tag==='IHDR'){
      if(p!==8||size!==13)return null;
      width=b.readUInt32BE(p+8);height=b.readUInt32BE(p+12);
    }
    if(tag==='IDAT'&&size)hasPixels=true;
    if(['IHDR','PLTE','IDAT','tRNS','IEND'].includes(tag))chunks.push(b.subarray(p,end));
    if(tag==='IEND')return hasPixels&&width&&height&&!size?{width,height,bytes:Buffer.concat(chunks)}:null;
    p=end;
  }
  return null;
}

function webp(b){
  if(b.length<20||b.readUInt32LE(4)+8!==b.length)return null;
  const parts=[Buffer.from(b.subarray(0,12))];
  let width,height;
  for(let p=12;p<b.length;){
    if(p+8>b.length||parts.length>6)return null;
    const tag=b.toString('latin1',p,p+4),len=b.readUInt32LE(p+4),data=p+8,end=data+len+(len%2);
    if(end>b.length||tag==='ANIM'||tag==='ANMF')return null;
    if(tag==='VP8X'){
      if(len!==10||p!==12||(b[data]&2))return null;
      const header=Buffer.from(b.subarray(p,end));
      header[8]&=0x10;
      parts.push(header);
    }else if(tag==='VP8 '||tag==='VP8L'){
      if(width)return null;
      if(tag==='VP8 '){
        if(len<10||b.readUIntBE(data+3,3)!==0x9d012a)return null;
        width=b.readUInt16LE(data+6)&0x3fff;height=b.readUInt16LE(data+8)&0x3fff;
      }else{
        if(len<5||b[data]!==0x2f)return null;
        const bits=b.readUInt32LE(data+1);
        width=(bits&0x3fff)+1;height=((bits>>>14)&0x3fff)+1;
      }
      parts.push(b.subarray(p,end));
    }else if(tag==='ALPH')parts.push(b.subarray(p,end));
    p=end;
  }
  if(!width||!height)return null;
  const bytes=Buffer.concat(parts);
  bytes.writeUInt32LE(bytes.length-8,4);
  return {width,height,bytes};
}
