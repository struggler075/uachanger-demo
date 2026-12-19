(() => {
  'use strict';

  const base = new URL('.', document.currentScript.src);
  const page = document.querySelector('[data-direction-preview]');
  const template = window.UADirectionTemplate;
  const chrome = window.UADirectionChrome;

  if (!page || !template || !chrome) return;

  const route = document.createElement('template');
  route.innerHTML = chrome.before + template + chrome.after;
  const preview = route.content;

  for (const element of preview.querySelectorAll('[data-site-href], [data-site-src]')) {
    if (element.dataset.siteHref !== undefined) {
      element.setAttribute('href', new URL(element.dataset.siteHref, base));
      delete element.dataset.siteHref;
    }
    if (element.dataset.siteSrc !== undefined) {
      element.setAttribute('src', new URL(element.dataset.siteSrc, base));
      delete element.dataset.siteSrc;
    }
  }

  for (const link of preview.querySelectorAll('.demo-language-options a[hreflang]')) {
    const lang = link.hreflang === 'en' ? '' : link.hreflang + '/';
    link.href = new URL(lang + 'exchange/' + page.dataset.directionPreview + '/index.html', base);
  }

  const title = preview.querySelector('main h1');
  const breadcrumb = preview.querySelector('main .MuiBreadcrumbs-li:last-child');
  if (title) title.textContent = page.dataset.heading;
  if (breadcrumb) breadcrumb.textContent = page.dataset.breadcrumb;

  for (const label of preview.querySelectorAll('[data-direction-label]')) {
    const name = label.dataset.directionLabel === 'from' ? page.dataset.fromLabel : page.dataset.toLabel;
    label.textContent = label.textContent.split(':', 1)[0] + ': ' + name;
  }

  const fields = preview.querySelectorAll('main .mui-1821gv5 [role=combobox]');
  for (const [index,field] of fields.entries()) {
    const value = index === 0 ? page.dataset.fromLabel : page.dataset.toLabel;
    if (field.tagName === 'INPUT') field.value = value;
    else field.textContent = value;
  }

  page.replaceWith(preview);
  delete window.UADirectionTemplate;
  delete window.UADirectionChrome;
  const chromeScript = document.createElement('script');
  chromeScript.src = new URL('shell-ui.js?v=mobile', base);
  document.head.append(chromeScript);
})();
