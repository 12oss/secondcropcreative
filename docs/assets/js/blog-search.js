(function () {
  'use strict';
  const roots = document.querySelectorAll('[data-blog-search]');
  const page = document.querySelector('[data-blog-search-results]');
  if (!roots.length && !page) return;
  let enginePromise, photoEnginePromise;
  function photoEngine(index) {
    if (!photoEnginePromise) photoEnginePromise = fetch(index).then(r => {
      if (!r.ok) throw Error('Photo index could not be loaded.'); return r.json();
    }).then(photos => {
      if (typeof Fuse === 'undefined') throw Error('Fuse.js could not be loaded.');
      if (!Array.isArray(photos)) throw Error('Invalid photo index.');
      const fuse = new Fuse(photos, {includeScore:true, ignoreLocation:true, threshold:0.27, minMatchCharLength:2,
        keys:[{name:'caption',weight:8},{name:'filename',weight:3}]});
      fuse.photoRecords=photos; return fuse;
    }).catch(error => {photoEnginePromise=null;throw error;});
    return photoEnginePromise;
  }
  const types = {all:'All', sports:'Sports', music:'Music', portraits:'Portraits', blog:'Blog', other:'Other'};
  function typeOf(post) {
    const t = String(post.type || '').toLowerCase();
    return t === 'portrait' ? 'portraits' : ['sports','music','portraits','blog'].includes(t) ? t : 'other';
  }
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function safeURL(value) {
    if (!value) return '';
    try { const url = new URL(value, location.origin); return ['http:','https:'].includes(url.protocol) ? url.href : ''; } catch (_) { return ''; }
  }
  function searchURL(base, query) { const url = new URL(base, location.origin); url.searchParams.set('q',query); if(page && new URLSearchParams(location.search).get('mode')==='photos')url.searchParams.set('mode','photos'); return url.href; }
  function engine(index) {
    if (!enginePromise) enginePromise = fetch(index).then(r => {
      if (!r.ok) throw Error('Search index could not be loaded.'); return r.json();
    }).then(posts => {
      if (typeof Fuse === 'undefined') throw Error('Fuse.js could not be loaded.');
      return new Fuse(posts, {includeScore:true, ignoreLocation:true, threshold:0.32, minMatchCharLength:2,
        keys:[{name:'title',weight:5},{name:'tags',weight:4},{name:'categories',weight:3},{name:'description',weight:3},{name:'type',weight:2},{name:'captions',weight:2},{name:'content',weight:1}]});
    }).catch(error => { enginePromise = null; throw error; });
    return enginePromise;
  }
  function thumbnail(post, cls, fallback) {
    const img = el('img',cls); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
    const backup = safeURL(fallback);
    img.addEventListener('error', function () { if (backup && img.src !== backup) img.src = backup; else img.style.visibility = 'hidden'; });
    const src = safeURL(post.image) || backup;
    if (src) img.src = src; else img.style.visibility = 'hidden';
    return img;
  }
  function suggestion(post) {
    const a = el('a','scc-search-item'); a.href = safeURL(post.url);
    a.appendChild(thumbnail(post,'scc-search-thumb',page && page.dataset.fallback));
    const text = el('div','scc-search-text');
    text.append(el('span','scc-search-title',post.title),el('span','scc-search-meta',types[typeOf(post)]+' · '+post.date));
    a.appendChild(text); return a;
  }
  roots.forEach(root => {
    const input = root.querySelector('.scc-search-input');
    const form = root.querySelector('.scc-search-form');
    const dropdown = root.querySelector('.scc-search-dropdown');
    let timer, request = 0, active = -1;
    function open() { dropdown.hidden=false; input.setAttribute('aria-expanded','true'); }
    function close() { dropdown.hidden=true; input.setAttribute('aria-expanded','false'); active=-1; request++; }
    function message(text) { dropdown.replaceChildren(el('div','scc-search-message',text)); open(); }
    async function update() {
      const q=input.value.trim(), id=++request; active=-1;
      if(q.length<2){close();return;} message('Searching...');
      try {
        const photoMode=page && new URLSearchParams(location.search).get('mode')==='photos';
        const fuse=photoMode?await photoEngine(page.dataset.photoIndex):await engine(root.dataset.index); if(id!==request)return;
        const matches=photoMode?findPhotos(fuse,q):fuse.search(q); dropdown.replaceChildren();
        if(!matches.length){message('No matching results found.');return;}
        matches.slice(0,5).forEach(r=>{const link=suggestion(r.item);if(photoMode){link.href=searchURL(root.dataset.results,q);link.querySelector('.scc-search-title').textContent=r.item.caption; }dropdown.appendChild(link);});
        const all=el('a','scc-search-all','View all '+matches.length+' results →'); all.href=searchURL(root.dataset.results,q); dropdown.appendChild(all); open();
      } catch(error){if(id===request){console.error(error);message('Search is temporarily unavailable.');}}
    }
    input.addEventListener('input',()=>{clearTimeout(timer);close();timer=setTimeout(update,180);});
    input.addEventListener('focus',()=>{const photoMode=page && new URLSearchParams(location.search).get('mode')==='photos';(photoMode?photoEngine(page.dataset.photoIndex):engine(root.dataset.index)).catch(console.error);if(input.value.trim().length>=2)update();});
    input.addEventListener('keydown',event=>{
      const links=Array.from(dropdown.querySelectorAll('a'));
      if(event.key==='Escape'){clearTimeout(timer);close();return;}
      if(dropdown.hidden||!links.length)return;
      if(event.key==='ArrowDown'){event.preventDefault();active=(active+1)%links.length;}
      else if(event.key==='ArrowUp'){event.preventDefault();active=active<=0?links.length-1:active-1;}
      else if(event.key==='Enter'&&active>=0){event.preventDefault();location.href=links[active].href;return;}
      else return;
      links.forEach((link,i)=>link.classList.toggle('is-active',i===active));links[active].scrollIntoView({block:'nearest'});
    });
    form.addEventListener('submit',event=>{event.preventDefault();const q=input.value.trim();if(q)location.href=searchURL(root.dataset.results,q);});
    document.addEventListener('click',event=>{if(!root.contains(event.target)){clearTimeout(timer);close();}});
    root.addEventListener('focusout',event=>{if(event.relatedTarget&&!root.contains(event.relatedTarget)){clearTimeout(timer);close();}});
  });
  if (!page) return;
  const status=page.querySelector('.scc-results-status'), list=page.querySelector('.scc-results-list');
  const filters=page.querySelector('.scc-filters'), controls=page.querySelector('.scc-controls');
  const sort=page.querySelector('.scc-sort'), year=page.querySelector('.scc-year'), load=page.querySelector('.scc-load');
  const modes=page.querySelector('.scc-modes'), dialog=page.querySelector('.scc-photo-dialog');
  let mode='posts';
  function batch(){return mode==='photos'?24:20;}
  // Prefer literal matches for names/phrases. Fuzzy results remain available when no literal match exists.
  function findPhotos(fuse,q) {
    const phrase=q.toLocaleLowerCase().trim().replace(/\s+/g,' ');
    const exact=fuse.photoRecords.filter(p=>[p.caption,p.filename].some(v=>String(v||'').toLocaleLowerCase().replace(/\s+/g,' ').includes(phrase)));
    if(exact.length)return exact.map(item=>({item,score:0})).sort((a,b)=>Number(b.item.caption.toLocaleLowerCase().includes(phrase))-Number(a.item.caption.toLocaleLowerCase().includes(phrase))||b.item.timestamp-a.item.timestamp);
    return fuse.search(q);
  }
  function highlight(node,text){
    const value=String(text||''), needle=query.trim();
    if(!needle){node.textContent=value;return;}
    const lower=value.toLocaleLowerCase(), term=needle.toLocaleLowerCase();let start=0,at;
    while((at=lower.indexOf(term,start))!==-1){node.appendChild(document.createTextNode(value.slice(start,at)));node.appendChild(el('mark','',value.slice(at,at+needle.length)));start=at+needle.length;}
    node.appendChild(document.createTextNode(value.slice(start)));
  }
  // Only public web previews are read. Never link directly to image files.
  let lastPhotoLink=null, photoRows=[], photoPosition=-1, exifGeneration=0;
  let exifLibraryPromise;
  const exifCache=new Map();
  const exifKeys=['FocalLength','FNumber','ExposureTime','ISO'];
  function loadExifLibrary(){
    if(window.exifr && typeof window.exifr.parse==='function')return Promise.resolve(window.exifr);
    if(!exifLibraryPromise)exifLibraryPromise=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src=page.dataset.exifLibrary;
      script.onload=()=>window.exifr&&typeof window.exifr.parse==='function'?resolve(window.exifr):reject(Error('EXIF library unavailable'));
      script.onerror=()=>{script.remove();reject(Error('EXIF library failed to load'));};document.head.appendChild(script);
    }).catch(error=>{exifLibraryPromise=null;throw error;});
    return exifLibraryPromise;
  }
  function readExif(url){
    if(exifCache.has(url))return exifCache.get(url);
    const promise=loadExifLibrary().then(async library=>{
      const response=await fetch(url,{credentials:'omit'});
      if(!response.ok)throw Error('Preview metadata request failed');
      return library.parse(await response.blob(),{pick:exifKeys,gps:false,ifd1:false,xmp:false,iptc:false,icc:false,makerNote:false,userComment:false});
    }).catch(error=>{exifCache.delete(url);throw error;});
    exifCache.set(url,promise);if(exifCache.size>100)exifCache.delete(exifCache.keys().next().value);return promise;
  }
  function numeric(v){return typeof v==='number'&&Number.isFinite(v)?v:null;}
  function rounded(v){return String(Number(v.toFixed(2)));}
  function shutter(v){return numeric(v)!==null&&v>0?(v<1?'1/'+Math.round(1/v)+' s':rounded(v)+' s'):'';}
  function formatExif(data){
    const d=data||{}, num=(v,prefix,suffix)=>numeric(v)!==null?prefix+rounded(v)+suffix:'';
    const primary=[['Shutter',shutter(d.ExposureTime)],['Aperture',num(d.FNumber,'f/','')],['ISO',num(d.ISO,'','')],['Focal length',num(d.FocalLength,'',' mm')]].filter(x=>x[1]);
    return {primary};
  }
  async function showExif(url, viewer=dialog, isCurrent=()=>dialog.open){
    const token=++exifGeneration, grid=viewer.querySelector('.scc-exif-grid');
    grid.hidden=true;grid.replaceChildren();
    grid.style.opacity='0';grid.style.transition=window.matchMedia('(prefers-reduced-motion: reduce)').matches?'none':'opacity 180ms ease';
    try{
      const data=formatExif(await readExif(url));if(token!==exifGeneration||!isCurrent())return;
      data.primary.forEach(([label,value])=>{const cell=el('div','scc-exif-cell');cell.append(el('strong','',value),el('span','',label));grid.appendChild(cell);});
      grid.hidden=!data.primary.length;
      if(data.primary.length){
        requestAnimationFrame(()=>requestAnimationFrame(()=>{if(token===exifGeneration&&isCurrent())grid.style.opacity='1';}));
      }
      // Metadata overlay does not change viewer geometry.
    }catch(error){if(token===exifGeneration&&isCurrent())console.warn('EXIF:',error);}
  }
  function displayPhoto(position){
    if(position<0||position>=photoRows.length)return;
    const post=photoRows[position],url=safeURL(post.image);if(!url)return;
    photoPosition=position;const img=dialog.querySelector('.scc-photo-full');img.src=url;img.alt=post.caption;
    const caption=dialog.querySelector('.scc-photo-full-caption');caption.replaceChildren();highlight(caption,post.caption);
    dialog.querySelector('.scc-photo-credit').textContent=post.credit||'';
    dialog.querySelector('.scc-photo-parent').href=safeURL(post.url);
    dialog.querySelector('.scc-photo-count').textContent=(position+1)+' of '+photoRows.length;
    dialog.querySelector('.scc-photo-prev').disabled=position===0;dialog.querySelector('.scc-photo-next').disabled=position===photoRows.length-1;
    showExif(url);
  }
  // Search-only Fancybox 2 integration. Do not change global gallery defaults.
  function searchFancybox(){
    const $=window.jQuery;
    return $&&$.fancybox&&/^2\./.test($.fancybox.version||'')?$.fancybox:null;
  }
  function openFancybox(post,link){
    const fb=searchFancybox();if(!fb)return false;
    const rows=photoRows.filter(p=>safeURL(p.image));
    const index=rows.indexOf(post);if(index<0)return false;
    const group=rows.map((p,i)=>({href:safeURL(p.image).replace(/"/g,'%22'),type:'image',photo:p,title:' '}));
    try {
      fb.open(group,{
        index:index,wrapCSS:'scc-search-fancybox',padding:10,margin:[22,24,22,24],
        fitToView:true,maxHeight:'68%',autoSize:true,arrows:true,closeBtn:true,loop:false,preload:1,
        mouseWheel:false,autoPlay:false,nextClick:false,closeClick:false,
        nextEffect:'fade',prevEffect:'fade',
        keys:{next:{39:'left'},prev:{37:'right'},close:[27],play:[],toggle:[]},
        helpers:{title:{type:'inside',position:'bottom'},overlay:{locked:true}},
        beforeShow:function(){
          const item=this,p=item.photo;
          const panel=el('div','scc-fb-panel');
          panel.appendChild(el('div','scc-fb-counter',(item.index+1)+' of '+rows.length));
          const caption=el('p','scc-photo-full-caption');highlight(caption,p.caption);panel.appendChild(caption);
          panel.appendChild(el('p','scc-photo-credit',p.credit||''));
          const grid=dialog.querySelector('.scc-exif-grid').cloneNode(false);grid.hidden=true;panel.appendChild(grid);
          const parent=el('a','scc-photo-parent','View Full Gallery →');const gallery=safeURL(p.url);if(gallery){parent.href=gallery;panel.appendChild(parent);}
          panel.appendChild(el('p','scc-photo-rights','Presented for portfolio and editorial viewing. All rights reserved. Usage and distribution restrictions may apply.'));
          // All variable text is constructed as text nodes before serializing for Fancybox's HTML title helper.
          item.title=panel.outerHTML;
          item.inner.find('img').attr('alt',p.caption||'Photograph');
        },
        afterShow:function(){
          const item=this, panel=item.wrap[0].querySelector('.scc-fb-panel');if(!panel)return;
          const current=()=>fb.current===item&&fb.isOpen&&!fb.isClosing&&panel.isConnected;
          const grid=panel.querySelector('.scc-exif-grid');grid.hidden=true;item.inner[0].appendChild(grid);
          showExif(safeURL(item.photo.image),item.wrap[0],current);
          const img=item.inner[0].querySelector('img');let touch=null;
          if(img){img.addEventListener('touchstart',e=>{touch=e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY]:null;},{passive:true});
            img.addEventListener('touchend',e=>{if(!touch)return;const dx=e.changedTouches[0].clientX-touch[0],dy=e.changedTouches[0].clientY-touch[1];touch=null;if(current()&&Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5){if(dx<0)fb.next();else fb.prev();}},{passive:true});}
        },
        beforeChange:function(){exifGeneration++;},
        beforeClose:function(){exifGeneration++;},
        afterClose:function(){if(link&&link.isConnected)link.focus();}
      });
      return true;
    }catch(error){console.warn('Fancybox search preview:',error);try{fb.close(true);}catch(_){}return false;}
  }
  function openPhoto(post,link){
    if(openFancybox(post,link))return;
    if(!dialog||typeof dialog.showModal!=='function')return;
    const position=photoRows.indexOf(post);if(position<0||!safeURL(post.image))return;
    lastPhotoLink=link;dialog.showModal();displayPhoto(position);dialog.querySelector('.scc-photo-close').focus();
  }
  if(dialog){
    // Remove legacy disclosure markup from the fallback viewer before it is opened.
    dialog.querySelectorAll('.scc-photo-exif, .scc-exif-status').forEach(node=>node.remove());
    dialog.querySelector('.scc-photo-close').addEventListener('click',()=>dialog.close());
    dialog.querySelector('.scc-photo-prev').addEventListener('click',()=>displayPhoto(photoPosition-1));
    dialog.querySelector('.scc-photo-next').addEventListener('click',()=>displayPhoto(photoPosition+1));
    dialog.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();displayPhoto(photoPosition+(e.key==='ArrowLeft'?-1:1));}});
    dialog.addEventListener('close',()=>{exifGeneration++;dialog.querySelector('.scc-photo-full').removeAttribute('src');if(lastPhotoLink&&lastPhotoLink.isConnected)lastPhotoLink.focus();});
    dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
    let touch=null;const preview=dialog.querySelector('.scc-photo-full');
    preview.addEventListener('touchstart',e=>{touch=e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY]:null;},{passive:true});
    preview.addEventListener('touchend',e=>{if(!touch)return;const dx=e.changedTouches[0].clientX-touch[0],dy=e.changedTouches[0].clientY-touch[1];touch=null;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5)displayPhoto(photoPosition+(dx<0?1:-1));},{passive:true});
  }
  function photoCard(post){
    const article=el('article','scc-photo-card'), link=el('button','scc-photo-open');link.type='button';link.setAttribute('aria-label','Enlarge photograph: '+post.caption);
    link.appendChild(thumbnail(post,'',page.dataset.fallback));link.addEventListener('click',()=>openPhoto(post,link));
    const caption=el('p','scc-photo-caption');highlight(caption,post.caption);
    const parent=el('a','scc-photo-gallery','View Gallery →');parent.href=safeURL(post.url);parent.title=post.title;
    article.append(link,el('div','scc-result-date',types[typeOf(post)]+' · '+post.date),caption,parent);return article;
  }
  let query='', matches=[], selectedType='all', selectedSort='relevant', selectedYear='all', visible=20, generation=0;
  function card(post) {
    const article=el('article','scc-result');
    const image=el('a','scc-result-image'); image.href=safeURL(post.url);image.setAttribute('aria-label',post.title);image.appendChild(thumbnail(post,'',page.dataset.fallback));
    const body=el('div','scc-result-body'); const t=typeOf(post);
    body.appendChild(el('div','scc-result-date',types[t]+' · '+post.date));
    const h=el('h2'), a=el('a','',post.title);a.href=safeURL(post.url);h.appendChild(a);body.appendChild(h);
    const desc=post.description||'';if(desc)body.appendChild(el('p','',desc.length>220?desc.slice(0,220)+'…':desc));
    if(post.tags)body.appendChild(el('div','scc-result-tags',post.tags));
    const more=el('a','scc-result-more',t==='blog'?'Read Article →':t==='other'?'View Post →':'View Gallery →');more.href=safeURL(post.url);body.appendChild(more);
    article.append(image,body);return article;
  }
  function saveURL(){const url=new URL(location.href);url.searchParams.set('q',query);[['mode',mode,'posts'],['type',selectedType,'all'],['sort',selectedSort,'relevant'],['year',selectedYear,'all']].forEach(([k,v,d])=>{if(v===d)url.searchParams.delete(k);else url.searchParams.set(k,v);});history.pushState(null,'',url);}
  function render(reset=true){
    if(reset){visible=batch();list.replaceChildren();} list.classList.toggle('scc-photo-grid',mode==='photos');
    const byYear=matches.filter(r=>selectedYear==='all'||String(r.item.year)===selectedYear);
    filters.replaceChildren();
    Object.keys(types).forEach(t=>{
      const count=byYear.filter(r=>t==='all'||typeOf(r.item)===t).length;
      if(t==='other'&&!matches.some(r=>typeOf(r.item)==='other'))return;
      const button=el('button','scc-filter',types[t]+' ('+count+')');button.type='button';button.dataset.type=t;button.setAttribute('aria-pressed',String(t===selectedType));filters.appendChild(button);
    });
    let rows=byYear.filter(r=>selectedType==='all'||typeOf(r.item)===selectedType);
    if(selectedSort!=='relevant')rows.sort((a,b)=>selectedSort==='newest'?Number(b.item.timestamp)-Number(a.item.timestamp):Number(a.item.timestamp)-Number(b.item.timestamp));
    photoRows=mode==='photos'?rows.map(r=>r.item):[];
    const shown=Math.min(visible,rows.length), existing=list.children.length;
    rows.slice(existing,shown).forEach(r=>list.appendChild(mode==='photos'?photoCard(r.item):card(r.item)));
    status.textContent=rows.length+' '+(mode==='photos'?(rows.length===1?'photograph':'photographs'):(rows.length===1?'result':'results'))+' for “'+query+'”'+(rows.length?' · Showing '+shown+' of '+rows.length:'');
    if(!rows.length)list.appendChild(el('p','scc-results-empty','No matching '+(mode==='photos'?'photographs':'posts')+' in this category or year. Try another filter.'));
    load.hidden=shown>=rows.length;load.textContent='Load More Results ('+Math.min(batch(),rows.length-shown)+')';
  }
  filters.addEventListener('click',event=>{const b=event.target.closest('button[data-type]');if(!b||b.dataset.type===selectedType)return;selectedType=b.dataset.type;saveURL();render();const next=filters.querySelector('[data-type="'+selectedType+'"]');if(next)next.focus();});
  sort.addEventListener('change',()=>{selectedSort=sort.value;saveURL();render();});
  year.addEventListener('change',()=>{selectedYear=year.value;saveURL();render();});
  load.addEventListener('click',()=>{const old=list.children.length;visible+=batch();render(false);const first=list.children[old];if(first){const link=first.querySelector('h2 a, .scc-photo-open');if(link)link.focus();}});
  if(modes)modes.addEventListener('click',event=>{const b=event.target.closest('button[data-mode]');if(!b||b.dataset.mode===mode)return;mode=b.dataset.mode;selectedType='all';selectedYear='all';saveURL();init();});
  async function init(){
    const fb=searchFancybox();if(fb&&fb.current&&fb.current.wrapCSS==='scc-search-fancybox')fb.close(true);
    if(dialog&&dialog.open)dialog.close();
    const id=++generation, params=new URLSearchParams(location.search);query=(params.get('q')||'').trim();
    mode=modes&&params.get('mode')==='photos'?'photos':'posts';
    if(modes)modes.querySelectorAll('button[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
    selectedType=Object.prototype.hasOwnProperty.call(types,params.get('type'))?params.get('type'):'all';
    selectedSort=['newest','oldest'].includes(params.get('sort'))?params.get('sort'):'relevant';selectedYear=params.get('year')||'all';
    roots.forEach(root=>{root.querySelector('.scc-search-input').value=query;});
    list.replaceChildren();filters.hidden=true;controls.hidden=true;load.hidden=true;
    if(!query){status.textContent='Enter a topic to search Second Crop Creative.';return;}
    status.textContent='Searching for “'+query+'”...';
    try{
      const fuse=mode==='photos'?await photoEngine(page.dataset.photoIndex):await engine(page.dataset.index);if(id!==generation)return;matches=mode==='photos'?findPhotos(fuse,query):fuse.search(query);
      const years=Array.from(new Set(matches.map(r=>String(r.item.year)).filter(y=>/^\d{4}$/.test(y)))).sort((a,b)=>b.localeCompare(a));
      year.replaceChildren(new Option('All years','all'));years.forEach(y=>year.add(new Option(y,y)));
      if(!years.includes(selectedYear))selectedYear='all';year.value=selectedYear;sort.value=selectedSort;
      if(selectedType==='other'&&!matches.some(r=>typeOf(r.item)==='other'))selectedType='all';
      filters.hidden=false;controls.hidden=false;render();
    }catch(error){if(id===generation){console.error(error);status.textContent=mode==='photos'?'Photo search is temporarily unavailable. Check that photo-search.json was generated.':'Search is temporarily unavailable.';}}
  }
  window.addEventListener('popstate',init);init();
})();
