import {deflateSync, inflateSync} from 'node:zlib';

const TABLE = Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?(0xedb88320^(n>>>1)):n>>>1;return n>>>0;});
function crc(bytes){let value=0xffffffff;for(const b of bytes)value=TABLE[(value^b)&255]^(value>>>8);return(value^0xffffffff)>>>0;}
function chunk(name,data){const type=Buffer.from(name),result=Buffer.allocUnsafe(data.length+12);result.writeUInt32BE(data.length,0);type.copy(result,4);data.copy(result,8);result.writeUInt32BE(crc(result.subarray(4,data.length+8)),data.length+8);return result;}
/** Archival packaging only. Decoded RGBA8 identity, not zlib version, is authoritative. */
export function pngRGBA(width,height,pixels){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>16777216||pixels.length!==width*height*4)throw new RangeError('Invalid bounded PNG dimensions or pixel buffer');
  const raw=Buffer.allocUnsafe(height*(1+width*4));
  for(let y=0;y<height;y++){const row=y*(1+width*4);raw[row]=0;raw.set(pixels.subarray(y*width*4,(y+1)*width*4),row+1);}
  const header=Buffer.alloc(13);header.writeUInt32BE(width,0);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
export function decodeRGBA(png){
  const bytes=Buffer.from(png);if(!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw new RangeError('Not PNG');
  let width=0,height=0,ended=false;const blocks=[];
  for(let p=8;p<bytes.length;){const size=bytes.readUInt32BE(p);if(p+size+12>bytes.length)throw new RangeError('Truncated PNG');const type=bytes.toString('ascii',p+4,p+8),data=bytes.subarray(p+8,p+8+size);if(crc(bytes.subarray(p+4,p+8+size))!==bytes.readUInt32BE(p+8+size))throw new RangeError('Bad PNG CRC');if(type==='IHDR'){width=data.readUInt32BE(0);height=data.readUInt32BE(4);if(data[8]!==8||data[9]!==6||data[12]!==0)throw new RangeError('Expected noninterlaced RGBA8');}if(type==='IDAT')blocks.push(data);p+=size+12;if(type==='IEND'){ended=true;if(p!==bytes.length)throw new RangeError('Trailing PNG data');break;}}
  if(!ended||!width||!height||width*height>16777216)throw new RangeError('Invalid PNG');const raw=inflateSync(Buffer.concat(blocks),{maxOutputLength:height*(1+width*4)});if(raw.length!==height*(1+width*4))throw new RangeError('PNG length mismatch');const pixels=new Uint8Array(width*height*4);for(let y=0;y<height;y++){const row=y*(1+width*4);if(raw[row]!==0)throw new RangeError('Expected filter zero');pixels.set(raw.subarray(row+1,row+1+width*4),y*width*4);}return{width,height,pixels};
}
