(() => {
  'use strict';
  const base=new URL('.',document.currentScript.src);
  const language=document.documentElement.lang||'ru';
  const text={
    ru:['Поиск','Ничего не найдено','дней','годовых','мин','макс'],
    en:['Search','No results','days','annually','min','max'],
    uk:['Пошук','Нічого не знайдено','днів','річних','мін','макс'],
    es:['Buscar','Sin resultados','días','anual','mín','máx'],
    pt:['Pesquisar','Sem resultados','dias','ao ano','mín','máx']
  }[language]||['Search','No results','days','annually','min','max'];
  let fallback;
  function localData(){
    if(!fallback)fallback=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=new URL('services-ui-data.js',base);
      script.onload=()=>resolve(window.UAPublicServices);
      script.onerror=reject;
      document.head.append(script);
    });
    return fallback;
  }
  async function get(path,params={}){
    const store=await localData();
    if(path.endsWith('/staking/plans'))return store.plansByCurrency[params.currency]||{data:[]};
    return store[path]||{data:[],meta:{}};
  }

  const popup=document.createElement('div');
  popup.className='ua-service-menu';
  popup.id='ua-service-menu';
  popup.hidden=true;
  popup.setAttribute('role','listbox');
  document.body.append(popup);
  let current;
  function close(){
    if(current)current.field.setAttribute('aria-expanded','false');
    current=null;
    popup.hidden=true;
  }
  document.addEventListener('pointerdown',event=>{
    if(current&&!popup.contains(event.target)&&!current.wrapper.contains(event.target))close();
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape')close();});
  window.addEventListener('resize',close);
  window.addEventListener('scroll',close,{passive:true});
  function display(field,wrapper,items,choose,search,value){
    if(current?.field===field)return;
    close();
    current={field,wrapper};
    popup.replaceChildren();
    field.setAttribute('aria-expanded','true');
    field.setAttribute('aria-controls',popup.id);
    const list=document.createElement('div');
    if(search){
      const input=document.createElement('input');
      input.type='search';
      input.placeholder=text[0];
      input.setAttribute('aria-label',text[0]);
      input.addEventListener('input',()=>render(input.value));
      popup.append(input);
    }
    popup.append(list);
    function render(filter=''){
      list.replaceChildren();
      for(const row of items.filter(item=>item.label.toLowerCase().includes(filter.toLowerCase()))){
        const button=document.createElement('button');
        button.type='button';
        button.setAttribute('role','option');
        button.setAttribute('aria-selected',String(row.value===value));
        if(row.icon){
          const image=document.createElement('img');
          image.alt='';
          image.src=new URL(row.icon,base);
          button.append(image);
        }
        button.append(document.createTextNode(row.label));
        button.addEventListener('click',()=>{close();choose(row.value);field.focus({preventScroll:true});});
        list.append(button);
      }
      if(!list.children.length){
        const empty=document.createElement('div');
        empty.className='ua-service-empty';
        empty.textContent=text[1];
        list.append(empty);
      }
    }
    render();
    popup.hidden=false;
    const rect=wrapper.getBoundingClientRect();
    popup.style.left=rect.left+'px';
    popup.style.width=rect.width+'px';
    const above=rect.bottom+popup.offsetHeight>innerHeight&&rect.top>popup.offsetHeight;
    popup.style.top=(above?rect.top-popup.offsetHeight:rect.bottom)+'px';
  }
  function bind(field,items,select,{search=false,value=()=>''}={}){
    if(!field)return;
    const wrapper=field.closest('.MuiInputBase-root')||field;
    field.classList.add('ua-service-select');
    const activate=()=>display(field,wrapper,items(),select,search,value());
    field.addEventListener('click',activate);
    field.addEventListener('keydown',event=>{
      if(['ArrowDown','Enter',' '].includes(event.key)){event.preventDefault();activate();popup.querySelector('input,button')?.focus({preventScroll:true});}
    });
    const arrow=wrapper.querySelector('.MuiAutocomplete-popupIndicator');
    if(arrow){arrow.removeAttribute('popovertarget');arrow.addEventListener('click',activate);}
  }
  function write(field,value){
    if(field.tagName==='INPUT')field.value=value;
    else field.textContent=value;
    const hidden=field.closest('.MuiInputBase-root')?.querySelector('.MuiSelect-nativeInput');
    if(hidden)hidden.value=value;
  }
  function row(value){return {value,label:value};}
  function num(value,precision=3){return Number(value).toLocaleString('en-US',{useGrouping:false,maximumFractionDigits:precision});}
  const main=document.querySelector('main');
  if(!main)return;

  function validateAction(button,field,validate){
    if(!button||!field)return;
    const message=document.createElement('span');
    message.className='ua-field-error';
    message.setAttribute('role','status');
    field.closest('legend')?.append(message);
    button.removeAttribute('popovertarget');
    button.addEventListener('click',()=>{
      const error=validate();
      message.textContent=error;
      field.setAttribute('aria-invalid',String(Boolean(error)));
      if(error)field.focus();
    });
    field.addEventListener('input',()=>{
      message.textContent='';
      field.setAttribute('aria-invalid','false');
    });
  }

  const fieldMessages={
    ru:['Введите адрес кошелька','Укажите сумму в допустимом диапазоне'],
    uk:['Введіть адресу гаманця','Вкажіть суму в допустимому діапазоні'],
    en:['Enter a wallet address','Enter an amount within the limits'],
    es:['Introduce la dirección de la cartera','Introduce un importe dentro del rango'],
    pt:['Informe o endereço da carteira','Informe um valor dentro dos limites']
  }[language]||['Enter a wallet address','Enter an amount within the limits'];

  async function aml(){
    // Keep the address editable even if the cached page still has old form attributes.
    const wallet=main.querySelector('[data-aml-wallet]') ||
      main.querySelector('input[type="text"][placeholder]:not(.MuiSelect-nativeInput)');
    if(wallet instanceof HTMLInputElement){
      wallet.readOnly=false;
      wallet.disabled=false;
      wallet.autocomplete='off';
      wallet.removeAttribute('name');
    }
    validateAction(main.querySelector('button.mui-1gig39j'),wallet,()=>wallet.value.trim()?'':fieldMessages[0]);
    const [coin,network]=main.querySelectorAll('[role=combobox]');
    if(!coin||!network)return;
    let coins=[],networks=[];
    let currentCoin=coin.textContent.trim(),currentNetwork=network.textContent.trim();
    bind(coin,()=>coins,selected=>{currentCoin=selected;write(coin,selected);},{value:()=>currentCoin});
    bind(network,()=>networks,selected=>{currentNetwork=selected;write(network,selected);},{value:()=>currentNetwork});
    const [crypto,chain,plans]=await Promise.all([
      get('/api/v1/aml-check/coins'),
      get('/api/v1/aml-check/networks'),
      get('/api/v1/aml/pricing-plans')
    ]);
    coins=(crypto.meta?.address_check_coins||[]).map(row);
    networks=(chain.meta?.address_check_networks||[]).map(row);
    for(const result of plans.data||[]){
      const plan=result.attributes;
      const card=[...main.querySelectorAll('.mui-xx1ndj')].find(node=>node.textContent.includes(plan.plan_name));
      if(!card)continue;
      for(const item of card.querySelectorAll('p,span,h4')){
        if(item.children.length)continue;
        if(/^\$\d+(?:\.\d+)?$/.test(item.textContent.trim()))item.textContent='$'+plan.price_per_check;
        else if(item.textContent.includes('$'))item.textContent=item.textContent.replace(/^\d+/,String(plan.available_checks)).replace(/\$\d+(?:\.\d+)?/,'$'+plan.price);
      }
    }
    main.dataset.publicAml='ready';
  }

  async function deposit(){
    const top=main.querySelector('.mui-1lcllgv')||main;
    const [coin,plan]=top.querySelectorAll('[role=combobox]');
    const amount=top.querySelector('input[inputmode=decimal]')||[...top.querySelectorAll('input[type=text]')][1];
    if(!coin||!plan||!amount)return;
    let currencies=[],plans=[],selected=null,currentCoin=coin.value||coin.textContent.trim()||'USDT';
    let requests=0;
    amount.readOnly=false;
    const profit=top.querySelector('.mui-13darb6');
    const limits=[...top.querySelectorAll('.mui-1cp8os')];
    const label=item=>num(item.duration_minutes/1440)+' '+text[2]+' — '+num(item.interest_rate)+'% '+text[3];
    function refresh(){
      if(profit&&selected){
        const value=Number(String(amount.value).replace(',','.'));
        profit.textContent='+'+num((Number.isFinite(value)?value:0)*Number(selected.period_interest_rate)/100,8)+' '+currentCoin;
      }
    }
    function choosePlan(id){
      selected=plans.find(item=>item.id===id);
      if(!selected)return;
      write(plan,label(selected));
      [selected.min_amount,selected.max_amount].forEach((value,i)=>{
        if(limits[i])limits[i].textContent=text[4+i]+': '+num(value,8)+' '+currentCoin;
      });
      refresh();
    }
    async function chooseCoin(code){
      const ticket=++requests;
      currentCoin=code;
      write(coin,code);
      const ticker=[...top.querySelectorAll('.mui-10z68ic')].find(n=>/^[A-Z0-9]+$/.test(n.textContent.trim()));
      if(ticker)ticker.textContent=code;
      const image=coin.closest('.MuiInputBase-root')?.querySelector('img');
      const info=currencies.find(row=>row.value===code);
      if(image&&info?.icon)image.src=new URL(info.icon,base);
      const response=await get('/api/v1/staking/plans',{currency:code});
      if(ticket!==requests)return;
      plans=(response.data||[]).map(item=>({...item.attributes,id:item.id})).filter(item=>item.is_active!==false).sort((a,b)=>a.duration_minutes-b.duration_minutes);
      if(plans.length)choosePlan(plans[0].id);
      else{
        selected=null;
        write(plan,text[1]);
        if(profit)profit.textContent='—';
        limits.forEach(node=>{node.textContent='';});
      }
    }
    bind(coin,()=>currencies,code=>chooseCoin(code).catch(()=>{}),{search:true,value:()=>currentCoin});
    bind(plan,()=>plans.map(item=>({value:item.id,label:label(item)})),choosePlan,{value:()=>selected?.id});
    amount.inputMode='decimal';
    amount.addEventListener('input',()=>{
      const cleaned=amount.value.replace(/[^0-9.,]/g,'');
      const separator=cleaned.search(/[.,]/);
      amount.value=separator<0?cleaned:cleaned.slice(0,separator+1)+cleaned.slice(separator+1).replace(/[.,]/g,'');
      refresh();
    });
    validateAction(top.querySelector('button.mui-1qz91of'),amount,()=>{
      const value=Number(amount.value.trim().replace(',','.'));
      return selected&&value>=Number(selected.min_amount)&&value<=Number(selected.max_amount)?'':fieldMessages[1];
    });
    const [options,popular]=await Promise.all([get('/api/v1/staking/currencies'),get('/api/v1/staking/popular-plans')]);
    currencies=(options.data||[]).map(item=>({value:item.attributes.ticker,label:item.attributes.ticker+' | '+item.attributes.name,icon:item.attributes.localIcon}));
    for(const card of main.querySelectorAll('.mui-156etdi')){
      const code=card.textContent.trim().split('|')[0].trim();
      const entry=popular.data?.find(item=>item.attributes.currency===code);
      const price=card.querySelector('.mui-7xh7n');
      if(entry&&price)price.textContent=price.textContent.replace(/[\d.,]+(?=%)/,num(entry.attributes.interest_rate,2));
      if(currencies.some(item=>item.value===code)){
        card.removeAttribute('popovertarget');
        card.addEventListener('click',()=>{chooseCoin(code).catch(()=>{});top.scrollIntoView({behavior:'smooth',block:'center'});});
      }
    }
    await chooseCoin(currentCoin);
    main.dataset.publicDeposit='ready';
  }
  if(location.pathname.includes('/aml-checker'))aml().catch(()=>{});
  if(location.pathname.includes('/crypto-deposit'))deposit().catch(()=>{});
})();
