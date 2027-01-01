/* ARLYX image optimizer
 * Use only for images intended for public/site display or message previews.
 * Never run this on ZIPs, source files, or official project deliverables.
 */
(function(global){
  async function optimizeImage(file, options={}){
    if(!(file instanceof File) || !file.type.startsWith('image/')) return file;
    if(file.type==='image/gif' || file.type==='image/svg+xml' || file.type==='image/avif') return file;
    const maxSide=options.maxSide||1920;
    const quality=options.quality||0.82;
    if(file.size <= (options.skipBelowBytes||350*1024) && !options.force) return file;
    const bitmap=await createImageBitmap(file);
    try{
      const scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height));
      const width=Math.max(1,Math.round(bitmap.width*scale));
      const height=Math.max(1,Math.round(bitmap.height*scale));
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext('2d',{alpha:true});
      if(!ctx) return file;
      ctx.drawImage(bitmap,0,0,width,height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
      if(!blob || blob.size>=file.size) return file;
      const stem=file.name.replace(/\.[^.]+$/,'')||'image';
      return new File([blob],stem+'.webp',{type:'image/webp',lastModified:Date.now()});
    } finally { bitmap.close(); }
  }
  global.ARLYXMedia={optimizeImage};
})(window);
