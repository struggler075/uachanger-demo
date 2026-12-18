(() => {
  'use strict';

  const base = new URL('.', document.currentScript.src);
  const api = 'https://uachanger.com/api/directions/from';
  const fallbackPath = new URL('exchange-snapshot.js', base);
  const labels = {
    ru: ['Все', 'Поиск', 'Закрыть', 'Валюта', 'Выберите валюту', 'Загрузка…', 'Ничего не найдено', 'Курс обмена', 'Диапазон', 'Диапазоны обмена', 'Доступный диапазон', 'Курс недоступен', 'Укажите сумму', 'Диапазон суммы', 'Курс', 'Диапазоны для выбранной пары', 'Недоступное направление'],
    en: ['All', 'Search', 'Close', 'Currency', 'Choose a currency', 'Loading…', 'Nothing found', 'Exchange rate', 'Range', 'Exchange ranges', 'Available range', 'Rate unavailable', 'Enter an amount', 'Amount range', 'Rate', 'Ranges for the selected pair', 'Pair unavailable'],
    uk: ['Усі', 'Пошук', 'Закрити', 'Валюта', 'Оберіть валюту', 'Завантаження…', 'Нічого не знайдено', 'Курс обмiну', 'Діапазон', 'Діапазони обміну', 'Доступний діапазон', 'Курс недоступний', 'Введіть суму', 'Діапазон суми', 'Курс', 'Діапазони для обраної пари', 'Напрямок недоступний'],
    pt: ['Todos', 'Pesquisar', 'Fechar', 'Moeda', 'Escolha uma moeda', 'Carregando…', 'Nenhum resultado', 'Taxa de câmbio', 'Faixa', 'Faixas de câmbio', 'Faixa disponível', 'Taxa indisponível', 'Informe o valor', 'Faixa de valor', 'Taxa', 'Faixas do par selecionado', 'Par indisponível'],
    es: ['Todos', 'Buscar', 'Cerrar', 'Moneda', 'Elige una moneda', 'Cargando…', 'Sin resultados', 'Tipo de cambio', 'Rango', 'Rangos de intercambio', 'Rango disponible', 'Tipo de cambio no disponible', 'Introduce un importe', 'Rango de importe', 'Tasa', 'Rangos del par seleccionado', 'Par no disponible']
  };
  const endpoints = new Map();
  let snapshotPromise;
  const iconNames = window.UAExchangeIcons || {};

  function snapshot() {
    if (!snapshotPromise) {
      snapshotPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = fallbackPath;
        script.onload = () => resolve(window.UAExchangeSnapshot);
        script.onerror = reject;
        document.head.append(script);
      });
    }
    return snapshotPromise;
  }

  function APIRequest(path, lang) {
    const key = lang + ':' + path;
    const saved = endpoints.get(key);
    if (saved && Date.now() - saved.time < 45000) return saved.promise;
    const request = fetch(api + path + '?lang=' + encodeURIComponent(lang), {
      credentials: 'omit',
      signal: AbortSignal.timeout(7000)
    }).then(response => {
      if (!response.ok) throw new Error('Public API unavailable');
      return response.json();
    }).then(data => {
      if (!Array.isArray(data.data) || !data.data.length) throw new Error('Empty API response');
      return data;
    }).catch(error => {
      endpoints.delete(key);
      throw error;
    });
    endpoints.set(key, {time: Date.now(), promise: request});
    return request;
  }

  function currency(raw) {
    const properties = raw.properties;
    return {
      id: properties.shorthand.toUpperCase(),
      unit: properties.base_currency || properties.shorthand,
      image: properties.icon_path,
      names: Object.fromEntries((raw.langs || []).map(item => [item.properties.lang, item.properties.name])),
      categories: (properties.categories || []).map(item => item.name)
    };
  }

  function limit(field) {
    return Number(field?.value ?? field ?? 0);
  }

  function direction(raw) {
    const {from, to} = raw.with;
    const input = from.properties;
    const output = to.properties;
    const props = raw.properties;
    return {
      from: currency(from),
      to: currency(to),
      rate: Number(props.rate),
      limits: [limit(input.from_min_amount), limit(input.from_max_amount), limit(output.to_min_amount), limit(output.to_max_amount)],
      precision: [input.from_precision, output.to_precision],
      side: props.tiered_rates_amount_side,
      tiers: (props.tiered_rates || []).map(row => [Number(row.min_amount), Number(row.max_amount), Number(row.rate), row.export])
    };
  }

  async function catalog(lang) {
    try {
      const result = await APIRequest('', lang);
      return {
        items: result.data.map(item => currency(item.from)),
        categories: [...(result.includes?.categories || [])].reverse().map(item => item.name)
      };
    } catch {
      const copy = await snapshot();
      const items = copy.origins.map(id => copy.currencies[id]).filter(Boolean);
      return {items, categories: uniqueCategories(items)};
    }
  }

  async function directions(code, lang) {
    try {
      const response = await APIRequest('/' + encodeURIComponent(code), lang);
      const data = response.data.filter(item => item.with?.from && item.with?.to).map(direction);
      if (!data.length) throw new Error('No directions');
      return {data, source: 'api', categories: [...(response.includes?.categories || [])].reverse().map(item => item.name)};
    } catch {
      const copy = await snapshot();
      const data = (copy.pairs[code] || []).map(row => ({
        from: copy.currencies[code],
        to: copy.currencies[row[0]],
        rate: Number(row[1]),
        limits: row.slice(2, 6).map(Number),
        precision: row.slice(6, 8),
        side: row[8],
        tiers: row[9].map(tier => [Number(tier[0]), Number(tier[1]), Number(tier[2]), tier[3]])
      })).filter(pair => pair.from && pair.to);
      return {data, source: 'snapshot', categories: uniqueCategories(data.map(pair => pair.to))};
    }
  }

  function uniqueCategories(items) {
    return [...new Set(items.flatMap(item => item.categories || []))];
  }

  function language(element) {
    const code = element.closest('[lang]')?.lang || document.documentElement.lang;
    return labels[code] ? code : 'en';
  }

  function currencyLabel(item, lang) {
    if (!item) return '';
    return (item.names[lang] || item.names.en || item.id) + ' ' + item.unit;
  }

  function iconURL(item) {
    if (!item?.image) return '';
    const path = item.image.split('/').filter(part => part && part !== '..' && part !== '.');
    if (!path.length) return '';
    return 'https://uachanger.com/uploads/' + path.map(encodeURIComponent).join('/');
  }

  function setIcon(img, item, lang) {
    const remote = iconURL(item);
    const local = iconNames[item.image];
    img.alt = currencyLabel(item, lang);
    img.onerror = local ? () => { img.onerror = null; img.src = remote; } : null;
    if (remote) img.src = local ? new URL(local, base) : remote;
    else img.removeAttribute('src');
    img.hidden = !remote;
  }

  function decimal(value) {
    const normalized = String(value).trim().replace(/\s/g, '').replace(',', '.');
    if (!normalized || !/^\d*\.?\d*$/.test(normalized)) return NaN;
    return Number(normalized);
  }

  function rounded(value, digits = 6) {
    if (!Number.isFinite(value)) return '';
    const places = Math.max(0, Math.min(Number(digits) || 0, 12));
    return value.toLocaleString('en-US', {useGrouping: false, maximumFractionDigits: places});
  }

  function grouped(value, digits = 3) {
    return value.toLocaleString('en-US', {maximumFractionDigits: digits}).replaceAll(',', ' ');
  }

  function chooseTier(pair, side, amount) {
    const tiers = pair.tiers.filter(tier => tier[2] > 0);
    if (!tiers.length || !Number.isFinite(amount)) return null;
    const targetSide = ['get', 'to', 'receive'].includes(pair.side) ? 1 : 0;
    for (const tier of tiers) {
      const comparable = side === targetSide ? amount : (side === 0 ? amount * tier[2] : amount / tier[2]);
      if (comparable >= tier[0] && (comparable < tier[1] || !tier[1])) return tier;
    }
    return null;
  }

  function element(tag, className = '', text = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    if (tag === 'button') node.type = 'button';
    return node;
  }

  class Picker {
    constructor() {
      this.panel = element('div', 'exchange-picker');
      this.panel.hidden = true;
      this.dialog = element('dialog', 'exchange-picker-dialog');
      this.dialog.addEventListener('cancel', event => { event.preventDefault(); this.close(); });
      this.dialog.addEventListener('click', event => {
        if (event.target === this.dialog) this.close();
      });
      this.closeButton = element('button', 'exchange-picker-close', '×');
      this.closeButton.addEventListener('click', () => this.close());
      const searchBox = element('div', 'exchange-picker-search-box');
      this.search = element('input', 'exchange-picker-search');
      searchBox.append(this.search);
      this.search.type = 'search';
      this.search.addEventListener('input', () => this.filter(this.search.value));
      this.search.addEventListener('keydown', event => this.handleKey(event));
      this.categories = element('div', 'exchange-picker-categories');
      this.list = element('div', 'exchange-picker-list');
      this.list.id = 'exchange-currencies';
      this.list.setAttribute('role', 'listbox');
      this.panel.append(this.closeButton, searchBox, this.categories, this.list);
      document.body.append(this.panel, this.dialog);
      document.addEventListener('pointerdown', event => {
        if (this.active && !this.mobile && !this.panel.contains(event.target) && !this.active.field.contains(event.target)) this.close();
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && this.active) this.close();
      });
      window.addEventListener('resize', () => { if (this.active) this.close(); });
      document.addEventListener('scroll', () => this.position(), {capture: true, passive: true});
    }

    async open(widget, side, focusField = false) {
      if (this.active?.widget === widget && this.active.side === side) return;
      this.close(false);
      const field = widget.controls[side].closest('.MuiInputBase-root');
      if (!field) return;
      const active = {widget, side, field, category: '', search: '', items: [], selected: -1};
      this.active = active;
      this.mobile = widget.controls[side].tagName !== 'INPUT' || window.innerWidth < 600;
      const lang = widget.lang;
      this.panel.dataset.mobile = String(this.mobile);
      this.panel.hidden = false;
      this.list.setAttribute('aria-label', labels[lang][3]);
      this.closeButton.setAttribute('aria-label', labels[lang][2]);
      this.search.placeholder = labels[lang][1];
      this.search.setAttribute('aria-label', labels[lang][1]);
      this.search.value = '';
      widget.controls[side].setAttribute('aria-expanded', 'true');
      widget.controls[side].setAttribute('aria-controls', this.list.id);
      if (this.mobile) {
        this.dialog.append(this.panel);
        this.dialog.showModal();
        this.closeButton.focus({preventScroll: true});
      } else {
        document.body.append(this.panel);
        if (focusField) widget.controls[side].focus({preventScroll: true});
        widget.controls[side].select();
      }
      this.categories.replaceChildren();
      this.list.replaceChildren(element('div', 'exchange-picker-empty', labels[lang][5]));
      this.position();
      let items, categories;
      try {
        if (side === 0) ({items, categories} = await catalog(lang));
        else {
          await widget.ready;
          items = widget.table.data.map(pair => pair.to);
          categories = widget.table.categories;
        }
      } catch {
        items = [];
        categories = [];
      }
      if (this.active !== active) return;
      active.items = items;
      this.renderCategories(categories);
      this.render();
    }

    position() {
      if (!this.active || this.mobile) return;
      const rect = this.active.field.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight) {
        this.close(false);
        return;
      }
      const inset = 1;
      const gap = 8;
      this.panel.style.left = rect.left + inset + 'px';
      this.panel.style.width = rect.width - 2 * inset + 'px';
      const height = this.panel.getBoundingClientRect().height;
      const above = rect.bottom + gap + height > innerHeight && rect.top >= height + gap;
      this.panel.style.top = above ? 'auto' : rect.bottom + gap + 'px';
      this.panel.style.bottom = above ? innerHeight - rect.top + gap + 'px' : 'auto';
    }

    close(restore = true) {
      if (!this.active) return;
      const {widget,side} = this.active;
      this.active = null;
      widget.controls[side].setAttribute('aria-expanded', 'false');
      widget.controls[side].removeAttribute('aria-activedescendant');
      this.panel.hidden = true;
      if (this.dialog.open) this.dialog.close();
      widget.showCurrencies();
      if (restore && this.mobile) widget.controls[side].focus({preventScroll: true});
    }

    renderCategories(categories) {
      const active = this.active;
      for (const name of ['', ...categories]) {
        const button = element('button', 'exchange-picker-category', name || labels[active.widget.lang][0]);
        button.dataset.category = name;
        button.addEventListener('click', () => {
          active.category = name;
          active.selected = -1;
          this.render();
        });
        this.categories.append(button);
      }
    }

    filter(value) {
      if (!this.active) return;
      this.active.search = value;
      this.active.selected = -1;
      this.render();
    }

    render() {
      const active = this.active;
      const lang = active.widget.lang;
      const current = active.widget.selected[active.side];
      const search = active.search.trim().toLocaleLowerCase(lang);
      for (const item of this.categories.children) item.setAttribute('aria-pressed', String(item.dataset.category === active.category));
      active.filtered = active.items.filter(item => (!active.category || item.categories.includes(active.category)) &&
        (!search || (currencyLabel(item,lang) + ' ' + item.id).toLocaleLowerCase(lang).includes(search)));
      const fragment = document.createDocumentFragment();
      for (const [index,item] of active.filtered.entries()) {
        const row = element('button','exchange-picker-option');
        row.id = 'exchange-option-' + index;
        row.setAttribute('role','option');
        row.setAttribute('aria-selected',String(current?.id === item.id));
        row.tabIndex = this.mobile ? 0 : -1;
        const icon = element('img');
        icon.width = 32;
        icon.height = 32;
        icon.loading = 'lazy';
        setIcon(icon,item,lang);
        icon.alt = '';
        row.append(icon,element('span','',currencyLabel(item,lang)));
        row.addEventListener('pointerdown', event => { if (!this.mobile) event.preventDefault(); });
        row.addEventListener('click', () => this.choose(item));
        fragment.append(row);
      }
      if (!active.filtered.length) fragment.append(element('div','exchange-picker-empty',labels[lang][6]));
      this.list.replaceChildren(fragment);
      this.position();
    }

    choose(item) {
      if (!this.active) return;
      const {widget,side} = this.active;
      this.close();
      widget.select(side,item).catch(() => widget.showUnavailable());
    }

    handleKey(event) {
      if (!this.active?.filtered?.length) return;
      const options = this.active.filtered;
      const selected = this.active.selected;
      if (event.key === 'Enter' && selected >= 0) {
        event.preventDefault();
        this.choose(options[selected]);
      } else if (['ArrowDown','ArrowUp'].includes(event.key)) {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const index = Math.max(0, Math.min(options.length - 1, selected + step));
        this.active.selected = index;
        for (const row of this.list.querySelectorAll('.exchange-picker-option')) row.classList.toggle('is-focused', row === this.list.children[index]);
        this.active.widget.controls[this.active.side].setAttribute('aria-activedescendant', 'exchange-option-' + index);
        this.list.children[index].scrollIntoView({block: 'nearest'});
      }
    }
  }

  const picker = new Picker();
  const tiersDialog = element('dialog','exchange-tiers');
  document.body.append(tiersDialog);

  function showTiers(widget) {
    const pair = widget.pair;
    if (!pair?.tiers.length) return;
    const copy = labels[widget.lang];
    const title = element('h2','',copy[9]);
    const rows = element('div','exchange-tier-list');
    const rangeCurrency = ['get','to','receive'].includes(pair.side) ? pair.to : pair.from;
    for (const [min,max,rate] of pair.tiers) {
      const row = element('div','exchange-tier');
      if (widget.tier?.[0] === min) row.classList.add('is-current');
      row.append(
        element('strong','',grouped(min)+' - '+grouped(max)+' '+rangeCurrency.unit),
        element('span','',copy[14]+': 1 '+pair.from.unit+' - '+rounded(rate,12)+' '+pair.to.unit)
      );
      rows.append(row);
    }
    const close = element('button','exchange-tier-close','OK');
    close.addEventListener('click', () => tiersDialog.close());
    tiersDialog.replaceChildren(title,rows,close);
    if (!tiersDialog.open) tiersDialog.showModal();
  }

  const widgets = [];
  let activePair;
  let activeGiving;
  const directionRoute = /\/exchange\/[\w.-]+-to-[\w.-]+(?:\/|$)/i.test(location.pathname);

  class ExchangeWidget {
    constructor(root, defaultPair) {
      this.root = root;
      this.lang = language(root);
      this.controls = [...root.querySelectorAll('[role=combobox]')].slice(0,2);
      this.amounts = [...root.querySelectorAll('input[inputmode=decimal]')].slice(0,2);
      this.selected = [];
      this.table = {data: [], categories: []};
      this.defaultPair = defaultPair;
      this.revision = 0;
      root.dataset.exchange = 'ready';
      this.status = element('span','exchange-validation');
      this.status.setAttribute('role','status');
      this.status.hidden = true;
      this.rate = root.querySelector('.mui-qufb3x') || element('p','exchange-inline-rate');
      this.range = root.querySelector('.mui-1dq2mrs') || element('button','exchange-range-trigger');
      this.range.removeAttribute('popovertarget');
      this.range.addEventListener('click',()=>showTiers(this));
      if (!root.contains(this.range)) {
        this.range.hidden = true;
        const swap = root.querySelector('.mui-b1ku5m');
        if (swap) swap.after(this.range);
        else root.prepend(this.range);
      }
      if (!root.contains(this.rate)) {
        const submit = root.querySelector('.mui-v4q6vj');
        if (submit) submit.after(this.rate);
        else root.append(this.rate);
      }
      this.rate.after(this.status);
      this.amounts.forEach((amount,side)=>{
        amount.readOnly = false;
        amount.setAttribute('autocomplete','off');
        amount.addEventListener('input',()=>this.quote(side,true));
        amount.addEventListener('blur',()=>this.quote(side,false));
      });
      this.controls.forEach((control,side)=>{
        control.removeAttribute('readonly');
        control.setAttribute('aria-haspopup','listbox');
        control.removeAttribute('aria-controls');
        control.addEventListener('click',()=>picker.open(this,side));
        control.addEventListener('input',()=>{
          if (!picker.active) picker.open(this,side);
          picker.filter(control.value);
        });
        control.addEventListener('keydown',event=>{
          if (!picker.active && (event.key==='ArrowDown' || (control.tagName!=='INPUT' && ['Enter',' '].includes(event.key)))) {
            event.preventDefault();
            picker.open(this,side);
          } else picker.handleKey(event);
        });
        const indicator = control.closest('.MuiInputBase-root')?.querySelector('.MuiAutocomplete-popupIndicator');
        if (indicator) {
          indicator.removeAttribute('popovertarget');
          indicator.setAttribute('aria-label',labels[this.lang][4]);
          indicator.addEventListener('click',()=>picker.open(this,side,true));
        }
      });
      const copyButton = root.querySelector('.mui-b1ku5m');
      if (copyButton) {
        copyButton.removeAttribute('popovertarget');
        copyButton.setAttribute('aria-label', {ru:'Скопировать ссылку',uk:'Скопіювати посилання',en:'Copy link',es:'Copiar enlace',pt:'Copiar link'}[this.lang]);
        copyButton.addEventListener('click',()=>this.copyLink(copyButton));
      }
      root.querySelectorAll('.mui-v4q6vj').forEach(button=>{
        button.type = 'button';
        button.addEventListener('click',event=>{
          if (!this.quote(this.editSide ?? 0,false)) event.preventDefault();
        });
      });
      root.addEventListener('submit',event=>event.preventDefault());
    }

    activate() {
      if (!this.ready) {
        const [from,to] = activePair || this.defaultPair;
        if (activeGiving) this.amounts[0].value = activeGiving;
        this.ready = this.load(from,to,!directionRoute).catch(()=>this.showUnavailable());
      } else if (activePair && (this.selected[0]?.id!==activePair[0] || this.selected[1]?.id!==activePair[1])) {
        this.amounts[0].value = activeGiving || this.amounts[0].value;
        this.ready = this.load(...activePair,!directionRoute).catch(()=>this.showUnavailable());
      } else if (activeGiving && this.amounts[0].value!==activeGiving) {
        this.amounts[0].value = activeGiving;
        this.quote(0,false);
      }
      return this.ready;
    }

    async load(from,to,autoChoose) {
      const token=++this.revision;
      this.tablePending=true;
      this.root.setAttribute('aria-busy','true');
      try {
        const table=await directions(from,this.lang);
        if (token!==this.revision) return;
        this.table=table;
        const match=table.data.find(pair=>pair.to.id===to);
        if (!match && !autoChoose) {
          this.showUnavailable();
          return;
        }
        this.pair=match || table.data[0];
        if (!this.pair) {
          this.showUnavailable();
          return;
        }
        this.root.dataset.exchangeSource=table.source;
        this.apply(this.pair);
      } finally {
        if (token===this.revision) {
          this.tablePending=false;
          this.root.removeAttribute('aria-busy');
        }
      }
    }

    async select(side,item) {
      if (side===0) {
        this.ready=this.load(item.id,this.selected[1]?.id,true);
        await this.ready;
        await this.openDirection();
      } else {
        const pair=this.table.data.find(row=>row.to.id===item.id);
        if (pair) {
          this.pair=pair;
          this.apply(pair);
          await this.openDirection();
        }
      }
    }

    async openDirection() {
      if (!directionRoute || !this.pair) return;
      const [from,to]=this.selected.map(item=>item.id);
      if (pagePair().join('|')===from+'|'+to) return;
      const current=await snapshot().catch(()=>null);
      if (!current?.pairs[from]?.some(row=>row[0]===to)) return;
      const prefix=this.lang==='en'?'':this.lang+'/';
      const path=prefix+'exchange/'+from.toLowerCase()+'-to-'+to.toLowerCase()+'/index.html';
      const link=new URL(path,base);
      if (activeGiving) link.searchParams.set('amount',activeGiving);
      location.assign(link);
    }

    async copyLink(button) {
      if (!this.pair) return;
      const link = new URL(location.href);
      link.searchParams.set('from',this.pair.from.id);
      link.searchParams.set('to',this.pair.to.id);
      const messages={ru:'Скопировано',uk:'Скопійовано',en:'Copied',es:'Copiado',pt:'Copiado'};
      const toast=element('span','exchange-copy-toast',messages[this.lang]);
      toast.setAttribute('role','status');
      try {
        await navigator.clipboard.writeText(link.href);
        button.after(toast);
        setTimeout(()=>toast.remove(),1800);
      } catch {
        this.status.textContent=link.href;
        this.status.hidden=false;
      }
    }

    async refresh() {
      if (!this.pair || this.tablePending || picker.active?.widget===this || this.amounts.includes(document.activeElement)) return;
      const previous=this.pair;
      const table=await directions(previous.from.id,this.lang).catch(()=>null);
      if (!table || this.pair!==previous) return;
      const updated=table.data.find(pair=>pair.to.id===previous.to.id);
      if (!updated) return;
      this.table=table;
      this.pair=updated;
      this.root.dataset.exchangeSource=table.source;
      this.apply(updated,this.editSide ?? 0);
    }
    apply(pair,side=0) {
      this.selected=[pair.from,pair.to];
      this.showCurrencies();
      const limits=[...this.root.querySelectorAll('.mui-bvy0lq')];
      const names=['min','max','min','max'];
      if (limits.length<4) {
        for (const amount of this.amounts) {
          const line=element('div','exchange-inline-limits');
          line.append(element('span','mui-bvy0lq'),element('span','mui-bvy0lq'));
          amount.closest('.MuiInputBase-root').after(line);
        }
      }
      this.root.querySelectorAll('.mui-bvy0lq').forEach((item,index)=>{
        const value=pair.limits[index];
        item.textContent=Number.isFinite(value) && value>0 ? names[index]+': '+grouped(value) : '';
      });
      this.range.hidden=!pair.tiers.length;
      this.quote(side,false);
    }

    showCurrencies() {
      for (const [side,control] of this.controls.entries()) {
        const item=this.selected[side];
        if (!item || (picker.active?.widget===this && picker.active.side===side)) continue;
        const value=currencyLabel(item,this.lang);
        if (control.tagName==='INPUT') control.value=value;
        else control.textContent=value;
        const field=control.closest('.MuiInputBase-root');
        let picture=field?.querySelector('img');
        if (!picture && field && item.image) {
          picture=element('img','exchange-field-icon');
          picture.width=24;
          picture.height=24;
          field.prepend(picture);
        }
        if (picture) setIcon(picture,item,this.lang);
      }
    }

    quote(side,typing) {
      if (!this.pair || this.tablePending && !this.selected.length) {
        if (!typing) this.showUnavailable();
        return false;
      }
      this.editSide=side;
      const pair=this.pair;
      const value=decimal(this.amounts[side].value);
      const tier=chooseTier(pair,side,value);
      this.tier=tier;
      const rate=tier?.[2] || pair.rate;
      const result=side===0 ? value*rate : value/rate;
      this.rate.textContent=labels[this.lang][7]+': 1 '+pair.from.unit+' = '+rounded(rate,12)+' '+pair.to.unit;
      if (pair.tiers.length) {
        const tierIndex=pair.tiers.indexOf(tier);
        this.range.textContent=labels[this.lang][8]+(tierIndex>=0 ? ': '+(tierIndex+1) : '');
      }
      this.amounts[1-side].value=rounded(result,pair.precision[1-side] ?? 6);
      if (this.root.getBoundingClientRect().width) {
        activePair=[pair.from.id,pair.to.id];
        if (Number.isFinite(value)) activeGiving=this.amounts[0].value;
      }
      const min=pair.limits[side*2],max=pair.limits[side*2+1];
      const valid=Number.isFinite(value) && value>0 && (!min || value>=min) && (!max || value<=max);
      this.status.hidden=valid || (!String(this.amounts[side].value).trim() && !typing);
      this.status.textContent=valid ? '' : (!Number.isFinite(value) || value<=0 ? labels[this.lang][12] :
        labels[this.lang][13]+': '+grouped(min)+' – '+grouped(max)+' '+this.selected[side].unit);
      this.amounts[side].setAttribute('aria-invalid',String(!valid && !this.status.hidden));
      this.amounts[1-side].setAttribute('aria-invalid','false');
      return valid;
    }

    showUnavailable() {
      this.status.hidden=false;
      this.status.textContent=labels[this.lang][16];
    }
  }

  function pagePair() {
    const pair=location.pathname.match(/\/exchange\/([\w.-]+)-to-([\w.-]+)(?:\/|$)/i);
    if (pair) return pair.slice(1).map(code=>code.toUpperCase());
    const params=new URLSearchParams(location.search);
    const requested=[params.get('from'),params.get('to')];
    return requested.every(code=>code && /^[A-Z0-9._-]{1,48}$/i.test(code))
      ? requested.map(code=>code.toUpperCase()) : ['USDTTRC20','CARDUSD'];
  }

  const requestedAmount = new URLSearchParams(location.search).get('amount');
  if (requestedAmount && /^\d{1,15}(?:\.\d{1,12})?$/.test(requestedAmount)) {
    activeGiving = requestedAmount;
  }

  async function refreshPopular() {
    for (const slider of document.querySelectorAll('.demo-popular')) {
      if (!slider.getBoundingClientRect().width) continue;
      for (const row of slider.querySelectorAll('.swiper-slide')) {
        const parts=row.querySelector('.mui-1bsswky')?.textContent.trim().split(/\s*\/\s*/);
        const price=row.querySelector('.mui-18bzzij');
        if (!parts || parts.length!==2 || !price) continue;
        try {
          const routes=await directions(parts[0],language(slider));
          const pair=routes.data.find(item=>item.to.id===parts[1]);
          if (pair) price.textContent='1 → '+rounded(pair.rate,12);
        } catch { /* The HTML still contains the captured value. */ }
      }
    }
  }

  function visibleWidget() {
    const target = document.getElementById(location.hash.slice(1));
    const pane = target?.closest('.demo-page') || document.getElementById('lang-ru');
    const choices = widgets.filter(item => !pane || pane.contains(item.root));
    const compact = window.matchMedia('(max-width: 599px)').matches;
    return choices.find(item => item.root.classList.contains(compact ? 'demo-mobile-calculator' : 'demo-desktop-calculator')) || choices[0];
  }

  function activateVisible() {
    picker.close(false);
    visibleWidget()?.activate();
    refreshPopular();
  }

  for (const root of document.querySelectorAll('main .mui-13w04cp, main .mui-1821gv5')) {
    if (root.querySelectorAll('[role=combobox]').length===2 && root.querySelectorAll('input[inputmode=decimal]').length===2) {
      widgets.push(new ExchangeWidget(root,pagePair()));
    }
  }

  window.addEventListener('hashchange',activateVisible);
  window.matchMedia('(max-width: 599px)').addEventListener('change',activateVisible);
  setInterval(()=>{ if (!document.hidden) { visibleWidget()?.refresh(); refreshPopular(); } },60000);
  requestAnimationFrame(activateVisible);
})();
