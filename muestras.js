/* Elegir el diseño de una REPETICIÓN (PRUEBA).
   Flujo: el comercial rellena el formulario normal y pulsa «Enviar». Si el pedido es una repetición se abre el paso
   «Elige el diseño» con las muestras del cliente. En esta COPIA DE PRUEBA el envío al servidor está simulado.

   EMPAREJAMIENTO (cliente del formulario ↔ carpetas del servidor), pensado para evitar errores:
     1) Por NÚMERO de cliente: diseños de la carpeta propia del cliente.
     2) Por NOMBRE EXACTO en cualquier otra carpeta (el cliente puede haber cambiado de sitio o de revendedor).
     3) Nombres PARECIDOS: solo como sugerencia «¿Quizás es…?»; el comercial decide. Nunca se mezclan solos.
     - Todo se ordena por FECHA (más nuevo primero); los de las carpetas de Montse Agullo (casi todo de 2022 o antes) van los últimos.
     - Cada tarjeta dice de dónde viene si no es la carpeta propia («vía Olive Rueda», «Otra carpeta 1801»...).
     - Si el mismo nombre aparece en carpetas distintas se avisa.
     - Clientes que trabajan con revendedor (lista confirmada): se elige el «cliente final» y se busca por su nombre. */
(function () {
  const PAGINA = 3;
  // Versión del propio script (viene en su ruta, ?v=...): se usa también en los datos para no leer una copia vieja de la caché
  const VER = ((document.currentScript && document.currentScript.src.match(/[?&]v=(\d+)/)) || [])[1] || Date.now();
  // PRUEBA: las miniaturas las da un servidor local. En producción serán las imágenes guardadas en Drive.
  const MINI = 'http://127.0.0.1:8793/mini/';
  const urlImg = (d, ancho) => MINI + d.id + '.jpg' + (ancho ? '?w=' + ancho : '');

  // ───────── Imágenes: del servidor local (prueba) o de la carpeta de Drive vía Apps Script (producción) ─────────
  // window.MINIATURAS_MODO = 'drive' → las pide al Apps Script (acción «miniaturas», con el código del comercial) en lotes de 30,
  // las guarda en memoria y las pone en cada <img>. Cualquier otro valor → servidor local de la prueba.
  const modoDrive = () => window.MINIATURAS_MODO === 'drive';
  const IMG_MEM = new Map(); let COLA = [], TEMPO = null;
  // Caché en el navegador: las miniaturas ya vistas salen al instante la próxima vez (sin esperar al Apps Script)
  const CACHE_PREF = 'mu_i_', CACHE_MAX = 400;
  function cacheLeer(id) { try { return localStorage.getItem(CACHE_PREF + id) || ''; } catch (e) { return ''; } }
  function cacheGuardar(id, b64) {
    try { localStorage.setItem(CACHE_PREF + id, b64); }
    catch (e) {   // lleno: se vacía lo guardado de miniaturas y se sigue sin caché
      try { Object.keys(localStorage).filter(k => k.startsWith(CACHE_PREF)).slice(0, CACHE_MAX / 2).forEach(k => localStorage.removeItem(k)); } catch (e2) {}
    }
  }
  async function pedirMiniaturas(ids) {
    const unicos = [...new Set(ids)].filter(id => !IMG_MEM.has(id));
    unicos.forEach(id => { const b = cacheLeer(id); if (b) IMG_MEM.set(id, 'data:image/jpeg;base64,' + b); });
    const pendientes = unicos.filter(id => !IMG_MEM.has(id));
    const lotes = [];
    for (let i = 0; i < pendientes.length; i += 30) lotes.push(pendientes.slice(i, i + 30));
    const cod = (typeof codigoActual !== 'undefined' && codigoActual) || (typeof leerCodigo === 'function' ? leerCodigo() : '');
    await Promise.all(lotes.map(async lote => {   // los lotes se piden a la vez, no uno detrás de otro
      try {
        const r = await (await fetch(APPS_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: 'miniaturas', codigo: cod, ids: lote }) })).json();
        if (r && r.ok) Object.entries(r.imgs || {}).forEach(([id, b]) => { IMG_MEM.set(Number(id), 'data:image/jpeg;base64,' + b); cacheGuardar(id, b); });
      } catch (e) { console.error('miniaturas:', e); }
    }));
  }
  // Pide por adelantado las de la página siguiente (sin esperar a que se pulse «Ver más»)
  // MODO SIN IMÁGENES (formulario real): el diseño se elige de una lista de texto; la imagen buena la dibuja el PC del servidor desde el original
  const SIN_IMG = () => window.MUESTRAS_SIN_IMAGENES === true;
  const adelantar = lista => { if (!SIN_IMG() && modoDrive() && lista.length) pedirMiniaturas(lista.map(d => d.id)).catch(() => {}); };
  async function vaciarCola() {
    const lote = COLA; COLA = [];
    await pedirMiniaturas(lote.map(x => x.d.id));
    lote.forEach(({ img, d }) => { if (IMG_MEM.has(d.id)) img.src = IMG_MEM.get(d.id); else img.classList.add('mu-sinimg'); });
  }
  // Pone la imagen de un diseño en un <img> (varias a la vez se piden juntas)
  function ponerImagen(img, d, ancho) {
    if (SIN_IMG()) return;
    if (!modoDrive()) { img.src = urlImg(d, ancho); return; }
    if (IMG_MEM.has(d.id)) { img.src = IMG_MEM.get(d.id); return; }
    COLA.push({ img, d }); clearTimeout(TEMPO); TEMPO = setTimeout(vaciarCola, 40);
  }
  let TODOS = null, REV = {}, REV_NOMBRES = {}, ALIAS = null, SIN = {};   // SIN: nombre alternativo → nombre único del cliente
  let BASE = [], DATA = [], SUGERENCIAS = [], SUG_ACTIVAS = new Set();
  let mostrados = PAGINA, elegido = null, cliente = '', clienteClave = '', clienteNombre = '', clienteNumero = '', esperandoFinal = false;
  let confirmado = false, ULTIMO = null;
  const $ = id => document.getElementById(id);
  const sinAcentos = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const fmtFecha = t => new Date(t * 1000).toLocaleDateString('es-ES');
  // Mismo criterio que al preparar el índice: sin números delante, acentos ni «S.L.»
  const limpia = s => sinAcentos(s).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(\d+(\s+|$))+/, '').replace(/\b(s l|sl|s a|sa|slu)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const contiene = (a, b) => (' ' + a + ' ').includes(' ' + b + ' ');
  const titulo = a => a.split(' ').map(w => w.length > 2 ? w.charAt(0).toUpperCase() + w.slice(1) : w).join(' ');
  function el(tag, cls, texto) { const e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; }
  const idIgual = (a, b) => a && b && a.id === b.id;

  // ───────── Datos ─────────
  async function cargarDatos() {
    if (TODOS) return;
    try { TODOS = await (await fetch('muestras/indice_total.json?v=' + VER)).json(); } catch (e) { TODOS = []; }
    try { const rj = await (await fetch('muestras/revendedores_total.json?v=' + VER)).json(); REV = rj.revendedores || {}; SIN = rj.sinonimos || {}; } catch (e) { REV = {}; SIN = {}; }
    ALIAS = new Map();
    TODOS.forEach(d => d.a.forEach(a => ALIAS.set(a, (ALIAS.get(a) || 0) + 1)));
    Object.entries(REV).forEach(([num, r]) => r.alias.forEach(a => { REV_NOMBRES[a] = num; }));
  }

  // Parecido entre dos nombres (0 a 1), por distancia de edición
  function ratio(a, b) {
    const m = a.length, n = b.length; if (!m || !n) return 0;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return 1 - prev[n] / Math.max(m, n);
  }
  // Nombres parecidos pero NO iguales (solo se proponen, nunca se mezclan solos)
  function similares(q, excluir) {
    if (q.length < 6) return [];
    const largo = s => s.length >= 7 || s.split(' ').length >= 2;
    const out = [];
    for (const [a, n] of ALIAS) {
      if (a === q || excluir.has(a)) continue;
      const cont = largo(q) && largo(a) && (contiene(a, q) || contiene(q, a));
      const r = Math.abs(a.length - q.length) <= 3 && a.length >= 6 ? ratio(a, q) : 0;
      if (cont || r >= 0.86) out.push({ a, n, r: cont ? Math.max(r, 0.9) : r });
    }
    return out.sort((x, y) => y.r - x.r || y.n - x.n).slice(0, 6);
  }
  function etiquetaOrigen(d, numero) {
    if (numero && d.n.includes(numero)) return '';                        // carpeta propia
    const rv = d.n.find(x => REV[x]);
    if (rv) return 'vía ' + REV[rv].nombre;
    return d.n.length ? 'Otra carpeta ' + d.n[0] : '';
  }

  // Modelo y tipo de caja, sacados del nombre del archivo
  const MODELOS = ['orleans', 'lyon', 'paris', 'berlin', 'niza', 'londres', 'venecia', 'milan', 'oslo', 'prisma', 'roma', 'mona', 'luxe', 'tronco', 'indiana', 'panettone'];
  const PALABRAS_TIPO = [['tapa', 'Tapa'], ['base', 'Base'], ['cubeta', 'Cubeta'], ['bandeja', 'Bandeja'], ['formato', 'Formato'], ['catering', 'Catering']];
  // Significado de los códigos del nombre (dado por Jumarva); el resto se muestra tal cual
  const COCA = 'Caja coca';   // CA, CU, CO, CH, CC y CCC: caja coca (Orleans o Roma: eso lo distingue el filtro de modelo)
  const TIPOS_CAJA = { CT: 'Caja tarta', CP: 'Caja pasta', CB: 'Caja brazo', CR: 'Caja roscón',
    CA: COCA, CU: COCA, CO: COCA, CH: COCA, CC: COCA, CCC: COCA,   // «CCc» = caja coca (la «c» de más no cuenta)
    TPT: 'Tapa tarta', TPB: 'Tapa brazo',
    BS: 'Base', BSP: 'Base pasta', CUB: 'Cubeta', TPC: 'Tapa coca Roma', TPP: 'Tapa pasta Niza', BSC: 'Base coca', BSCT: 'Base caja tarta' };
  function modeloDe(d) {
    const n = sinAcentos(String(d.nombre).normalize('NFC'));
    const m = MODELOS.find(x => new RegExp('\\b' + x + '\\b').test(n));
    return m ? m.charAt(0).toUpperCase() + m.slice(1) : '';
  }
  function tipoDe(d) {
    const nom = String(d.nombre).normalize('NFC');
    const c = nom.match(/^\s*([A-Za-z]{1,4})\./);
    if (c && c[1].toUpperCase() !== 'PED') { const k = c[1].toUpperCase(); return TIPOS_CAJA[k] || k; }   // «PED.» = nº de pedido
    const n = sinAcentos(nom);
    for (const [k, v] of PALABRAS_TIPO) if (new RegExp('\\b' + k).test(n)) return v;
    return 'Otros';
  }
  function llenarFiltros() {
    const cuenta = k => { const c = {}; DATA.forEach(d => { if (d[k]) c[d[k]] = (c[d[k]] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1]); };
    const opts = (arr, todos) => '<option value="">' + todos + '</option>' + arr.map(([k]) => '<option value="' + k + '">' + k + '</option>').join('');
    $('mu-modelo').innerHTML = opts(cuenta('_m'), 'Todos los modelos');
    $('mu-tipo').innerHTML = opts(cuenta('_t'), 'Todos los tipos de caja');
  }

  // ───────── Medidas del formulario ─────────
  function medidasForm() {
    const c = document.querySelector('.producto-card');
    const v = sel => parseFloat(String(c && c.querySelector(sel) ? c.querySelector(sel).value : '').replace(',', '.')) || 0;
    return { L: v('.p-largo'), A: v('.p-ancho'), H: v('.p-alto') };
  }
  function dist(m, L, A, H) {
    if (!m) return null;
    const a = [m[0], m[1]].sort((x, y) => x - y), b = [L, A].sort((x, y) => x - y);
    let d = Math.max(Math.abs(a[0] - b[0]) / b[0], Math.abs(a[1] - b[1]) / b[1]);
    if (H && m[2]) d = Math.max(d, Math.abs(m[2] - H) / H);
    return d;
  }

  // ───────── Lista y pantalla ─────────
  function lista() {
    const { L, A, H } = medidasForm();
    const conMed = L > 0 && A > 0;
    const f1 = $('mu-f1').value ? new Date($('mu-f1').value + 'T00:00:00').getTime() / 1000 : 0;
    const f2 = $('mu-f2').value ? new Date($('mu-f2').value + 'T23:59:59').getTime() / 1000 : 0;
    const mo = $('mu-modelo').value, ti = $('mu-tipo').value;
    const out = DATA.filter(d => (!mo || d._m === mo) && (!ti || d._t === ti) && (!f1 || d.mod >= f1) && (!f2 || d.mod <= f2))
      .map(d => ({ d, dif: conMed ? dist(d.med, L, A, H) : null }));
    // Los de las carpetas de Montse Agullo (casi todo de 2022 o antes) nunca salen los primeros
    out.sort((x, y) => {
      const tx = x.d.old === 'montse' ? 1 : 0, ty = y.d.old === 'montse' ? 1 : 0;
      if (tx !== ty) return tx - ty;
      if (conMed) {
        if (x.dif === null && y.dif !== null) return 1;
        if (y.dif === null && x.dif !== null) return -1;
        if (x.dif !== y.dif) return x.dif - y.dif;
      }
      return y.d.mod - x.d.mod;
    });
    return { out, conMed, L, A, H };
  }
  const esElegido = d => idIgual(elegido, d);

  function pintar() {
    const { out, conMed, L, A, H } = lista();
    const grid = $('mu-grid'); grid.innerHTML = ''; grid.classList.toggle('mu-texto', SIN_IMG());
    out.slice(0, mostrados).forEach(({ d, dif }) => {
      const card = el('div', 'mu-card' + (esElegido(d) ? ' sel' : ''));
      if (!SIN_IMG()) { const img = el('img'); ponerImagen(img, d); img.alt = ''; img.loading = 'lazy'; card.append(img); }
      card.append(el('div', 'mu-n', d.nombre.replace(/\.pdf$/i, '')));
      const med = d.med ? d.med.filter(Boolean).join(' × ') + ' mm' + (d.cm ? ' (venía en cm)' : '') : 'sin medidas en el nombre';
      card.append(el('div', 'mu-m', fmtFecha(d.mod) + ' · ' + med));
      if (dif != null) card.append(el('span', 'mu-b mu-r', dif === 0 ? 'medidas iguales' : '≈ ' + Math.round(dif * 100) + ' % de diferencia'));
      if (d._o) card.append(el('span', 'mu-b mu-via', d._o));
      if (d.old === 'montse') card.append(el('span', 'mu-b mu-old', 'Antiguo · Montse'));
      else if (d.old === 'antiguos') card.append(el('span', 'mu-b mu-old', 'Carpeta antiguos'));
      if (esElegido(d)) card.append(el('span', 'mu-b mu-r', 'ELEGIDO'));
      card.onclick = () => elegir(d);
      grid.append(card);
    });
    if (!out.length) grid.append(el('p', 'field-hint', 'Ningún diseño con estos filtros.'));
    setTimeout(() => adelantar(out.slice(mostrados, mostrados + PAGINA * 2).map(x => x.d)), 600);
    $('mu-info').textContent = out.length + ' diseño' + (out.length === 1 ? '' : 's') + ' · ' +
      (conMed ? 'de más parecido a menos en medidas a ' + L + '×' + A + (H ? '×' + H : '') + ' mm (las del producto)' : 'del más nuevo al más antiguo');
    const resto = out.length - mostrados;
    const mas = $('mu-mas'); mas.style.display = resto > 0 ? 'block' : 'none'; mas.textContent = 'Ver ' + Math.min(PAGINA, resto) + ' más (' + resto + ' sin enseñar)';
  }

  // La imagen del diseño elegido, en buena calidad, para meterla en el PDF de la ficha
  async function precargar(d) {
    if (!d || d._data || SIN_IMG()) return;
    try {
      if (modoDrive()) { await pedirMiniaturas([d.id]); d._data = IMG_MEM.get(d.id) || ''; if (!d._data) return; }
      else {
        const r = await fetch(urlImg(d, 1000)); const b = await r.blob();
        d._data = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
      }
      await new Promise(res => { const im = new Image(); im.onload = () => { d._w = im.naturalWidth; d._h = im.naturalHeight; res(); }; im.onerror = res; im.src = d._data; });
    } catch (e) { /* sin imagen: la ficha se genera igual */ }
  }
  function pintarElegido() {
    const box = $('mu-elegido'); box.innerHTML = '';
    $('mu-confirmar').disabled = !elegido;
    if (!elegido) return;
    const t = el('div'); t.append(el('b', null, 'Diseño elegido'), el('div', null, elegido.nombre));
    const q = el('button', 'mu-quitar', 'Quitar'); q.type = 'button'; q.onclick = () => elegir(elegido);
    if (!SIN_IMG()) { const img = el('img'); ponerImagen(img, elegido); img.alt = ''; box.append(img); }
    box.append(t, q);
  }
  function elegir(d) {
    elegido = esElegido(d) ? null : d;
    if (elegido) precargar(elegido);
    window.muestraElegida = elegido;
    pintarElegido();
    pintar();
  }

  // Avisos y sugerencias bajo el título del panel
  function pintarAvisos(aviso) {
    const av = $('mu-aviso'); av.style.display = aviso ? 'block' : 'none'; av.textContent = aviso || '';
    const box = $('mu-sug'); box.innerHTML = '';
    if (!SUGERENCIAS.length) return;
    box.append(el('span', null, '¿Quizás es…?'));
    SUGERENCIAS.forEach(s => {
      const b = el('button', SUG_ACTIVAS.has(s.a) ? 'on' : '', titulo(s.a)); b.type = 'button';
      b.onclick = () => { SUG_ACTIVAS.has(s.a) ? SUG_ACTIVAS.delete(s.a) : SUG_ACTIVAS.add(s.a); recomponer(); };
      box.append(b);
    });
  }
  function recomponer() {
    const ids = new Set(BASE.map(d => d.id));
    const extra = [];
    SUG_ACTIVAS.forEach(a => TODOS.forEach(d => { if (!ids.has(d.id) && d.a.includes(a)) { ids.add(d.id); d._o = 'Sugerido: ' + titulo(a); extra.push(d); } }));
    DATA = BASE.concat(extra);
    DATA.forEach(d => { d._m = modeloDe(d); d._t = tipoDe(d); });
    llenarFiltros(); mostrados = PAGINA;
    pintarAvisos(AVISO_ACTUAL); refrescarPanel();
  }
  let AVISO_ACTUAL = '';

  function refrescarPanel() {
    const hay = DATA.length > 0;
    document.querySelector('#muestras-panel .mu-f').style.display = hay ? '' : 'none';
    $('mu-grid').style.display = hay ? '' : 'none';
    if (hay) { pintar(); return; }
    $('mu-mas').style.display = 'none'; $('mu-grid').innerHTML = '';
    $('mu-info').textContent = esperandoFinal ? 'Elige arriba el cliente final del pedido para ver sus diseños.'
      : cliente ? 'No se han encontrado diseños de «' + cliente + '».' + (SUGERENCIAS.length ? ' Mira si es alguno de los de abajo, o' : '') + ' puedes enviar el pedido sin diseño (botón de abajo).'
      : 'Elige primero el cliente del pedido.';
  }

  // Busca los diseños del cliente (por número y por nombre) y propone los parecidos
  async function cargarCliente(nombre, numero) {
    await cargarDatos();
    const clave = nombre + '|' + numero;
    if (clave !== clienteClave) { elegido = null; window.muestraElegida = null; SUG_ACTIVAS = new Set(); }
    clienteClave = clave; cliente = nombre; mostrados = PAGINA;
    const q0 = limpia(nombre), q = SIN[q0] || q0;          // «Fleca Forn 9 Sitges» y «Forn 9» son el mismo cliente
    const propios = numero ? TODOS.filter(d => d.n.includes(numero)) : [];
    const ids = new Set(propios.map(d => d.id));
    const exactos = q ? TODOS.filter(d => !ids.has(d.id) && d.a.includes(q)) : [];
    BASE = propios.concat(exactos);
    BASE.forEach(d => { d._o = etiquetaOrigen(d, numero); });
    // Aviso: el mismo nombre en carpetas distintas
    const etiquetas = [...new Set(exactos.map(d => d._o).filter(Boolean))];
    const duenos = new Set(BASE.map(d => d.n[0]).filter(Boolean));
    AVISO_ACTUAL = '';
    if (numero && propios.length && etiquetas.length) AVISO_ACTUAL = 'Hay diseños con el mismo nombre en otras carpetas (' + etiquetas.join(', ') + '). Comprueba que son del mismo cliente.';
    else if (!numero && duenos.size > 1) AVISO_ACTUAL = 'Este nombre aparece en carpetas distintas (' + [...new Set(BASE.map(d => d._o || 'Carpeta ' + d.n[0]))].join(', ') + '). Comprueba que son del mismo cliente.';
    SUGERENCIAS = q ? similares(q, new Set(BASE.flatMap(d => d.a))) : [];
    window.__mu_cliente = { nombre, numero, propios: propios.length, exactos: exactos.length, sugerencias: SUGERENCIAS.map(s => s.a), aviso: AVISO_ACTUAL };
    recomponer();
    ['mu-f1', 'mu-f2'].forEach(i => $(i).value = '');
    pintarElegido();
  }

  // ───────── Cliente final (clientes que trabajan con revendedor) ─────────
  function clienteFinalActual() {
    if (!$('cf-field') || $('cf-field').style.display === 'none') return '';
    const v = $('cf-final').value;
    return v === '__otro' ? $('cf-otro').value.trim() : v;
  }
  window.clienteFinalActual = clienteFinalActual;
  function revendedorDe(nombre, numero) {
    if (numero && REV[numero]) return numero;
    return REV_NOMBRES[limpia(nombre)] || REV_NOMBRES[SIN[limpia(nombre)]] || '';
  }
  async function elegirClientePedido(nombre, numero) {
    await cargarDatos();
    clienteNombre = nombre; clienteNumero = numero || '';
    const rv = revendedorDe(nombre, clienteNumero), wrap = $('cf-field');
    if (rv) {
      $('cf-final').innerHTML = '<option value="">— Elegir cliente final —</option>' +
        REV[rv].clientes.map(e => '<option value="' + e.nombre.replace(/"/g, '&quot;') + '">' + e.nombre.replace(/</g, '&lt;') + '</option>').join('') +
        '<option value="__otro">Otro cliente final…</option>';
      $('cf-otro').style.display = 'none'; $('cf-otro').value = '';
      $('cf-final').classList.remove('error');
      wrap.style.display = 'block';
    } else {
      wrap.style.display = 'none'; $('cf-final').innerHTML = '';
    }
  }
  function alCambiarFinal() {
    const v = $('cf-final').value;
    $('cf-final').classList.remove('error');
    $('cf-otro').style.display = v === '__otro' ? 'block' : 'none';
    if (v !== '__otro') $('cf-otro').value = '';
  }
  $('cf-final').addEventListener('change', alCambiarFinal);

  // ───────── El paso «Elegir diseño» al enviar una repetición ─────────
  function esRepeticion() {
    const b = document.querySelector('.tipo-btn-sm.active .tipo-label-sm');
    return !!(b && b.textContent.trim() === 'Repetición') || (typeof modoPedido !== 'undefined' && modoPedido && modoPedido.tipo === 'repetir');
  }
  function bloqueado(si) {
    ['mu-volver', 'mu-sin'].forEach(i => $(i).disabled = si);
    $('mu-confirmar').disabled = si || !elegido;
    $('mu-confirmar').textContent = si ? 'Enviando pedido…' : 'Enviar pedido con este diseño';
  }
  window.muestrasAbrir = async function () {
    const cfVisible = $('cf-field') && $('cf-field').style.display !== 'none';
    const nombre = cfVisible ? clienteFinalActual() : (clienteNombre || ($('cliente') ? $('cliente').value : ''));
    $('mu-modal-cliente').textContent = (clienteNombre || $('cliente').value || '') + (clienteFinalActual() ? ' · para ' + clienteFinalActual() : '');
    $('mu-modal').style.display = 'flex';
    document.body.style.overflow = 'hidden';
    bloqueado(false);
    await cargarCliente(nombre, cfVisible ? '' : clienteNumero);
    $('mu-modal').scrollTop = 0;
  };
  function cerrarModal() { $('mu-modal').style.display = 'none'; if (!document.getElementById('success-screen').classList.contains('show')) document.body.style.overflow = ''; }
  $('mu-volver').onclick = cerrarModal;
  async function enviarConfirmado(sinDiseno) {
    window.__sinDiseno = !!sinDiseno;
    confirmado = true; bloqueado(true);
    try { await precargar(elegido); await window.submitForm(); } finally { confirmado = false; if ($('mu-modal').style.display !== 'none') bloqueado(false); }
  }
  $('mu-confirmar').onclick = () => { if (elegido) enviarConfirmado(false); };
  $('mu-sin').onclick = () => { elegido = null; window.muestraElegida = null; enviarConfirmado(true); };
  ['mu-modelo', 'mu-tipo', 'mu-f1', 'mu-f2'].forEach(i => {
    const campo = $(i);
    if (!campo) { console.error('muestras: falta el elemento #' + i); return; }
    campo.addEventListener('input', () => { mostrados = PAGINA; pintar(); });
  });
  $('mu-mas').onclick = () => { mostrados += PAGINA; pintar(); };

  // El botón «Enviar»: si es repetición, primero se elige el diseño
  const _submit = window.submitForm;
  window.submitForm = async function () {
    if (esRepeticion() && !confirmado) {
      const cfVisible = $('cf-field') && $('cf-field').style.display !== 'none';
      if (cfVisible && !clienteFinalActual()) {      // falta el cliente final
        $('cf-final').classList.add('error');
        $('cf-field').scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (typeof validarFormulario === 'function' && !validarFormulario()) return _submit();   // enseña los errores de siempre
      return window.muestrasAbrir();
    }
    return _submit();
  };

  // ───────── Conexiones con el formulario ─────────
  const _selCli = window.seleccionarCliente;
  window.seleccionarCliente = function (c) {
    _selCli(c);
    const num = /^\d{1,4}$/.test(String(c.numeroCliente || '').trim()) ? String(c.numeroCliente).trim().padStart(4, '0') : '';
    elegirClientePedido(c.nombreComercial || c.cliente || '', num);
  };
  const _cambiar = window.cambiarCliente;
  if (_cambiar) window.cambiarCliente = function () { _cambiar(); $('cf-field').style.display = 'none'; clienteNombre = ''; clienteNumero = ''; };
  // El pedido guarda el cliente final y el diseño elegido junto al resto de datos
  const _recoger = window.recogerDatos;
  if (_recoger) window.recogerDatos = function () {
    const d = _recoger();
    d.clienteFinal = clienteFinalActual();
    if (esRepeticion()) {
      d.muestraElegida = elegido ? { nombre: elegido.nombre, ruta: elegido.ruta, imagen: (SIN_IMG() || modoDrive()) ? '' : urlImg(elegido),
                                     fecha: elegido.mod || 0,   // fecha del diseño (segundos): sale en el PDF de la compañera
                                     dataUrl: elegido._data || '', ancho: elegido._w || 0, alto: elegido._h || 0 } : null;
      d.sinDisenoElegido = !elegido;
    }
    return d;
  };

  // ───────── La ficha en PDF lleva el diseño elegido en una hoja al final ─────────
  function paginaDiseno(doc, d, idPedido, compa) {
    const m = d.muestraElegida;
    if (!m || !m.dataUrl) return;
    const W = 210, M = 12;
    doc.addPage();
    doc.setFillColor(228, 226, 220); doc.rect(0, 0, W, 16, 'F');
    doc.setTextColor(51, 50, 47); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text('JUMARVA', M, 10.5);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
    doc.text(compa ? 'DISEÑO DE REFERENCIA' : 'DISEÑO DE REFERENCIA · REPETICIÓN', W - M, 7, { align: 'right' });
    doc.text(String(idPedido || ''), W - M, 12, { align: 'right' });
    let y = 25;
    const dato = (etiqueta, valor) => {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(110, 110, 110); doc.text(etiqueta.toUpperCase(), M, y);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(26, 26, 26);
      const t = doc.splitTextToSize(String(valor || '—'), W - 2 * M); doc.text(t, M, y + 4.6);
      y += 4.6 + t.length * 4.3 + 3.2;
    };
    dato('Cliente', (d.cliente || '') + (d.clienteFinal ? ' · para ' + d.clienteFinal : ''));
    dato('Diseño elegido', m.nombre);
    dato('Ruta del original en el servidor', m.ruta);
    const maxW = W - 2 * M, maxH = 284 - y - 4;
    const r = (m.ancho && m.alto) ? m.ancho / m.alto : 1.4;
    let w = maxW, h = w / r; if (h > maxH) { h = maxH; w = h * r; }
    doc.setDrawColor(190, 190, 190); doc.setLineWidth(0.2);
    doc.rect(M + (maxW - w) / 2 - 0.6, y - 0.6, w + 1.2, h + 1.2);
    doc.addImage(m.dataUrl, 'JPEG', M + (maxW - w) / 2, y, w, h);
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      if (i < n) { doc.setFillColor(255, 255, 255); doc.rect(0, 288.5, W, 8, 'F'); }
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(110, 110, 110);
      doc.text('Jumarva · ' + idPedido, M, 292); doc.text('Página ' + i + ' de ' + n, W - M, 292, { align: 'right' });
    }
  }
  // PDF de UNA hoja de muestra (ficha reducida), en base64 sin el prefijo «data:». Máximo 1 hoja: si algo no cupiera, se avisa.
  function generarHojaMuestra(d, idPedido) {
    window.__PDF_COMPA = true;
    let doc;
    try { doc = _gen(d, idPedido); } finally { window.__PDF_COMPA = false; }
    const hojas = Math.max(1, (d.productos || []).length);   // cada producto va en su hoja
    if (doc.getNumberOfPages() > hojas + 1) console.warn('La hoja de muestra ocupa más de lo previsto:', doc.getNumberOfPages());
    return doc.output('datauristring').split(',')[1];
  }
  const _gen = window.generarFichaPDF;
  // opciones.compa = ficha reducida para quien sube la muestra (sin cantidades, observaciones, empaquetado ni entrega)
  if (_gen) window.generarFichaPDF = function (d, idPedido, opciones) {
    window.__PDF_COMPA = !!(opciones && opciones.compa);
    let doc;
    try { doc = _gen(d, idPedido); } finally { window.__PDF_COMPA = false; }
    // La ficha reducida ya lleva el diseño dentro de la hoja; la completa lo lleva en una hoja al final
    try { if (!(opciones && opciones.compa)) paginaDiseno(doc, d, idPedido, false); }
    catch (e) { console.error('Hoja del diseño:', e); }
    // Al enviar un pedido con diseño elegido: la hoja de la muestra (ficha reducida, 1 hoja, jsPDF) viaja con el pedido.
    // Apps Script la guarda y a las 6:00 une todas en un solo PDF (con pdf-lib). Así el aspecto es idéntico al de la ficha.
    // Solo se genera aquí (envío real, con los datos ya definitivos); «Mis pedidos» no la lleva (el servidor no guarda la imagen).
    if (!SIN_IMG() && !opciones && d && d.muestraElegida && d.muestraElegida.dataUrl && !d.muestraPdf) {
      try { d.muestraPdf = generarHojaMuestra(d, idPedido); }
      catch (e) { console.error('Hoja de la muestra:', e); d.muestraPdfError = String(e && e.message || e); }
    }
    return doc;
  };

  // ───────── Un solo PDF con varios pedidos (máximo 10 muestras por archivo, para controlar el peso) ─────────
  // pedidos = [{ datos, id }]. Devuelve un PDF por cada grupo de 10: [{ blob, desde, hasta, hojas, kb }]
  const MAX_MUESTRAS_PDF = 10;
  window.unirFichas = async function (pedidos, opciones) {
    const max = (opciones && opciones.max) || MAX_MUESTRAS_PDF;
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const grupos = [];
    for (let i = 0; i < pedidos.length; i += max) grupos.push(pedidos.slice(i, i + max));
    const salida = [];
    for (let g = 0; g < grupos.length; g++) {
      const unido = await PDFDocument.create();
      for (const p of grupos[g]) {
        const doc = window.generarFichaPDF(p.datos, p.id, { compa: true });
        const origen = await PDFDocument.load(doc.output('arraybuffer'));
        (await unido.copyPages(origen, origen.getPageIndices())).forEach(pg => unido.addPage(pg));
      }
      const fuente = await unido.embedFont(StandardFonts.Helvetica);
      const total = unido.getPageCount();
      unido.getPages().forEach((pg, i) => {
        const t = (grupos.length > 1 ? 'PDF ' + (g + 1) + ' de ' + grupos.length + ' · ' : '') + 'Hoja ' + (i + 1) + ' de ' + total;
        pg.drawText(t, { x: 561 - fuente.widthOfTextAtSize(t, 7), y: 14.2, size: 7, font: fuente, color: rgb(0.43, 0.43, 0.43) });
      });
      const bytes = await unido.save();
      salida.push({ blob: new Blob([bytes], { type: 'application/pdf' }), desde: g * max + 1, hasta: g * max + grupos[g].length, hojas: total, kb: Math.round(bytes.length / 1024) });
    }
    return salida;
  };

  // ───────── SOLO PRUEBA: el envío al servidor está simulado ─────────
  const _fetch = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    try {
      if (opts && opts.method === 'POST' && typeof opts.body === 'string') {
        const j = JSON.parse(opts.body);
        if (!j.accion && Array.isArray(j.productos)) {      // es el envío del pedido
          ULTIMO = j;
          if (window.MUESTRAS_REAL) return _fetch(url, opts);   // formulario FINAL: el pedido se envía de verdad al Apps Script
          const id = 'PRUEBA-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-001';
          return new Promise(r => setTimeout(() => r(new Response(JSON.stringify({ ok: true, id, emailOk: true }), { status: 200 })), 900));
        }
      }
    } catch (e) { /* no es JSON: sigue su camino */ }
    return _fetch(url, opts);
  };

  // Cuando sale la pantalla «Presupuesto enviado»: se cierra el paso del diseño y se añade el resumen de lo enviado
  const NOMBRES_DEST = { abel: 'Abel (ofitec)', rafa: 'Rafa (comercial)' };
  function pintarResumen() {
    const ss = $('success-screen');
    let r = $('mu-resumen'); if (r) r.remove();
    r = el('div'); r.id = 'mu-resumen';
    const dest = (ULTIMO && ULTIMO.destinos && ULTIMO.destinos.length ? ULTIMO.destinos : []).map(x => NOMBRES_DEST[x] || x).join(' y ') || '—';
    const fila = (txt, extra) => { const f = el('div', 'mu-fila'); f.append(el('span', 'mu-ok', '✓')); const t = el('div'); t.append(txt); if (extra) t.append(extra); f.append(t); return f; };
    r.append(el('h3', null, 'Esto es lo que se ha enviado'));
    r.append(fila('Pedido y ficha técnica en PDF → ' + dest));
    const m = ULTIMO && ULTIMO.muestraElegida;
    if (m) {
      const f = fila('Diseño elegido, adjuntado como material del pedido:');
      const box = el('div', 'mu-fila-diseno');
      if (!SIN_IMG()) { const img = el('img'); img.src = m.dataUrl || m.imagen; img.alt = ''; box.append(img); }
      box.append(el('span', null, m.nombre)); f.lastChild.append(box); r.append(f);
      r.append(fila('Mañana a las 6:00 se enviará la muestra de este diseño a tu compañera.'));
    } else if (ULTIMO && ULTIMO.sinDisenoElegido) {
      r.append(fila('Enviado sin diseño elegido (se localizará a mano).'));
    }
    ss.insertBefore(r, ss.querySelector('button'));
  }
  new MutationObserver(() => {
    if ($('success-screen').classList.contains('show')) { $('mu-modal').style.display = 'none'; pintarResumen(); }
  }).observe($('success-screen'), { attributes: true, attributeFilter: ['class'] });

  // ───────── Barra de PRUEBA: simula elegir un cliente de la lista (nombre y número) ─────────
  const CLIENTES_PRUEBA = ['Olive Rueda|0282', 'Marull Forn|0513', 'Panet|1712', 'La Cremita|0887', 'Can Martí|1628', 'Artipa|1544',
    'Pastisseria Sant Jordi|0410', 'Ametller|2011', 'Los Argentinos|1351', 'Forn Baluard|1635', 'Fleca de l\'Empordà|0544'];
  if (!window.MUESTRAS_REAL) document.body.insertAdjacentHTML('afterbegin',
    '<div id="mu-test"><b>MODO PRUEBA</b> · el envío está simulado, no sale ningún correo · Elige el cliente en el formulario (o aquí): ' +
    '<select id="mu-test-sel"><option value="">— elegir —</option>' +
    CLIENTES_PRUEBA.map(c => '<option value="' + c + '">' + c.split('|')[0] + ' (' + c.split('|')[1] + ')</option>').join('') +
    '</select></div>');
  const selTest = $('mu-test-sel');
  if (selTest) { selTest.style.background = '#d92323'; selTest.style.color = '#fff';
  selTest.onchange = function () {
    this.style.background = ''; this.style.color = '';
    if (!this.value) return;
    const [nombre, numero] = this.value.split('|');
    window.seleccionarCliente({ cliente: nombre, nombreComercial: nombre, numeroCliente: numero });
  }; }

  // ───────── API para la pestaña «Diseños» (galeria.js): MISMA búsqueda que al elegir el diseño de una repetición, sin tocar el estado del formulario ─────────
  window.MUESTRAS_API = {
    cargarDatos, urlImg, ponerImagen, adelantar, fmtFecha, titulo, sinAcentos, limpia,
    revendedores: () => REV,
    revendedorDe: (nombre, numero) => revendedorDe(nombre, numero),
    // Diseños de un cliente: por número, por nombre exacto (en cualquier carpeta) y sugerencias «¿Quizás es…?»
    async buscar(nombre, numero) {
      await cargarDatos();
      const q0 = limpia(nombre), q = SIN[q0] || q0;
      const propios = numero ? TODOS.filter(d => d.n.includes(numero)) : [];
      const ids = new Set(propios.map(d => d.id));
      const exactos = q ? TODOS.filter(d => !ids.has(d.id) && d.a.includes(q)) : [];
      const base = propios.concat(exactos).map(d => Object.assign({}, d, { _o: etiquetaOrigen(d, numero), _m: modeloDe(d), _t: tipoDe(d) }));
      const sug = q ? similares(q, new Set(base.flatMap(d => d.a))) : [];
      const etiquetas = [...new Set(base.filter(d => !(numero && d.n.includes(numero))).map(d => d._o).filter(Boolean))];
      return { base, sugerencias: sug.map(s => s.a), etiquetas, propios: propios.length };
    },
    extra(alias) { return TODOS.filter(d => d.a.includes(alias)).map(d => Object.assign({}, d, { _o: 'Sugerido: ' + titulo(alias), _m: modeloDe(d), _t: tipoDe(d) })); },
  };
})();
