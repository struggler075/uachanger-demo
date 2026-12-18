(() => {
  'use strict';
  const base = new URL('.', document.currentScript.src);
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('shell-ui.css',base);
  document.head.append(stylesheet);
  const data = document.createElement('script');
  data.src = new URL('shell-ui-data.js',base);
  data.onload = initialize;
  document.head.append(data);

  const words = {
    ru:{up:'Наверх',login:'Войти',register:'Регистрация',close:'Закрыть'},
    en:{up:'Back to top',login:'Sign in',register:'Sign up',close:'Close'},
    uk:{up:'Нагору',login:'Увійти',register:'Реєстрація',close:'Закрити'},
    es:{up:'Volver arriba',login:'Iniciar sesión',register:'Registro',close:'Cerrar'},
    pt:{up:'Voltar ao topo',login:'Entrar',register:'Cadastro',close:'Fechar'}
  };

  function element(tag,className,text) {
    const node=document.createElement(tag);
    if(className)node.className=className;
    if(text)node.textContent=text;
    if(tag==='button')node.type='button';
    return node;
  }

  function activeLanguage() {
    const id=location.hash.slice(1);
    const current=document.getElementById(id)?.closest('.demo-page');
    return current?.lang||document.documentElement.lang||'ru';
  }



  // The original uses this local schedule when the manual override is off.
  const operatorClock=new Intl.DateTimeFormat('en-GB',{
    timeZone:'Europe/Kyiv',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  });
  const operatorLabels={
    ru:['Оператор офлайн','Оператор онлайн'],
    en:['Operator offline','Operator online'],
    uk:['Оператор офлайн','Оператор онлайн'],
    es:['Operador desconectado','Operador en línea'],
    pt:['Operador offline','Operador online']
  };

  function updateOperatorBadges() {
    const [hour,minute]=operatorClock.format(new Date()).split(':').map(Number);
    const time=hour*60+minute;
    const online=time>=9*60&&time<23*60;
    for(const badge of document.querySelectorAll('header .mui-pvk3pd')){
      const lang=badge.closest('[lang]')?.lang||document.documentElement.lang;
      const title=badge.querySelector('.mui-1fpis4w');
      badge.classList.toggle('ua-operator-offline',!online);
      if(title)title.textContent=(operatorLabels[lang]||operatorLabels.ru)[Number(online)];
    }
  }

  function initialize() {
    const reference=window.UAShellUi;
    if (!reference) return;
    const onePage=Boolean(document.querySelector('.demo-page'));
    const dialog=element('dialog','ua-auth-dialog');
    document.body.append(dialog);
    dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});

    function openAuth(locale,mode) {
      const layout=reference[locale]?.[mode];
      if (!layout) return;
      const content=document.createElement('template');
      content.innerHTML=layout;
      const fragment=content.content;
      const title=reference[locale].titles[mode]||words[locale][mode];
      dialog.setAttribute('aria-label',title);
      dialog.replaceChildren(fragment);
      const closing=dialog.querySelector('[data-auth-close]');
      if(closing){
        closing.setAttribute('aria-label',words[locale].close);
        closing.addEventListener('click',()=>dialog.close());
      }
      const nextMode=mode==='login'?'register':'login';
      const next=(reference[locale].titles[nextMode]||words[locale][nextMode]).trim();
      for(const item of dialog.querySelectorAll('a,button,span,p')){
        if(item.children.length||item.textContent.trim()!==next)continue;
        if(item.tagName!=='BUTTON'){
          item.setAttribute('role','button');
          item.tabIndex=0;
          item.addEventListener('keydown',event=>{
            if(event.key==='Enter'||event.key===' '){event.preventDefault();openAuth(locale,nextMode);}
          });
        }
        item.addEventListener('click',()=>openAuth(locale,nextMode));
      }
      if(!dialog.open)dialog.showModal();
      closing?.focus({preventScroll:true});
    }

    for(const header of document.querySelectorAll('header')){
      const locale=header.closest('[lang]')?.lang||document.documentElement.lang||'ru';
      if(!reference[locale])continue;
      const old=header.querySelector('.site-rules');
      const original=old?.querySelector('summary')||header.querySelector('.mui-1edatb4');
      if(original){
        const owner=element('div','ua-rules');
        const trigger=element('button',original.className);
        trigger.append(...original.childNodes);
        trigger.setAttribute('aria-haspopup','true');
        trigger.setAttribute('aria-expanded','false');
        const menu=element('div','ua-rules-menu');
        menu.hidden=true;
        const list=element('ul');
        for(const [label,path] of reference[locale].rules){
          const item=element('li');
          const link=element(onePage?'button':'a','',label);
          if(onePage){
            link.addEventListener('click',()=>close());
          }else{
            link.href=new URL(path.replace(/^\//,'').replace(/\/$/,'')+'/index.html',base);
          }
          item.append(link);
          list.append(item);
        }
        menu.append(list);
        owner.append(trigger,menu);
        (old||original).replaceWith(owner);
        let timer;
        const open=()=>{clearTimeout(timer);menu.hidden=false;trigger.setAttribute('aria-expanded','true');};
        const close=()=>{clearTimeout(timer);menu.hidden=true;trigger.setAttribute('aria-expanded','false');};
        owner.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')open();});
        owner.addEventListener('pointerleave',()=>{timer=setTimeout(close,100);});
        trigger.addEventListener('click',event=>{if(!menu.hidden&&event.detail===0)close();else open();});
        owner.addEventListener('keydown',event=>{if(event.key==='Escape'){close();trigger.focus();}});
        document.addEventListener('pointerdown',event=>{if(!owner.contains(event.target))close();});
        window.addEventListener('hashchange',close);
      }
      const buttons=[...header.querySelectorAll('button.mui-1yu2j84')];
      const mobile=header.querySelector('.demo-drawer button.mui-14vels5');
      if(mobile)buttons.push(mobile);
      buttons.forEach((button,index)=>{
        button.removeAttribute('popovertarget');
        button.addEventListener('click',()=>{
          button.closest('.demo-mobile-menu')?.removeAttribute('open');
          openAuth(locale,index===1?'register':'login');
        });
      });
    }

    const top=element('button','ua-back-top');
    top.innerHTML=reference.topIcon;
    top.hidden=true;
    document.body.append(top);
    function updateTop(){
      top.hidden=scrollY<=100;
      top.setAttribute('aria-label',(words[activeLanguage()]||words.ru).up);
    }
    top.addEventListener('click',()=>window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));
    window.addEventListener('scroll',updateTop,{passive:true});
    window.addEventListener('hashchange',updateTop);
    updateTop();
    updateOperatorBadges();
    window.setInterval(updateOperatorBadges,30000);

    if(/\/(aml-checker|crypto-deposit)(?:\/|$)/.test(location.pathname)){
      const script=document.createElement('script');
      script.src=new URL('services-ui.js?v=2',base);
      document.head.append(script);
    }
  }
})();
