(() => {
  'use strict';
  const base = new URL('.', document.currentScript.src);
  const readonlyFieldSelector='input[readonly],textarea[readonly],select[readonly]';
  function unlockReadonlyFields(root){
    const fields=[];
    if(root.nodeType===1&&root.matches(readonlyFieldSelector))fields.push(root);
    if(root.querySelectorAll)fields.push(...root.querySelectorAll(readonlyFieldSelector));
    for(const field of fields){
      if('readOnly' in field)field.readOnly=false;
      field.removeAttribute('readonly');
    }
  }
  unlockReadonlyFields(document);
  new MutationObserver(records=>{
    for(const record of records){
      if(record.type==='attributes')unlockReadonlyFields(record.target);
      else for(const node of record.addedNodes)unlockReadonlyFields(node);
    }
  }).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['readonly']});
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('shell-ui.css?v=mobile',base);
  document.head.append(stylesheet);
  const data = document.createElement('script');
  data.src = new URL('shell-ui-data.js?v=mobile',base);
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

  const authMessages = {
    ru:['Заполните это поле','Введите корректный email','Пароли не совпадают','Подтвердите согласие','Данные проверены'],
    en:['Complete this field','Enter a valid email address','Passwords do not match','Confirm your consent','Fields verified'],
    uk:['Заповніть це поле','Введіть коректний email','Паролі не збігаються','Підтвердьте згоду','Дані перевірено'],
    es:['Completa este campo','Introduce un correo válido','Las contraseñas no coinciden','Confirma tu consentimiento','Campos verificados'],
    pt:['Preencha este campo','Informe um e-mail válido','As senhas não coincidem','Confirme seu consentimento','Campos verificados']
  };

  function bindAuth(dialog,locale) {
    const group=dialog.querySelector('[data-visual-auth]');
    if (!group) return;
    const form=element('form',group.className);
    form.noValidate=true;
    form.append(...group.childNodes);
    group.replaceWith(form);
    const messages=authMessages[locale];
    const fields=[...form.querySelectorAll('input[type=email],input[type=password],input[type=checkbox]')];
    const passwords=fields.filter(input=>input.type==='password');
    const status=element('p','ua-form-success');
    status.setAttribute('role','status');
    form.append(status);
    form.querySelector('button.mui-1gig39j').type='submit';
    let submitted=false;

    function validate(input) {
      let message='';
      if (input.type==='checkbox'&&!input.checked) message=messages[3];
      else if (input.type!=='checkbox'&&!input.value.trim()) message=messages[0];
      else if (input.validity.typeMismatch) message=messages[1];
      else if (input===passwords[1]&&input.value!==passwords[0].value) message=messages[2];
      input.setAttribute('aria-invalid',String(Boolean(message)));
      input.closest('.MuiInputBase-root')?.classList.toggle('Mui-error',Boolean(message));
      input.errorMessage.textContent=message;
      return !message;
    }

    for (const [index,input] of fields.entries()) {
      input.readOnly=false;
      input.required=true;
      const error=element('span','ua-field-error');
      error.id='ua-auth-error-'+index;
      error.setAttribute('aria-live','polite');
      input.setAttribute('aria-describedby',error.id);
      (input.closest('legend,label.MuiFormControlLabel-root')||input.parentElement).append(error);
      input.errorMessage=error;
      input.addEventListener('input',()=>{
        status.textContent='';
        if(submitted)fields.forEach(validate);
      });
    }
    for (const input of passwords) {
      input.parentElement.querySelector('button')?.addEventListener('click',()=>{
        input.type=input.type==='password'?'text':'password';
      });
    }
    form.addEventListener('submit',event=>{
      event.preventDefault();
      submitted=true;
      const invalid=fields.filter(input=>!validate(input));
      if(invalid.length){invalid[0].focus();return;}
      status.textContent=messages[4];
    });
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
      const modes=mode==='login'?['register','reset']:mode==='reset'?['register']:['login'];
      for (const nextMode of modes) {
        const next=reference[locale].titles[nextMode];
        for (const item of dialog.querySelectorAll('a,button,span,p')) {
          if (item.children.length||item.textContent.trim()!==next) continue;
          if (item.tagName!=='BUTTON') {
            item.setAttribute('role','button');
            item.tabIndex=0;
            item.addEventListener('keydown',event=>{
              if(event.key==='Enter'||event.key===' '){event.preventDefault();openAuth(locale,nextMode);}
            });
          }
          item.addEventListener('click',()=>openAuth(locale,nextMode));
        }
      }
      bindAuth(dialog,locale);
      if(!dialog.open)dialog.showModal();
      closing?.focus({preventScroll:true});
    }

    const route = location.pathname.match(/\/(login|register|lostpass)(?:\/|$)/)?.[1];
    if (route) openAuth(activeLanguage(),route==='lostpass'?'reset':route);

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
        button.disabled=false;
        button.classList.remove('Mui-disabled');
        button.tabIndex=0;
        button.removeAttribute('popovertarget');
        button.addEventListener('click',()=>{
          button.closest('.demo-mobile-menu')?.removeAttribute('open');
          openAuth(locale,index===1?'register':'login');
        });
      });
    }

    for (const menu of document.querySelectorAll('.demo-language,.demo-mobile-menu')) {
      const summary=menu.querySelector('summary');
      menu.addEventListener('keydown',event=>{
        if(event.defaultPrevented||event.key!=='Escape'||!menu.open)return;
        event.preventDefault();
        menu.open=false;
        summary?.focus();
      });
      if (menu.classList.contains('demo-language')) {
        document.addEventListener('pointerdown',event=>{
          if (!menu.contains(event.target)) menu.open=false;
        });
      }
    }

    for (const review of document.querySelectorAll('main .mui-186c6c')) {
      const fields=[...review.querySelectorAll('input:not([aria-hidden="true"]),textarea:not([aria-hidden="true"])')];
      for (const field of fields) {
        field.readOnly=false;
        field.required=true;
      }
      review.querySelector('button.mui-1mb3hz7')?.addEventListener('click',()=>{
        fields.find(field=>!field.validity.valid)?.reportValidity();
      });
    }

    const carouselAdvancers=[];
    let carouselAutoplayTimer;
    const pauseCarouselAutoplay=()=>clearInterval(carouselAutoplayTimer);
    const resumeCarouselAutoplay=()=>{
      pauseCarouselAutoplay();
      if(document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      carouselAutoplayTimer=setInterval(()=>carouselAdvancers.forEach(advance=>advance()),5000);
    };

    for (const carousel of document.querySelectorAll('.demo-banners,.demo-reviews,.demo-partners')) {
      const wrapper=carousel.querySelector('.swiper-wrapper');
      const originals=[...carousel.querySelectorAll('.swiper-slide')];
      if(!wrapper||originals.length<2)continue;
      const loopCount=originals.length;
      const cloneSlide=slide=>{
        const clone=slide.cloneNode(true);
        clone.removeAttribute('id');
        clone.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
        clone.setAttribute('aria-hidden','true');
        clone.querySelectorAll('a,button').forEach(node=>node.tabIndex=-1);
        return clone;
      };
      const before=document.createDocumentFragment();
      originals.forEach(slide=>before.append(cloneSlide(slide)));
      wrapper.prepend(before);
      originals.forEach(slide=>wrapper.append(cloneSlide(slide)));
      const slides=[...wrapper.querySelectorAll('.swiper-slide')];
      let active=loopCount,position=0,gesture=null,ignoreClick=false,ignoreClickTimer;
      const stops=()=>{
        const max=Math.max(0,wrapper.scrollWidth-carousel.clientWidth);
        return [...new Set([0,...slides.map(slide=>Math.min(max,slide.offsetLeft)),max].map(value=>Math.round(value)))].sort((a,b)=>a-b);
      };
      const moveTo=(next,animate=true)=>{
        const points=stops();
        if(points.length<2)return;
        active=Math.max(0,Math.min(points.length-1,next));
        position=points[active];
        wrapper.style.transition=animate?'transform 350ms ease':'none';
        wrapper.style.transform=`translate3d(${-position}px,0,0)`;
      };
      carousel.querySelectorAll('a,img').forEach(node=>{node.draggable=false;});
      carousel.addEventListener('dragstart',event=>event.preventDefault());
      carouselAdvancers.push(()=>{if(!gesture)moveTo(active+1);});
      moveTo(active,false);
      requestAnimationFrame(()=>moveTo(active,false));
      window.addEventListener('resize',()=>moveTo(active,false),{passive:true});
      if(carousel.classList.contains('demo-banners')){
        for(const [selector,step,label] of [['.swiper-button-prev',-1,carousel.dataset.previous||'Previous'],['.swiper-button-next',1,carousel.dataset.next||'Next']]){
          const button=element('button',selector.slice(1));
          button.setAttribute('aria-label',label);
          carousel.append(button);
          button.addEventListener('click',()=>{
            pauseCarouselAutoplay();
            moveTo(active+step);
            resumeCarouselAutoplay();
          });
        }
      }
      wrapper.addEventListener('transitionend',event=>{
        if(event.target!==wrapper||event.propertyName!=='transform')return;
        if(active>=loopCount*2)moveTo(loopCount,false);
        else if(active<loopCount)moveTo(loopCount*2-1,false);
      });
      carousel.addEventListener('pointerdown',event=>{
        if(event.pointerType==='mouse'&&event.button!==0)return;
        pauseCarouselAutoplay();
        gesture={id:event.pointerId,x:event.clientX,delta:0,moved:false};
      });
      carousel.addEventListener('pointermove',event=>{
        if(!gesture||gesture.id!==event.pointerId)return;
        if(event.pointerType==='mouse'&&!event.buttons){finish(true);return;}
        gesture.delta=event.clientX-gesture.x;
        if(!gesture.moved&&Math.abs(gesture.delta)<6)return;
        if(!gesture.moved){
          gesture.moved=true;
          ignoreClick=true;
          carousel.classList.add('ua-carousel-dragging');
          try{carousel.setPointerCapture(event.pointerId);}catch{}
        }
        wrapper.style.transition='none';
        wrapper.style.transform=`translate3d(${-position+gesture.delta}px,0,0)`;
      });
      function finish(cancelled=false){
        if(!gesture)return;
        const ended=gesture;
        gesture=null;
        carousel.classList.remove('ua-carousel-dragging');
        if(ended.moved&&!cancelled&&Math.abs(ended.delta)>Math.max(36,carousel.clientWidth*0.12))moveTo(active+(ended.delta<0?1:-1));
        else moveTo(active);
        if(ended.moved){
          clearTimeout(ignoreClickTimer);
          ignoreClickTimer=setTimeout(()=>{ignoreClick=false;},400);
        }
        resumeCarouselAutoplay();
      }
      carousel.addEventListener('pointerup',()=>finish(false));
      carousel.addEventListener('pointercancel',()=>finish(true));
      carousel.addEventListener('lostpointercapture',()=>finish(true));
      carousel.addEventListener('click',event=>{
        if(!ignoreClick)return;
        ignoreClick=false;
        event.preventDefault();
        event.stopPropagation();
      },true);
    }
    document.addEventListener('visibilitychange',()=>document.hidden?pauseCarouselAutoplay():resumeCarouselAutoplay());
    resumeCarouselAutoplay();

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

    try {
      if (localStorage.getItem('ua.cookies.dismissed')) {
        for (const prompt of document.querySelectorAll('.mui-1ivwgbg')) prompt.hidden=true;
      }
    } catch { /* The fragment link works without storage. */ }
    for (const link of document.querySelectorAll('.mui-1ivwgbg a[href$="demo-cookie-dismiss"]')) {
      link.addEventListener('click',()=>{
        link.closest('.mui-1ivwgbg').hidden=true;
        try { localStorage.setItem('ua.cookies.dismissed','true'); } catch { /* The prompt is already hidden. */ }
      });
    }

    if (/\/(exchange\/[\w.-]+-to-[\w.-]+|checkstatus)(?:\/|$)/i.test(location.pathname)) {
      const script=document.createElement('script');
      script.src=new URL('request-ui.js',base);
      document.head.append(script);
    }

    if(/\/(aml-checker|crypto-deposit)(?:\/|$)/.test(location.pathname)){
      const script=document.createElement('script');
      script.src=new URL('services-ui.js?v=forms',base);
      document.head.append(script);
    }
  }
})();
