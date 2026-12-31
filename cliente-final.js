/* Repeticiones: cliente final de los revendedores + envío directo + resumen final.
   El comercial YA NO elige diseño: al enviar una repetición el pedido sale directo y el PC de diseño busca la caja
   por cliente y medidas (MUESTRAS_PC\buscar_caja.py) para el PDF de la compañera.
   Clientes que trabajan con revendedor (lista confirmada): se elige el «cliente final» y con su nombre se busca la caja. */
(function () {
  const VER = ((document.currentScript && document.currentScript.src.match(/[?&]v=(\d+)/)) || [])[1] || Date.now();
  let REV = {}, REV_NOMBRES = {}, SIN = {}, datosListos = null;
  const $ = id => document.getElementById(id);
  const sinAcentos = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  // Mismo criterio que al preparar el catálogo: sin números delante, acentos ni «S.L.»
  const limpia = s => sinAcentos(s).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(\d+(\s+|$))+/, '').replace(/\b(s l|sl|s a|sa|slu)\b/g, ' ').replace(/\s+/g, ' ').trim();
  function el(tag, cls, texto) { const e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; }

  // Lista de revendedores y sus clientes finales (no lleva ningún diseño)
  function cargarDatos() {
    if (!datosListos) datosListos = (async () => {
      try { const rj = await (await fetch('muestras/revendedores_total.json?v=' + VER)).json(); REV = rj.revendedores || {}; SIN = rj.sinonimos || {}; }
      catch (e) { REV = {}; SIN = {}; }
      Object.entries(REV).forEach(([num, r]) => (r.alias || []).forEach(a => { REV_NOMBRES[a] = num; }));
    })();
    return datosListos;
  }

  // ───────── Cliente final ─────────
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
    const rv = revendedorDe(nombre, numero || ''), wrap = $('cf-field');
    if (rv) {
      $('cf-final').innerHTML = '<option value="">— Elegir cliente final —</option>' +
        // El revendedor también compra para sí: viaja en el mismo campo y el PC de diseño busca solo sus cajas
        '<option value="PEDIDO PROPIO">Para ' + String(nombre).replace(/</g, '&lt;') + ' (pedido propio)</option>' +
        REV[rv].clientes.map(e => '<option value="' + e.nombre.replace(/"/g, '&quot;') + '">' + e.nombre.replace(/</g, '&lt;') + '</option>').join('') +
        '<option value="__otro">Otro cliente final…</option>';
      $('cf-otro').style.display = 'none'; $('cf-otro').value = '';
      $('cf-final').classList.remove('error');
      wrap.style.display = 'block';
    } else {
      wrap.style.display = 'none'; $('cf-final').innerHTML = '';
    }
  }
  $('cf-final').addEventListener('change', () => {
    const v = $('cf-final').value;
    $('cf-final').classList.remove('error');
    $('cf-otro').style.display = v === '__otro' ? 'block' : 'none';
    if (v !== '__otro') $('cf-otro').value = '';
  });

  // ───────── Enviar ─────────
  function esRepeticion() {
    const b = document.querySelector('.tipo-btn-sm.active .tipo-label-sm');
    return !!(b && b.textContent.trim() === 'Repetición') || (typeof modoPedido !== 'undefined' && modoPedido && modoPedido.tipo === 'repetir');
  }
  const _submit = window.submitForm;
  window.submitForm = async function () {
    if (esRepeticion()) {
      const cfVisible = $('cf-field') && $('cf-field').style.display !== 'none';
      if (cfVisible && !clienteFinalActual()) {      // falta el cliente final
        $('cf-final').classList.add('error');
        $('cf-field').scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
    return _submit();
  };

  const _selCli = window.seleccionarCliente;
  window.seleccionarCliente = function (c) {
    _selCli(c);
    const num = /^\d{1,4}$/.test(String(c.numeroCliente || '').trim()) ? String(c.numeroCliente).trim().padStart(4, '0') : '';
    elegirClientePedido(c.nombreComercial || c.cliente || '', num);
  };
  const _cambiar = window.cambiarCliente;
  if (_cambiar) window.cambiarCliente = function () { _cambiar(); $('cf-field').style.display = 'none'; };

  // El pedido lleva el cliente final y la marca de «muestra automática» (la caja la busca el PC de diseño)
  const _recoger = window.recogerDatos;
  if (_recoger) window.recogerDatos = function () {
    const d = _recoger();
    d.clienteFinal = clienteFinalActual();
    if (esRepeticion()) { d.muestraElegida = null; d.muestraAuto = true; }
    return d;
  };

  // ───────── Pantalla final: resumen de lo enviado ─────────
  let ULTIMO = null;
  const _fetch = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    try {
      if (opts && opts.method === 'POST' && typeof opts.body === 'string') {
        const j = JSON.parse(opts.body);
        if (!j.accion && Array.isArray(j.productos)) ULTIMO = j;      // es el envío del pedido
      }
    } catch (e) { /* no es JSON: sigue su camino */ }
    return _fetch(url, opts);
  };
  const NOMBRES_DEST = { abel: 'Abel (ofitec)', rafa: 'Rafa (comercial)' };
  function pintarResumen() {
    const ss = $('success-screen');
    let r = $('mu-resumen'); if (r) r.remove();
    r = el('div'); r.id = 'mu-resumen';
    const dest = (ULTIMO && ULTIMO.destinos && ULTIMO.destinos.length ? ULTIMO.destinos : []).map(x => NOMBRES_DEST[x] || x).join(' y ') || '—';
    const fila = txt => { const f = el('div', 'mu-fila'); f.append(el('span', 'mu-ok', '✓')); f.append(el('div', null, txt)); return f; };
    r.append(el('h3', null, 'Esto es lo que se ha enviado'));
    r.append(fila('Pedido y ficha técnica en PDF → ' + dest));
    if (ULTIMO && ULTIMO.muestraAuto) r.append(fila('El próximo día laborable a las 6:30 se avisará a tu compañera para que prepare la muestra de este pedido.'));
    ss.insertBefore(r, ss.querySelector('button'));
  }
  new MutationObserver(() => { if ($('success-screen').classList.contains('show')) pintarResumen(); })
    .observe($('success-screen'), { attributes: true, attributeFilter: ['class'] });
})();
