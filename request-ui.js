(() => {
  'use strict';

  const base = new URL('.', document.currentScript.src);
  const main = document.querySelector('main');
  if (!main) return;

  const locale = document.documentElement.lang;
  const [required, emailError, amountError, consentError, choiceError, requestLabel, checkLabel, unknown, ...states] = ({
    ru: ['Заполните это поле','Введите корректный email','Укажите сумму в допустимом диапазоне','Подтвердите согласие','Выберите вариант','Номер заявки','Проверить','Заявка не найдена','Ожидает оплаты','В обработке','Выполнена','Отменена','Ошибка'],
    uk: ['Заповніть це поле','Введіть коректний email','Вкажіть суму в допустимому діапазоні','Підтвердьте згоду','Оберіть варіант','Номер заявки','Перевірити','Заявку не знайдено','Очікує оплати','В обробці','Виконано','Скасовано','Помилка'],
    en: ['Complete this field','Enter a valid email address','Enter an amount within the limits','Confirm your consent','Choose an option','Request number','Check','Request not found','Awaiting payment','Processing','Completed','Cancelled','Error'],
    es: ['Completa este campo','Introduce un correo válido','Introduce un importe dentro del rango','Confirma tu consentimiento','Elige una opción','Número de solicitud','Consultar','Solicitud no encontrada','Pendiente de pago','En proceso','Completada','Cancelada','Error'],
    pt: ['Preencha este campo','Informe um e-mail válido','Informe um valor dentro dos limites','Confirme seu consentimento','Escolha uma opção','Número do pedido','Consultar','Pedido não encontrado','Aguardando pagamento','Em processamento','Concluído','Cancelado','Erro']
  })[locale] || [];
  const statuses = ['pending','processing','completed','cancelled','error'];
  const storageKey = 'ua.request.status';

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function visible(node) {
    return node.getClientRects().length > 0;
  }

  const form = main.querySelector('.mui-1mvi9n2');
  if (form) {
    form.classList.add('ua-request-form');
    for (const [index,card] of [...main.querySelectorAll('.mui-fhlor8, .mui-1qvy3bd')].entries()) {
      const button = card.querySelector('.mui-3eq5sv button');
      const content = card.querySelector('.MuiCollapse-root');
      if (!button||!content) continue;
      content.id = 'ua-regulation-'+index;
      button.setAttribute('aria-controls',content.id);
      button.setAttribute('aria-expanded','true');
      button.setAttribute('aria-label',card.querySelector('h3')?.textContent.trim()||'');
      button.addEventListener('click',()=>{
        content.hidden=!content.hidden;
        button.setAttribute('aria-expanded',String(!content.hidden));
      });
    }

    const destination = location.pathname.match(/-to-([\w.-]+)(?:\/|$)/i)?.[1]?.toUpperCase();
    const memoLabels = {GRAM:'MEMO',TON:'MEMO',XRP:'Destination tag',XLM:'MEMO',ATOM:'MEMO',EOS:'MEMO'};
    const wallet = form.querySelector('legend input[type="text"]:not([inputmode]):not([role])');
    const existingMemo = form.querySelector('textarea[placeholder*="memo" i], input[name="memo"], input[name$=".memo"]');
    if (existingMemo) {
      existingMemo.name = 'memo';
      existingMemo.readOnly = false;
      const counter = existingMemo.closest('legend')?.querySelector('.mui-bvy0lq, p:last-of-type');
      existingMemo.addEventListener('input',()=>{
        if (counter && /^\d+\/100$/.test(counter.textContent.trim())) counter.textContent=existingMemo.value.length+'/100';
      });
    }
    if (memoLabels[destination] && wallet && !existingMemo) {
      const field = wallet.closest('.MuiGrid2-root');
      if (field) {
        const memo = field.cloneNode(true);
        const input = memo.querySelector('input');
        const label = memo.querySelector('label');
        input.id = 'ua-wallet-memo';
        input.name = 'memo';
        input.value = '';
        input.placeholder = memoLabels[destination];
        input.required = false;
        if (label) {
          label.htmlFor = input.id;
          label.textContent = memoLabels[destination];
          label.classList.remove('Mui-required');
        }
        field.after(memo);
      }
    }

    const consent = [];
    const radioGroups = [];
    for (const [index, section] of [...form.querySelectorAll('.mui-1a36vwp')].entries()) {
      const checkboxes = [...section.querySelectorAll('input[type="checkbox"]')];
      const agreement = checkboxes.at(-1);
      if (agreement) consent.push(agreement);
      const radios = [...section.querySelectorAll('input[type="radio"]')];
      for (const [option, radio] of radios.entries()) {
        radio.name = 'ua-aml-answer-'+index;
        radio.value = String(option+1);
      }
      if (radios.length) radioGroups.push(radios);
    }

    // Keep the copied labels and controls and only attach error text to their field.
    const errors = new Map();
    function report(input, message) {
      let error = errors.get(input);
      if (!error && message) {
        error = element('span','ua-field-error');
        error.id = 'ua-order-error-'+errors.size;
        error.setAttribute('aria-live','polite');
        input.setAttribute('aria-describedby',error.id);
        (input.closest('legend')||input.parentElement).append(error);
        errors.set(input,error);
      }
      if (error) error.textContent = message;
      input.setAttribute('aria-invalid',String(Boolean(message)));
      input.closest('.MuiInputBase-root')?.classList.toggle('Mui-error',Boolean(message));
    }

    function submit(event) {
      event.preventDefault();
      const email = form.querySelector('input[type="email"]');
      const amounts = [...form.querySelectorAll('input[inputmode="decimal"]')].filter(visible);
      const amount = amounts.find(input=>input.getAttribute('aria-invalid')==='true') || amounts[0];
      const agreement = consent.find(visible);
      const answer = radioGroups.find(group=>group.some(visible));
      const problems = [];
      function check(input,message) {
        if (!input||!visible(input)) return;
        report(input,message);
        if (message) problems.push(input);
      }
      check(amount,Number(amount?.value.replace(',','.'))>0&&amount?.getAttribute('aria-invalid')!=='true'?'':amountError);
      for (const input of form.querySelectorAll('legend input[type="text"]:not([inputmode]):not([role]):not([name="memo"])')) {
        const label = input.closest('legend').querySelector('.Mui-required');
        if (input===wallet||label) check(input,input.value.trim()? '':required);
      }
      check(email,email?.value.trim()?(email.validity.typeMismatch?emailError:''):required);
      check(agreement,agreement?.checked?'':consentError);
      if(answer)check(answer[0],answer.some(radio=>radio.checked)?'':choiceError);
      if(problems.length){problems[0].focus();return;}

      const id = 'UA-'+Date.now().toString(36).toUpperCase();
      try { sessionStorage.setItem(storageKey,id); } catch { /* The URL renders the local state. */ }
      const path = (locale==='en'?'':locale+'/')+'checkstatus/index.html';
      const url = new URL(path,base);
      url.searchParams.set('id',id);
      url.searchParams.set('status','pending');
      location.assign(url);
    }

    form.querySelectorAll('button.mui-v4q6vj').forEach(button=>{
      button.removeAttribute('popovertarget');
      button.addEventListener('click',submit);
    });
    form.addEventListener('input',event=>{
      if(errors.has(event.target))report(event.target,'');
      for(const group of radioGroups)if(group.includes(event.target)&&errors.has(group[0]))report(group[0],'');
    });
    return;
  }

  if (!/\/checkstatus(?:\/|$)/.test(location.pathname)) return;
  const card = main.querySelector('.MuiPaper-root');
  if (!card) return;
  const params = new URLSearchParams(location.search);
  const id = params.get('id')||'';
  const state = params.get('status');
  const index = statuses.indexOf(state);
  card.classList.add('ua-request-status');
  card.replaceChildren();
  if (index>=0) {
    if (id) card.append(element('p','',requestLabel+' '+id));
    const badge = element('strong','ua-request-state',states[index]);
    badge.dataset.status = state;
    badge.setAttribute('role','status');
    card.append(badge);
    return;
  }
  const lookup = element('form');
  const label = element('label','',requestLabel);
  const field = element('input');
  field.required = true;
  field.autocomplete = 'off';
  field.maxLength = 48;
  label.append(field);
  const button = element('button','',checkLabel);
  button.type = 'submit';
  const response = element('p','ua-field-error');
  response.setAttribute('role','status');
  lookup.append(label,button,response);
  lookup.addEventListener('submit',event=>{
    event.preventDefault();
    let saved;
    try { saved = sessionStorage.getItem(storageKey); } catch { /* Storage is optional. */ }
    if (field.value.trim()!==saved) { response.textContent=unknown;return; }
    const url = new URL(location.href);
    url.searchParams.set('id',saved);
    url.searchParams.set('status','pending');
    location.assign(url);
  });
  card.append(lookup);
})();
