function pngRGB(width,height,rgba) {
  const data=new Uint8Array(height*(width*3+1));for(let y=0;y<height;y++)for(let x=0;x<width;x++){let p=(y*width+x)*4,q=y*(width*3+1)+1+x*3;data[q]=rgba[p];data[q+1]=rgba[p+1];data[q+2]=rgba[p+2];}
  const buf=[];let bits=0,count=0;
  function write(v,n){bits|=v<<count;count+=n;while(count>=8){buf.push(bits&255);bits>>>=8;count-=8;}}
  function rev(v,n){let r=0;for(let i=0;i<n;i++)r=(r<<1)|((v>>>i)&1);return r;}
  function sym(s){let v,n;if(s<=143){v=s+48;n=8;}else if(s<=255){v=s-144+400;n=9;}else if(s<=279){v=s-256;n=7;}else{v=s-280+192;n=8;}write(rev(v,n),n);}
  const lb=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],le=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
  const db=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],de=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
  const last=new Int32Array(65536);last.fill(-1);
  const key=i=>((data[i]*251+data[i+1])*251+data[i+2])&65535;
  write(1,1);write(1,2);
  for(let i=0;i<data.length;){let length=0,distance=0;
    if(i+2<data.length){let k=key(i),p=last[k];last[k]=i;if(p>=0&&i-p<=32768){let n=0,max=Math.min(258,data.length-i);while(n<max&&data[p+n]===data[i+n])n++;if(n>=3){length=n;distance=i-p;}}}
    if(length>=3){let l=lb.length-1;while(lb[l]>length)l--;sym(257+l);write(length-lb[l],le[l]);let d=db.length-1;while(db[d]>distance)d--;write(rev(d,5),5);write(distance-db[d],de[d]);for(let j=1;j<length&&i+j+2<data.length;j++)last[key(i+j)]=i+j;i+=length;}
    else{sym(data[i]);i++;}
  }
  sym(256);if(count)buf.push(bits&255);
  let a=1,b=0;for(const v of data){a=(a+v)%65521;b=(b+a)%65521;}
  const be=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];
  const z=[0x78,0x01,...buf,...be((b<<16)|a)];let out=[137,80,78,71,13,10,26,10];
  const crcTable=Array.from({length:256},(_,n)=>{for(let j=0;j<8;j++)n=(n&1)?(0xedb88320^(n>>>1)):n>>>1;return n>>>0;});
  function chunk(type,arr){let t=Array.from(type,c=>c.charCodeAt(0)),c=0xffffffff;for(const v of t)c=crcTable[(c^v)&255]^(c>>>8);for(const v of arr)c=crcTable[(c^v)&255]^(c>>>8);out.push(...be(arr.length),...t);for(const v of arr)out.push(v);out.push(...be((c^0xffffffff)>>>0));}
  chunk("IHDR",[...be(width),...be(height),8,2,0,0,0]);chunk("IDAT",z);chunk("IEND",[]);return Uint8Array.from(out);
}
export {pngRGB};
