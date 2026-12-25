/* Progressive enhancement: every route and catalogue item works without JS. */
(() => {
  const body=document.body, menu=document.querySelector('.menu-toggle'), nav=document.querySelector('#studio-nav');
  if(menu&&nav){
    body.classList.add('nav-enhanced');
    const close=(focus=false)=>{nav.classList.remove('is-open');menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','メニューを開く');if(focus)menu.focus();};
    menu.addEventListener('click',()=>{const open=menu.getAttribute('aria-expanded')!=='true';nav.classList.toggle('is-open',open);menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'メニューを閉じる':'メニューを開く');});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.getAttribute('aria-expanded')==='true')close(true);});
    document.addEventListener('click',e=>{if(!e.target.closest('.site-header'))close();});
    nav.addEventListener('click',e=>{if(e.target.closest('a'))close();});
    matchMedia('(min-width:761px)').addEventListener('change',()=>close());
  }
  const filters=document.querySelector('.ns-filter'), shelves=[...document.querySelectorAll('[data-shelf]')], count=document.querySelector('.ns-count');
  if(filters&&shelves.length){
    filters.hidden=false;
    const shown=()=>shelves.filter(s=>!s.hidden).reduce((n,s)=>n+s.querySelectorAll('[data-work]').length,0);
    filters.addEventListener('click',e=>{
      const button=e.target.closest('button[data-filter]');if(!button)return;
      const filter=button.dataset.filter;
      filters.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      shelves.forEach(shelf=>shelf.hidden=filter!=='all'&&shelf.dataset.shelf!==filter);
      if(count)count.textContent=shown()+'件';
    });
    // Footer links such as /works/#tool must reach their shelf even while another filter is active.
    window.addEventListener('hashchange',()=>{const target=document.getElementById(location.hash.slice(1));if(target&&target.hidden){filters.querySelector('[data-filter="all"]').click();target.scrollIntoView();}});
  }
  const toc=document.querySelector('.reading-toc');
  if(toc){
    const desktop=matchMedia('(min-width:960px)');
    const adapt=()=>{toc.open=desktop.matches;};
    adapt();desktop.addEventListener('change',adapt);
    const links=[...toc.querySelectorAll('nav a')];
    const headings=links.map(link=>document.getElementById(decodeURIComponent(link.hash.slice(1)))).filter(Boolean);
    let pending=false;
    const update=()=>{
      pending=false;
      let active=headings[0];
      for(const heading of headings){if(heading.getBoundingClientRect().top<=132)active=heading;else break;}
      if(active)links.forEach(link=>{if(link.hash==='#'+active.id)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});
    };
    const schedule=()=>{if(!pending){pending=true;requestAnimationFrame(update);}};
    window.addEventListener('scroll',schedule,{passive:true});
    window.addEventListener('resize',schedule);update();
  }
})();
