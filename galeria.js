/* Pestaña «Diseños» del área del comercial (PRUEBA): consultar los diseños anteriores de SUS clientes.
   - Solo consulta: no envía nada ni toca el pedido.
   - Los clientes son los del propio comercial (los mismos que carga el formulario con su código).
   - Usa la MISMA búsqueda que al elegir el diseño de una repetición (window.MUESTRAS_API, de muestras.js):
     por número de cliente, por nombre exacto en cualquier carpeta y sugerencias «¿Quizás es…?».
   - Las imágenes son miniaturas pequeñas (las genera una tarea del servidor): no se guarda nada más en Drive. */
(function () {
  const PAGINA = 12;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; };
  const API = () => window.MUESTRAS_API;

  let cli = null, RES = null, DATA = [], SUG = new Set(), mostrados = PAGINA, finalElegido = '';

  // Clientes del comercial: los que cargó el formulario; en la copia de prueba sin sesión, una lista de ejemplo
  const PRUEBA = [['Olive Rueda', '0282'], ['Marull Forn', '0513'], ['Panet', '1712'], ['La Cremita', '0887'], ['Can Martí', '1628'], ['Artipa', '1544'],
    ['Pastisseria Sant Jordi', '0410'], ['Ametller', '2011'], ['Los Argentinos', '1351'], ['Forn Baluard', '1635'], ["Fleca de l'Empordà", '0544'],
    ['Calidulce', '0432'], ['Galdaretxe', '0839']];
  function clientes() {
    let db = [];
    try { db = (typeof clientesDB !== 'undefined' && clientesDB) || []; } catch (e) { db = []; }
    const lista = db.length
      ? db.map(c => ({ nombre: c.nombreComercial || c.cliente || '', numero: /^\d{1,4}$/.test(String(c.numeroCliente || '').trim()) ? String(c.numeroCliente).trim().padStart(4, '0') : '' }))
      : PRUEBA.map(([nombre, numero]) => ({ nombre, numero }));
    return lista.filter(c => c.nombre).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  // ───────── Estructura ─────────
  function montar() {
    if ($('area-galeria')) return;
    const ap = $('area-pedidos');
    const s = el('div'); s.id = 'area-galeria'; s.style.display = 'none';
    s.innerHTML =
      '<div class="ga-cab"><h2>Diseños de tus clientes</h2>' +
      '<p>Consulta los diseños anteriores de un cliente. Es solo para mirar: para repetir un pedido, usa «Nuevo pedido» → Repetición.</p></div>' +
      '<div class="ga-buscar"><input id="ga-q" type="search" placeholder="Busca tu cliente por nombre o número…" autocomplete="off"><div id="ga-lista" class="ga-lista"></div></div>' +
      '<div id="ga-cli" class="ga-cli" style="display:none"></div>' +
      '<div id="ga-final" class="ga-final" style="display:none"></div>' +
      '<div id="ga-aviso" class="mu-aviso" style="display:none"></div>' +
      '<div id="ga-sug" class="mu-sug"></div>' +
      '<div id="ga-filtros" class="mu-f" style="display:none">' +
        '<div class="mu-fechas"><select id="ga-modelo"></select><select id="ga-tipo"></select></div>' +
        '<div class="mu-fechas"><div><span class="field-hint">Desde</span><input id="ga-f1" type="date"></div><div><span class="field-hint">Hasta</span><input id="ga-f2" type="date"></div></div>' +
      '</div>' +
      '<p id="ga-info" class="field-hint"></p>' +
      '<div id="ga-grid" class="mu-grid ga-grid"></div>' +
      '<button type="button" id="ga-mas" class="btn-add-producto" style="display:none"></button>';
    ap.parentNode.insertBefore(s, ap);
    const v = el('div'); v.id = 'ga-visor'; v.style.display = 'none';
    v.innerHTML = '<div class="ga-visor-card"><button type="button" id="ga-cerrar" aria-label="Cerrar">×</button><img id="ga-img" alt=""><div id="ga-det"></div></div>';
    document.body.appendChild(v);
    v.onclick = e => { if (e.target === v) cerrarVisor(); };
    $('ga-cerrar').onclick = cerrarVisor;
    document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarVisor(); });
    $('ga-q').addEventListener('input', pintarLista);
    $('ga-q').addEventListener('focus', pintarLista);
    ['ga-modelo', 'ga-tipo', 'ga-f1', 'ga-f2'].forEach(i => $(i).addEventListener('input', () => { mostrados = PAGINA; pintar(); }));
    $('ga-mas').onclick = () => { mostrados += PAGINA; pintar(); };
    document.addEventListener('click', e => { if (!e.target.closest('.ga-buscar')) $('ga-lista').style.display = 'none'; });
  }

  // ───────── Elegir cliente ─────────
  function pintarLista() {
    const q = API().sinAcentos($('ga-q').value.trim());
    const box = $('ga-lista'); box.innerHTML = '';
    const ok = clientes().filter(c => !q || API().sinAcentos(c.nombre).includes(q) || c.numero.includes(q.replace(/^0+/, '') || '§')).slice(0, 10);
    if (!ok.length) { box.append(el('div', 'ga-vacio', 'Ninguno de tus clientes coincide.')); box.style.display = 'block'; return; }
    ok.forEach(c => {
      const b = el('button', 'ga-op'); b.type = 'button';
      b.append(el('span', null, c.nombre), el('small', null, c.numero ? 'Cliente ' + c.numero : 'sin número'));
      b.onclick = () => elegirCliente(c);
      box.append(b);
    });
    box.style.display = 'block';
  }
  async function elegirCliente(c) {
    cli = c; finalElegido = ''; $('ga-lista').style.display = 'none'; $('ga-q').value = '';
    const box = $('ga-cli'); box.innerHTML = ''; box.style.display = 'flex';
    const quitar = el('button', 'mu-quitar', 'Cambiar'); quitar.type = 'button';
    quitar.onclick = () => { cli = null; box.style.display = 'none'; $('ga-final').style.display = 'none'; limpiar(); $('ga-q').focus(); };
    box.append(el('b', null, c.nombre), el('span', null, c.numero ? '· cliente ' + c.numero : ''), quitar);
    await API().cargarDatos();
    const rv = API().revendedorDe(c.nombre, c.numero), fin = $('ga-final');
    if (rv) {
      const r = API().revendedores()[rv];
      fin.style.display = 'block'; fin.innerHTML = '';
      fin.append(el('label', null, 'Este cliente trabaja con revendedor: elige el cliente final'));
      const sel = el('select'); sel.id = 'ga-final-sel';
      sel.innerHTML = '<option value="">— Elegir cliente final —</option>' + r.clientes.map(e => '<option value="' + e.nombre.replace(/"/g, '&quot;') + '">' + e.nombre.replace(/</g, '&lt;') + '</option>').join('');
      sel.onchange = () => { finalElegido = sel.value; if (finalElegido) cargar(finalElegido, ''); else limpiar(); };
      fin.append(sel);
      limpiar(true);
    } else { fin.style.display = 'none'; fin.innerHTML = ''; cargar(c.nombre, c.numero); }
  }
  function limpiar(esperando) {
    RES = null; DATA = []; SUG = new Set();
    $('ga-grid').innerHTML = ''; $('ga-mas').style.display = 'none'; $('ga-filtros').style.display = 'none';
    $('ga-aviso').style.display = 'none'; $('ga-sug').innerHTML = '';
    $('ga-info').textContent = esperando ? 'Elige arriba el cliente final para ver sus diseños.' : '';
  }

  // ───────── Buscar y pintar ─────────
  async function cargar(nombre, numero) {
    $('ga-info').textContent = 'Buscando diseños…';
    RES = await API().buscar(nombre, numero); SUG = new Set(); mostrados = PAGINA;
    ['ga-f1', 'ga-f2'].forEach(i => $(i).value = '');
    const av = $('ga-aviso');
    const aviso = numero && RES.propios && RES.etiquetas.length ? 'Hay diseños con el mismo nombre en otras carpetas (' + RES.etiquetas.join(', ') + '). Comprueba que son del mismo cliente.' : '';
    av.style.display = aviso ? 'block' : 'none'; av.textContent = aviso;
    recomponer();
  }
  function recomponer() {
    const ids = new Set(RES.base.map(d => d.id)), extra = [];
    SUG.forEach(a => API().extra(a).forEach(d => { if (!ids.has(d.id)) { ids.add(d.id); extra.push(d); } }));
    DATA = RES.base.concat(extra);
    const box = $('ga-sug'); box.innerHTML = '';
    if (RES.sugerencias.length) {
      box.append(el('span', null, '¿Quizás es…?'));
      RES.sugerencias.forEach(a => {
        const b = el('button', SUG.has(a) ? 'on' : '', API().titulo(a)); b.type = 'button';
        b.onclick = () => { SUG.has(a) ? SUG.delete(a) : SUG.add(a); mostrados = PAGINA; recomponer(); };
        box.append(b);
      });
    }
    const cuenta = k => { const c = {}; DATA.forEach(d => { if (d[k]) c[d[k]] = (c[d[k]] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1]); };
    const opts = (arr, todos, actual) => '<option value="">' + todos + '</option>' + arr.map(([k, n]) => '<option value="' + k + '"' + (k === actual ? ' selected' : '') + '>' + k + ' (' + n + ')</option>').join('');
    const m0 = $('ga-modelo').value, t0 = $('ga-tipo').value;
    $('ga-modelo').innerHTML = opts(cuenta('_m'), 'Todos los modelos', m0);
    $('ga-tipo').innerHTML = opts(cuenta('_t'), 'Todos los tipos de caja', t0);
    pintar();
  }
  function pintar() {
    const f1 = $('ga-f1').value ? new Date($('ga-f1').value + 'T00:00:00').getTime() / 1000 : 0;
    const f2 = $('ga-f2').value ? new Date($('ga-f2').value + 'T23:59:59').getTime() / 1000 : 0;
    const mo = $('ga-modelo').value, ti = $('ga-tipo').value;
    const out = DATA.filter(d => (!mo || d._m === mo) && (!ti || d._t === ti) && (!f1 || d.mod >= f1) && (!f2 || d.mod <= f2))
      .sort((x, y) => ((x.old === 'montse') - (y.old === 'montse')) || (y.mod - x.mod));   // más nuevo primero; los de Montse al final
    const hay = DATA.length > 0;
    $('ga-filtros').style.display = hay ? '' : 'none';
    const grid = $('ga-grid'); grid.innerHTML = '';
    out.slice(0, mostrados).forEach(d => {
      const card = el('div', 'mu-card');
      const img = el('img'); API().ponerImagen(img, d, 320); img.alt = ''; img.loading = 'lazy';
      card.append(img, el('div', 'mu-n', d.nombre.replace(/\.pdf$/i, '')));
      card.append(el('div', 'mu-m', API().fmtFecha(d.mod) + ' · ' + medidas(d)));
      if (d._o) card.append(el('span', 'mu-b mu-via', d._o));
      if (d.old === 'montse') card.append(el('span', 'mu-b mu-old', 'Antiguo · Montse'));
      else if (d.old === 'antiguos') card.append(el('span', 'mu-b mu-old', 'Carpeta antiguos'));
      card.onclick = () => abrirVisor(d);
      grid.append(card);
    });
    $('ga-info').textContent = hay
      ? out.length + ' diseño' + (out.length === 1 ? '' : 's') + (out.length !== DATA.length ? ' (de ' + DATA.length + ')' : '') + ' · del más nuevo al más antiguo'
      : 'No se han encontrado diseños de «' + (finalElegido || (cli && cli.nombre) || '') + '».' + (RES && RES.sugerencias.length ? ' Mira si es alguno de los de arriba.' : '');
    if (hay && !out.length) grid.append(el('p', 'field-hint', 'Ningún diseño con estos filtros.'));
    const resto = out.length - mostrados, mas = $('ga-mas');
    mas.style.display = resto > 0 ? 'block' : 'none'; mas.textContent = 'Ver ' + Math.min(PAGINA, resto) + ' más (' + resto + ' sin enseñar)';
  }
  const medidas = d => d.med ? d.med.filter(Boolean).join(' × ') + ' mm' + (d.cm ? ' (venía en cm)' : '') : 'sin medidas en el nombre';

  // ───────── Visor grande ─────────
  function abrirVisor(d) {
    API().ponerImagen($('ga-img'), d, 900);
    const det = $('ga-det'); det.innerHTML = '';
    det.append(el('b', null, d.nombre.replace(/\.pdf$/i, '')),
      el('div', null, 'Fecha: ' + API().fmtFecha(d.mod)), el('div', null, 'Medidas: ' + medidas(d)));
    if (d._t) det.append(el('div', null, 'Tipo: ' + d._t + (d._m ? ' · ' + d._m : '')));
    if (d._o) det.append(el('div', null, 'Origen: ' + d._o));
    $('ga-visor').style.display = 'flex'; document.body.style.overflow = 'hidden';
  }
  function cerrarVisor() { const v = $('ga-visor'); if (v && v.style.display !== 'none') { v.style.display = 'none'; document.body.style.overflow = ''; } }

  // ───────── La pestaña ─────────
  function montarPestana() {
    const tabs = $('area-tabs');
    if (!tabs || $('tab-disenos')) return;
    const b = el('button', 'area-tab', 'Diseños'); b.type = 'button'; b.id = 'tab-disenos';
    b.onclick = () => window.mostrarVista('disenos');
    tabs.appendChild(b);
  }
  function iniciar() {
    if (!$('area-pedidos') || !$('area-tabs') || typeof window.mostrarVista !== 'function' || !API()) { return false; }
    montar(); montarPestana();
    const _mv = window.mostrarVista;
    window.mostrarVista = function (v) {
      const dis = v === 'disenos';
      $('area-galeria').style.display = dis ? 'block' : 'none';
      $('tab-disenos').classList.toggle('activa', dis);
      if (!dis) { _mv(v); return; }
      ['tab-nuevo', 'tab-pedidos'].forEach(i => $(i).classList.remove('activa'));
      document.querySelector('.container').style.display = 'none';
      $('progress-bar').style.display = 'none';
      $('area-pedidos').style.display = 'none';
      document.body.classList.add('vista-pedidos');
      window.scrollTo({ top: 0 });
      pintarLista(); $('ga-lista').style.display = 'none';
    };
    return true;
  }
  if (!iniciar()) window.addEventListener('load', iniciar);
  window.galeriaDisenos = { elegirCliente, abrirVisor };
})();
