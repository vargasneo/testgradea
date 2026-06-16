(() => {
  const CATALOG = window.GRADEA_CATALOG || [];
  let quoteAnimationTimer = null;

  const state = {
    activeIndex: 0,
    sector: 'all',
    query: '',
    quote: new Map(),
    step: 'products',
    lastOrderNumber: ''
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const normalize = (str='') => str.toString().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const money = (value) => new Intl.NumberFormat('es-MX', {style:'currency', currency:'MXN'}).format(value);
  const escapeHtml = (value='') => value.toString().replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[ch]));


  const loader = $('[data-loader]');
  const loaderTitle = $('[data-loader-title]');
  const loaderStatus = $('[data-loader-status]');
  const loaderProgress = $('[data-loader-progress]');

  document.body.classList.add('is-loading');

  const LOADER_STAGES = [
    { title: 'Preparando catálogo foodservice', status: 'Cargando categorías y productos', target: 0.30 },
    { title: 'Sincronizando catálogo', status: 'Activando categorías y filtros', target: 0.60 },
    { title: 'Configurando cotizador', status: 'Preparando pedido y resumen', target: 0.84 }
  ];

  let loaderStageIndex = 0;
  let loaderValue = 0;
  let loaderReady = false;
  let loaderClosed = false;
  const loaderStartedAt = performance.now();

  const setLoaderStage = (index) => {
    const safeIndex = Math.max(0, Math.min(index, LOADER_STAGES.length - 1));
    loaderStageIndex = safeIndex;
    const stage = LOADER_STAGES[safeIndex];
    if (loaderTitle) loaderTitle.textContent = stage.title;
    if (loaderStatus) loaderStatus.textContent = stage.status;
  };

  const closeLoader = () => {
    if (!loader || loaderClosed) return;
    loaderClosed = true;
    loader.classList.add('is-complete');
    if (loaderTitle) loaderTitle.textContent = 'Catálogo listo';
    if (loaderStatus) loaderStatus.textContent = 'Entrando al catálogo';
    if (loaderProgress) loaderProgress.style.setProperty('--loader-progress', '100%');
    window.setTimeout(() => {
      loader.classList.add('is-hidden');
      document.body.classList.remove('is-loading');
    }, 360);
  };

  const animateLoader = () => {
    if (!loader || loaderClosed) return;
    const elapsed = performance.now() - loaderStartedAt;
    if (!loaderReady) {
      if (elapsed > 760) setLoaderStage(1);
      if (elapsed > 1500) setLoaderStage(2);
    }
    const target = loaderReady ? 1 : LOADER_STAGES[loaderStageIndex].target;
    loaderValue += (target - loaderValue) * (loaderReady ? 0.16 : 0.035);
    if (loaderProgress) loaderProgress.style.setProperty('--loader-progress', `${Math.min(100, Math.round(loaderValue * 100))}%`);
    if (loaderReady && loaderValue > 0.986) {
      closeLoader();
      return;
    }
    window.requestAnimationFrame(animateLoader);
  };

  const finishLoader = () => {
    if (loaderReady) return;
    const minDuration = 2100;
    const elapsed = performance.now() - loaderStartedAt;
    const wait = Math.max(0, minDuration - elapsed);
    window.setTimeout(() => {
      loaderReady = true;
      if (loaderTitle) loaderTitle.textContent = 'Catálogo listo';
      if (loaderStatus) loaderStatus.textContent = 'Entrando a la experiencia';
    }, wait);
  };

  setLoaderStage(0);
  animateLoader();
  window.addEventListener('load', finishLoader, { once: true });
  window.setTimeout(finishLoader, 5200);

  const QUOTE_CATEGORY_MAP = {
    pizza: 'pizza',
    quesos: 'dairy',
    proteinas: 'proteins',
    salsas: 'sauces',
    fritura: 'fry',
    bebidas: 'beverages',
    empaque: 'packaging',
    limpieza: 'cleaning',
    personalizadas: 'custom'
  };

  function quoteCategoryFromCatalog(categoryId){
    return QUOTE_CATEGORY_MAP[categoryId] || categoryId || 'all';
  }

  function prepareQuoteForCategory(categoryId){
    const mapped = quoteCategoryFromCatalog(categoryId);
    if (quoteCategory && [...quoteCategory.options].some(option => option.value === mapped)) {
      quoteCategory.value = mapped;
    }
    if (quoteSearch) quoteSearch.value = '';
    renderQuoteCategoryChips();
    renderQuoteCatalog();
  }


  const categoryRail = $('[data-category-rail]');
  const activeCategoryWrap = $('[data-active-category]');
  const productGrid = $('[data-product-grid]');
  const fullList = $('[data-full-list]');
  const productSectionTitle = $('[data-product-section-title]');
  const productSectionCopy = $('[data-product-section-copy]');
  const fullTitle = $('[data-full-title]');
  const searchInput = $('#catalog-search');
  const sectorButtons = $$('[data-sector]');

  const quoteSidebar = $('[data-quote-sidebar]');
  const quoteOverlay = $('[data-quote-overlay]');
  const quoteCatalog = $('[data-quote-catalog]');
  const quoteCategory = $('[data-quote-category]');
  const quoteSearch = $('[data-quote-search]');
  const selectedItems = $('[data-selected-items]');
  const detailsForm = $('[data-details-form]');
  const confirmItems = $('[data-confirm-items]');
  const confirmDetails = $('[data-confirm-details]');
  const sentSummary = $('[data-sent-summary]');
  const orderNumber = $('[data-order-number]');

  function visibleCategories(){
    return CATALOG.filter(cat => {
      const sectorOk = state.sector === 'all' || (cat.sectors || []).includes(state.sector);
      const query = state.query;
      if (!query) return sectorOk;
      const text = normalize([
        cat.title, cat.subtitle,
        ...(cat.products || []).flat(),
        ...(cat.featured || []).map(p => `${p.name} ${p.presentation} ${p.type}`)
      ].join(' '));
      return sectorOk && text.includes(query);
    });
  }

  function activeCategory(){
    const cats = visibleCategories();
    if (!cats.length) return null;
    if (state.activeIndex >= cats.length) state.activeIndex = 0;
    return cats[state.activeIndex];
  }

  function productObject(category, item, index, prefix='product'){
    if (Array.isArray(item)) {
      return {
        id: `${category.id}-${prefix}-${index}-${normalize(item[0]).replace(/[^a-z0-9]+/g,'-')}`,
        name: item[0],
        presentation: item[1] || 'Consultar presentación',
        type: item[2] || category.title,
        categoryId: category.id,
        categoryTitle: category.title,
        price: null
      };
    }
    return {
      id: `${category.id}-${prefix}-${index}-${normalize(item.name).replace(/[^a-z0-9]+/g,'-')}`,
      name: item.name,
      presentation: item.presentation || 'Consultar presentación',
      type: item.type || category.title,
      categoryId: category.id,
      categoryTitle: category.title,
      price: item.price ?? null
    };
  }

  function allProducts(){
    const list = [];
    CATALOG.forEach(category => {
      (category.products || []).forEach((item, index) => list.push(productObject(category, item, index, 'quote')));
    });
    return list;
  }
  const ALL_PRODUCTS = (window.GRADEA_PRICE_LIST && window.GRADEA_PRICE_LIST.length) ? window.GRADEA_PRICE_LIST : allProducts();

  function renderCategories(){
    const cats = visibleCategories();
    categoryRail.innerHTML = cats.map((cat, index) => `
      <button class="category-card ${index === state.activeIndex ? 'is-active' : ''}" type="button" data-category-index="${index}">
        <img src="assets/icons/${cat.icon}" alt="">
        <h3>${escapeHtml(cat.title)}</h3>
        <p>${escapeHtml(cat.subtitle)}</p>
      </button>
    `).join('') || '<span class="empty-state">No hay categorías con ese filtro.</span>';

    $$('[data-category-index]', categoryRail).forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeIndex = Number(btn.dataset.categoryIndex);
        renderCatalog();
      });
    });
  }

  function renderActiveCategory(){
    const cat = activeCategory();
    if (!cat) {
      activeCategoryWrap.innerHTML = '<span class="empty-state">No hay resultados para mostrar.</span>';
      return;
    }
    activeCategoryWrap.innerHTML = `
      <img src="assets/icons/${cat.icon}" alt="">
      <div>
        <p class="eyebrow">Categoría seleccionada</p>
        <h3>${escapeHtml(cat.title)}</h3>
        <p>${escapeHtml(cat.subtitle)}</p>
      </div>
      <button class="btn btn-primary" type="button" data-open-quote data-jump-category="${cat.id}">Pedir de esta categoría</button>
    `;
    bindOpenButtons(activeCategoryWrap);
  }

  function renderProducts(){
    const cat = activeCategory();
    if (!cat) {
      productGrid.innerHTML = '';
      fullList.innerHTML = '';
      return;
    }
    productSectionTitle.textContent = cat.title;
    productSectionCopy.textContent = 'Productos principales y presentaciones disponibles para esta categoría.';
    fullTitle.textContent = `Productos de ${cat.title}`;

    const featured = (cat.featured || []).slice(0, 6).map((p, i) => productObject(cat, p, i, 'featured'));
    productGrid.innerHTML = featured.map(p => productCard(p)).join('');

    const products = (cat.products || []).slice(0, 16).map((item, i) => productObject(cat, item, i, 'preview'));
    fullList.innerHTML = products.map(p => `
      <article class="full-product">
        <strong>${escapeHtml(p.name)}</strong>
        <span>${escapeHtml(p.presentation)}</span>
        <button type="button" data-open-quote data-jump-category="${p.categoryId}" data-jump-search="${escapeHtml(p.name)}">Pedir este producto</button>
      </article>
    `).join('');

    bindOpenButtons(productGrid);
    bindOpenButtons(fullList);
  }

  function productCard(p){
    return `
      <article class="product-card">
        <p class="eyebrow">${escapeHtml(p.type)}</p>
        <h3>${escapeHtml(p.name)}</h3>
        <p>${escapeHtml(p.presentation)}</p>
        <button type="button" data-open-quote data-jump-category="${p.categoryId}" data-jump-search="${escapeHtml(p.name)}">Pedir este producto</button>
      </article>
    `;
  }

  function renderCatalog(){
    renderCategories();
    renderActiveCategory();
    renderProducts();
  }


  function renderQuoteCategoryChips(){
    const wrap = document.querySelector('[data-quote-category-chips]');
    if (!wrap) return;
    const categories = getQuoteCategories();
    const current = quoteCategory?.value || 'all';

    const totalAvailable = ALL_PRODUCTS.filter(product => !product.status || product.status === 'Activo').length;
    wrap.innerHTML = `
      <button type="button" class="${current === 'all' ? 'is-active' : ''}" data-chip-category="all">
        <strong>Todos</strong>
        <span>${totalAvailable} productos</span>
      </button>
      ${categories.map(cat => `
        <button type="button" class="${current === cat.id ? 'is-active' : ''}" data-chip-category="${cat.id}">
          <strong>${escapeHtml(cat.title)}</strong>
          <span>${cat.available} productos</span>
        </button>
      `).join('')}
    `;

    wrap.querySelectorAll('[data-chip-category]').forEach(btn => {
      btn.addEventListener('click', () => {
        quoteCategory.value = btn.dataset.chipCategory;
        renderQuoteCategoryChips();
        renderQuoteCatalog();
      });
    });
  }

  function getSelectedQuoteCategoryTitle(){
    const value = quoteCategory?.value || 'all';
    if (value === 'all') return 'Todos';
    const category = getQuoteCategories().find(cat => cat.id === value);
    return category ? category.title : 'Categoría';
  }

  function getQuoteCategories(){
    const map = new Map();
    ALL_PRODUCTS.forEach(product => {
      const id = product.categoryId || 'general';
      const title = product.categoryTitle || 'General';
      if (!map.has(id)) {
        map.set(id, {
          id,
          title,
          count: 0,
          available: 0,
          subtotal: 0
        });
      }
      const item = map.get(id);
      item.count += 1;
      if (!product.status || product.status === 'Activo') item.available += 1;
      item.subtotal += Number(product.price || 0);
    });
    return [...map.values()].sort((a, b) => a.title.localeCompare(b.title));
  }

  function setupQuoteFilters(){
    const categories = getQuoteCategories();
    quoteCategory.innerHTML = '<option value="all">Todos</option>' + categories.map(cat => `<option value="${cat.id}">${escapeHtml(cat.title)} (${cat.available})</option>`).join('');
    renderQuoteCategoryChips();
  }

  function quoteFilteredProducts(){
    const q = normalize(quoteSearch?.value || '');
    const cat = quoteCategory?.value || 'all';
    return ALL_PRODUCTS.filter(p => {
      const matchCat = cat === 'all' || p.categoryId === cat;
      const text = normalize(`${p.name} ${p.presentation} ${p.type} ${p.categoryTitle}`);
      return matchCat && (!q || text.includes(q));
    });
  }

  function renderQuoteCatalog(){
    const products = quoteFilteredProducts();
    const activeTitle = getSelectedQuoteCategoryTitle();
    const activeCategory = quoteCategory?.value || 'all';
    const availableCount = products.filter(p => !p.status || p.status === 'Activo').length;

    quoteCatalog.innerHTML = `
      <div class="quote-catalog-head">
        <div>
          <p class="eyebrow">Productos disponibles</p>
          <h3>${escapeHtml(activeTitle)}</h3>
        </div>
        <span>${availableCount} opciones</span>
      </div>
      ${products.length ? products.map(p => {
        const unavailable = p.status && p.status !== 'Activo';
        return `
          <article class="quote-product ${unavailable ? 'is-unavailable' : ''}">
            <div>
              <strong>${escapeHtml(p.name)}</strong>
              <span>${escapeHtml(p.presentation)}</span>
              <div class="quote-product-meta">
                <em>${escapeHtml(p.categoryTitle)}</em>
                <b>${money(p.price || 0)}</b>
                ${unavailable ? '<small>Sin existencia</small>' : ''}
              </div>
            </div>
            <button type="button" data-add-product="${p.id}" ${unavailable ? 'disabled' : ''}>Agregar al pedido</button>
          </article>
        `;
      }).join('') : '<span class="empty-state">No encontramos productos con esa búsqueda.</span>'}
    `;

    quoteCatalog.querySelectorAll('[data-add-product]').forEach(btn => {
      btn.addEventListener('click', () => addProduct(btn.dataset.addProduct));
    });
  }

  function addProduct(id){
    const product = ALL_PRODUCTS.find(p => p.id === id);
    if (!product) return;
    if (product.status && product.status !== 'Activo') {
      alert('Este producto queda sujeto a disponibilidad. Puedes consultar otra opción en el cotizador.');
      return;
    }
    const current = state.quote.get(id) || {...product, qty:0};
    current.qty += 1;
    state.quote.set(id, current);
    renderQuote();
  }

  function setQty(id, qty){
    const item = state.quote.get(id);
    if (!item) return;
    item.qty = Math.max(1, qty);
    state.quote.set(id, item);
    renderQuote();
  }

  function removeProduct(id){
    state.quote.delete(id);
    renderQuote();
  }

  function totals(){
    const items = [...state.quote.values()];
    return {
      lines: items.length,
      units: items.reduce((sum, item) => sum + item.qty, 0),
      total: items.reduce((sum, item) => item.price ? sum + item.price * item.qty : sum, 0),
      hasPrices: items.some(item => item.price)
    };
  }

  function renderSelected(){
    const items = [...state.quote.values()];
    selectedItems.innerHTML = items.length ? items.map(item => `
      <article class="selected-item">
        <div>
          <strong>${escapeHtml(item.name)}</strong>
          <span>${escapeHtml(item.presentation)} · ${escapeHtml(item.categoryTitle)}</span>
          <small>${money(item.price || 0)} c/u · Subtotal: ${money((item.price || 0) * item.qty)}</small>
          <button class="remove-item" type="button" data-remove-product="${item.id}">Quitar producto</button>
        </div>
        <div class="qty-control">
          <button type="button" data-minus="${item.id}">−</button>
          <input type="number" min="1" value="${item.qty}" data-qty="${item.id}">
          <button type="button" data-plus="${item.id}">+</button>
        </div>
      </article>
    `).join('') : '<span class="empty-state">Aún no has agregado productos.</span>';

    $$('[data-remove-product]', selectedItems).forEach(btn => btn.addEventListener('click', () => removeProduct(btn.dataset.removeProduct)));
    $$('[data-minus]', selectedItems).forEach(btn => btn.addEventListener('click', () => {
      const item = state.quote.get(btn.dataset.minus);
      if (item) setQty(item.id, item.qty - 1);
    }));
    $$('[data-plus]', selectedItems).forEach(btn => btn.addEventListener('click', () => {
      const item = state.quote.get(btn.dataset.plus);
      if (item) setQty(item.id, item.qty + 1);
    }));
    $$('[data-qty]', selectedItems).forEach(input => input.addEventListener('change', () => setQty(input.dataset.qty, parseInt(input.value || '1', 10))));
  }

  function updateCounts(){
    const t = totals();
    $$('[data-quote-count]').forEach(el => el.textContent = t.units);
    $$('[data-total-lines]').forEach(el => el.textContent = t.lines);
    $$('[data-total-units], [data-total-units-mirror]').forEach(el => el.textContent = t.units);
    $$('[data-total-estimate]').forEach(el => el.textContent = money(t.total));
    $$('.quote-fab,.header-quote').forEach(el => el.classList.toggle('has-items', t.units > 0));
  }

  function renderConfirm(){
    const items = [...state.quote.values()];
    confirmItems.innerHTML = items.length ? items.map(item => `
      <div class="confirm-line">
        <div>
          <strong>${escapeHtml(item.name)}</strong>
          <span>${escapeHtml(item.presentation)} · ${escapeHtml(item.categoryTitle)}</span>
          <span>${money(item.price || 0)} c/u · ${money((item.price || 0) * item.qty)}</span>
        </div>
        <strong>${item.qty}</strong>
      </div>
    `).join('') : '<span class="empty-state">Aún no has agregado productos.</span>';

    const data = new FormData(detailsForm);
    confirmDetails.innerHTML = `
      <div><strong>Negocio:</strong> ${escapeHtml(data.get('business') || 'Pendiente')}</div>
      <div><strong>Contacto:</strong> ${escapeHtml(data.get('contact') || 'Pendiente')}</div>
      <div><strong>Correo:</strong> ${escapeHtml(data.get('email') || 'Pendiente')}</div>
      <div><strong>Teléfono:</strong> ${escapeHtml(data.get('phone') || 'Pendiente')}</div>
      <div><strong>Zona:</strong> ${escapeHtml(data.get('zone') || 'Pendiente')}</div>
      <div><strong>Comentarios:</strong> ${escapeHtml(data.get('comments') || 'Sin comentarios')}</div>
    `;
  }

  function renderSent(){
    const data = new FormData(detailsForm);
    const items = [...state.quote.values()];
    sentSummary.innerHTML = `
      <div class="confirm-details">
        <div><strong>Negocio:</strong> ${escapeHtml(data.get('business') || '')}</div>
        <div><strong>Contacto:</strong> ${escapeHtml(data.get('contact') || '')}</div>
        <div><strong>Productos diferentes:</strong> ${totals().lines}</div>
        <div><strong>Unidades solicitadas:</strong> ${totals().units}</div>
        <div><strong>Subtotal estimado:</strong> ${money(totals().total)}</div>
        <div><strong>Productos:</strong><br>${items.map(item => `${item.qty} x ${escapeHtml(item.name)} (${escapeHtml(item.presentation)}) - ${money((item.price || 0) * item.qty)}`).join('<br>')}</div>
      </div>
    `;
    orderNumber.textContent = state.lastOrderNumber;
  }

  function renderQuote(){
    renderSelected();
    updateCounts();
    renderConfirm();
  }


  function restartSuccessAnimation(){
    const successBox = $('[data-success-animation]');
    if (!successBox) return;
    successBox.classList.remove('sent-animated');
    void successBox.offsetWidth;
    successBox.classList.add('sent-animated');
  }

  function setStep(step){
    if (step === 'details' && !state.quote.size) {
      alert('Agrega al menos un producto para continuar.');
      return;
    }
    if (step === 'confirm') {
      if (!state.quote.size) {
        alert('Agrega al menos un producto para continuar.');
        return;
      }
      if (!detailsForm.reportValidity()) return;
      renderConfirm();
    }
    state.step = step;
    $$('[data-step]').forEach(section => section.classList.toggle('is-active', section.dataset.step === step));
    $$('[data-step-button]').forEach(btn => btn.classList.toggle('is-active', btn.dataset.stepButton === step));
    quoteSidebar?.classList.toggle('success-mode', step === 'sent');
    if (step === 'sent') restartSuccessAnimation();
  }

  function openQuote(){
    quoteSidebar.removeAttribute('hidden');
    quoteOverlay.removeAttribute('hidden');

    if (quoteAnimationTimer) {
      clearTimeout(quoteAnimationTimer);
      quoteAnimationTimer = null;
    }

    quoteOverlay.classList.remove('is-opening');
    quoteSidebar.classList.remove('is-opening');
    void quoteSidebar.offsetWidth;

    quoteOverlay.classList.add('is-opening');
    quoteSidebar.classList.add('is-open', 'is-opening');
    document.body.classList.add('quote-opened');
    quoteSidebar?.classList.remove('success-mode');
    setStep('products');
    renderQuoteCatalog();
    renderQuote();

    quoteAnimationTimer = setTimeout(() => {
      quoteOverlay.classList.remove('is-opening');
      quoteSidebar.classList.remove('is-opening');
    }, 760);
  }

  function closeQuote(){
    if (quoteAnimationTimer) {
      clearTimeout(quoteAnimationTimer);
      quoteAnimationTimer = null;
    }
    quoteOverlay.classList.remove('is-opening');
    quoteSidebar.classList.remove('is-opening');
    quoteSidebar.setAttribute('hidden','');
    quoteOverlay.setAttribute('hidden','');
    quoteSidebar.classList.remove('is-open');
    document.body.classList.remove('quote-opened');
  }

  function bindOpenButtons(root = document){
    $$('[data-open-quote]', root).forEach(btn => {
      if (btn.dataset.boundOpen) return;
      btn.dataset.boundOpen = '1';
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        if (btn.dataset.jumpCategory) {
          prepareQuoteForCategory(btn.dataset.jumpCategory);
        }
        if (btn.dataset.jumpSearch && quoteSearch) {
          quoteSearch.value = btn.dataset.jumpSearch;
          renderQuoteCatalog();
        }
        openQuote();
      });
    });
  }

  function submitQuote(){
    if (!state.quote.size) {
      alert('Agrega al menos un producto para continuar.');
      setStep('products');
      return;
    }
    if (!detailsForm.reportValidity()) {
      setStep('details');
      return;
    }
    const now = new Date();
    state.lastOrderNumber = `GA-${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}-${String(Math.floor(Math.random()*9000)+1000)}`;
    const data = new FormData(detailsForm);
    const items = [...state.quote.values()];
    const bodyText = encodeURIComponent(
`Folio: ${state.lastOrderNumber}
Negocio: ${data.get('business')}
Contacto: ${data.get('contact')}
Correo: ${data.get('email')}
Teléfono: ${data.get('phone')}
Zona de entrega: ${data.get('zone') || ''}

Productos:
${items.map(item => `- ${item.qty} x ${item.name} (${item.presentation}) - ${money(item.price || 0)} c/u - ${money((item.price || 0) * item.qty)}`).join('\n')}

Subtotal estimado: ${money(totals().total)}

Comentarios:
${data.get('comments') || ''}

Nota: subtotal estimado sujeto a confirmación de precio, disponibilidad, condiciones comerciales y entrega.`
    );
    const subject = encodeURIComponent(`Solicitud de cotización GRADE A ${state.lastOrderNumber}`);
    window.location.href = `mailto:gradeacorporation@gmail.com?subject=${subject}&body=${bodyText}`;
    renderSent();
    setStep('sent');
  }

  $('[data-prev-category]')?.addEventListener('click', () => {
    const cats = visibleCategories();
    if (!cats.length) return;
    state.activeIndex = (state.activeIndex - 1 + cats.length) % cats.length;
    renderCatalog();
  });
  $('[data-next-category]')?.addEventListener('click', () => {
    const cats = visibleCategories();
    if (!cats.length) return;
    state.activeIndex = (state.activeIndex + 1) % cats.length;
    renderCatalog();
  });
  searchInput?.addEventListener('input', () => {
    state.query = normalize(searchInput.value);
    state.activeIndex = 0;
    renderCatalog();
  });
  sectorButtons.forEach(btn => btn.addEventListener('click', () => {
    state.sector = btn.dataset.sector;
    sectorButtons.forEach(b => b.classList.toggle('is-active', b === btn));
    state.activeIndex = 0;
    renderCatalog();
  }));

  quoteSearch?.addEventListener('input', renderQuoteCatalog);
  quoteCategory?.addEventListener('change', () => { renderQuoteCategoryChips(); renderQuoteCatalog(); });
  quoteOverlay?.addEventListener('click', closeQuote);
  $('[data-close-quote]')?.addEventListener('click', closeQuote);
  $$('[data-step-button]').forEach(btn => btn.addEventListener('click', () => setStep(btn.dataset.stepButton)));
  $$('[data-go-step]').forEach(btn => btn.addEventListener('click', () => setStep(btn.dataset.goStep)));
  $('[data-clear-quote]')?.addEventListener('click', () => {
    state.quote.clear();
    renderQuote();
  });
  $('[data-submit-quote]')?.addEventListener('click', submitQuote);
  $('[data-print-summary]')?.addEventListener('click', () => window.print());
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeQuote(); });

  setupQuoteFilters();
  renderCatalog();
  renderQuoteCatalog();
  renderQuote();
  bindOpenButtons();
})();
