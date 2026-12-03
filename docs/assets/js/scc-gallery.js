
(function(){
  'use strict';
  // Initialize once, even if the include appears more than once.
  if(window.sccCompactGalleryInitialized)return;

  let libraryPromise;
  const cache=new Map();
  const keys=['FocalLength','FNumber','ExposureTime','ISO'];
  function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
  function library(src){
    if(window.exifr&&typeof window.exifr.parse==='function')return Promise.resolve(window.exifr);
    if(!libraryPromise)libraryPromise=new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src=src;
      s.onload=()=>window.exifr&&typeof window.exifr.parse==='function'?resolve(window.exifr):reject(Error('EXIF library unavailable'));
      s.onerror=()=>{s.remove();reject(Error('EXIF library unavailable'));};document.head.appendChild(s);
    }).catch(e=>{libraryPromise=null;throw e;});
    return libraryPromise;
  }
  function read(url,src){
    if(cache.has(url))return cache.get(url);
    const p=library(src).then(async lib=>{
      const r=await fetch(url,{credentials:'omit'});if(!r.ok)throw Error('Preview metadata request failed');
      return lib.parse(await r.blob(),{pick:keys,gps:false,ifd1:false,xmp:false,iptc:false,icc:false,makerNote:false,userComment:false});
    }).catch(e=>{cache.delete(url);throw e;});
    cache.set(url,p);if(cache.size>100)cache.delete(cache.keys().next().value);return p;
  }
  function numeric(v){return typeof v==='number'&&Number.isFinite(v)?v:null;}
  function rounded(v){return String(Number(v.toFixed(2)));}
  function shutter(v){return numeric(v)!==null&&v>0?(v<1?'1/'+Math.round(1/v)+' s':rounded(v)+' s'):'';}
  function format(data){
    const d=data||{}, num=(v,prefix,suffix)=>numeric(v)!==null?prefix+rounded(v)+suffix:'';
    const primary=[['Shutter',shutter(d.ExposureTime)],['Aperture',num(d.FNumber,'f/','')],['ISO',num(d.ISO,'','')],['Focal length',num(d.FocalLength,'',' mm')]].filter(x=>x[1]);
    return {primary};
  }
  document.addEventListener('click',function(e){
    const button=e.target.closest('.scc-gallery-photo');if(!button)return;
    const grid=button.closest('[data-scc-gallery]');if(!grid)return;
    const $=[window.jQuery,window.$].find(j=>j&&j.fancybox&&/^2\./.test(j.fancybox.version||'')),fb=$&&$.fancybox;
    if(!fb||!/^2\./.test(fb.version||'')){console.warn('SCC gallery: Fancybox 2 is not loaded.');return;}
    e.preventDefault();
    e.stopImmediatePropagation();
    const buttons=Array.from(grid.querySelectorAll('.scc-gallery-photo'));
    const group=buttons.map(b=>({href:b.getAttribute('href').replace(/"/g,'%22'),type:'image',exifUrl:b.dataset.preview,caption:b.dataset.sccCaption,credit:b.dataset.credit,title:' '}));
    try { fb.open(group,{
      index:buttons.indexOf(button),wrapCSS:'scc-gallery-fancybox',padding:10,margin:[22,24,22,24],fitToView:true,maxHeight:'68%',autoSize:true,arrows:true,closeBtn:true,loop:false,preload:1,mouseWheel:false,autoPlay:false,nextClick:false,closeClick:false,nextEffect:'fade',prevEffect:'fade',
      keys:{next:{39:'left'},prev:{37:'right'},close:[27],play:[],toggle:[]},helpers:{title:{type:'inside',position:'bottom'},overlay:{locked:true}},
      beforeShow:function(){
        const panel=node('div','scc-fb-panel');panel.appendChild(node('div','scc-fb-counter',(this.index+1)+' of '+group.length));
        if(this.caption)panel.appendChild(node('p','scc-photo-full-caption',this.caption));
        if(this.credit)panel.appendChild(node('p','scc-photo-credit',this.credit));
        panel.appendChild(node('p','scc-photo-rights','Presented for portfolio and editorial viewing. All rights reserved. Usage and distribution restrictions may apply.'));
        this.title=panel.outerHTML;this.inner.find('img').attr('alt',this.caption||this.credit||'Photograph');
      },
      afterShow:function(){
        const item=this,wrap=item.wrap[0],panel=wrap.querySelector('.scc-fb-panel');if(!panel)return;
        const current=()=>fb.current===item&&fb.isOpen&&!fb.isClosing&&panel.isConnected;
        const overlay=node('div','scc-exif-grid');overlay.hidden=true;overlay.style.opacity='0';overlay.style.transition=window.matchMedia('(prefers-reduced-motion: reduce)').matches?'none':'opacity 180ms ease';item.inner[0].appendChild(overlay);
        read(item.exifUrl,grid.dataset.exifLibrary).then(raw=>{
          if(!current())return;const data=format(raw);
          data.primary.forEach(([label,value])=>{const cell=node('div','scc-exif-cell');cell.append(node('strong','',value),node('span','',label));overlay.appendChild(cell);});
          // Preserve the initial caption dimensions; metadata must not resize the viewer.
          overlay.hidden=!data.primary.length;
          if(data.primary.length)requestAnimationFrame(()=>{if(current())overlay.style.opacity='1';});
        }).catch(error=>console.warn('Gallery EXIF:',error));
        let touch=null;const stage=item.outer[0];
        stage.addEventListener('touchstart',ev=>{touch=ev.touches.length===1?[ev.touches[0].clientX,ev.touches[0].clientY]:null;},{passive:true});
        stage.addEventListener('touchcancel',()=>{touch=null;},{passive:true});
        stage.addEventListener('touchend',ev=>{if(!touch||!ev.changedTouches.length)return;const dx=ev.changedTouches[0].clientX-touch[0],dy=ev.changedTouches[0].clientY-touch[1];touch=null;if(current()&&Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5){if(dx<0)fb.next();else fb.prev();}},{passive:true});
      },
      afterClose:function(){if(button.isConnected)button.focus();}
    }); } catch(error) {
      console.error('SCC enhanced gallery failed; opening standard Fancybox.',error);
      fb.open(group.map(photo=>({href:photo.href,type:'image',title:node('span','', [photo.caption,photo.credit].filter(Boolean).join(' — ')).outerHTML})),{index:buttons.indexOf(button),helpers:{title:{type:'outside'}}});
    }
  },true);
  document.addEventListener('keydown',function(e){
    const photo=e.target.closest('.scc-gallery-photo');
    if(photo&&(e.key==='Enter'||e.key===' ')){e.preventDefault();photo.click();}
  });
  window.sccCompactGalleryInitialized=true;
  console.info("SCC compact gallery initialized");
})();
