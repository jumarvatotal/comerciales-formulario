/* CAMBIO DE RESPONSABLE (Abel / Rafa) — se carga DESPUÉS del script del formulario; no modifica su código, solo lo envuelve.
   · Al abrir un pedido desde «Mis pedidos» (repetir / editar) o al repetir uno anterior, el destinatario NO se hereda: hay que elegirlo de nuevo.
   · Si el destinatario es distinto del normal (nuevo pedido) o del que tenía el pedido (editar), se pregunta «¿seguro?» antes de enviar.
   · Al EDITAR un pedido y pasarlo a otra persona se pide el motivo y el servidor avisa por correo a quien lo recibe, a quien lo deja y a Adrián. */
(function () {
  'use strict';
  const NOMBRES = { abel: 'Abel (ofitec)', rafa: 'Rafa (comercial)' };
  const POR_DEFECTO = ['abel'];
  let destinoOriginal = null;      // destinos que tenía el pedido que se está editando/repitiendo (null = pedido nuevo)

  const marcados = () => ['abel', 'rafa'].filter(k => document.getElementById('dest-' + k)?.checked);
  const texto = lista => lista.length ? lista.map(k => NOMBRES[k]).join(' y ') : 'nadie';
  const igual = (a, b) => a.slice().sort().join() === b.slice().sort().join();

  function aviso(msg) {
    let a = document.getElementById('cr-aviso');
    const caja = document.getElementById('dest-abel')?.closest('.field');
    if (!caja) return;
    if (!a) { a = document.createElement('div'); a.id = 'cr-aviso'; caja.appendChild(a); }
    a.textContent = msg || ''; a.style.display = msg ? '' : 'none';
  }

  // ── al abrir un pedido anterior: se vacía la elección y se avisa ──
  function vaciarElección(d) {
    destinoOriginal = (d && d.destinos && d.destinos.length) ? d.destinos.slice() : POR_DEFECTO.slice();
    ['abel', 'rafa'].forEach(k => { const c = document.getElementById('dest-' + k); if (c) c.checked = false; });
    aviso('Elige de nuevo quién lleva este pedido. El pedido anterior lo llevaba ' + texto(destinoOriginal) + '.');
  }
  ['cargarPedidoEnFormulario', 'rellenarDesdePedido'].forEach(nombre => {
    const orig = window[nombre];
    if (typeof orig !== 'function') return;
    window[nombre] = function () {
      const r = orig.apply(this, arguments);
      let d = null;
      if (nombre === 'cargarPedidoEnFormulario') d = arguments[0];
      else { const p = (typeof pedidosPrevios !== 'undefined') ? pedidosPrevios[arguments[0]] : null; d = p && p.datos; }
      if (typeof modoPedido !== 'undefined' && modoPedido) vaciarElección(d);
      return r;
    };
  });
  const origNuevo = window.nuevoPedido;
  if (typeof origNuevo === 'function') window.nuevoPedido = function () { destinoOriginal = null; window.__cambioResp = null; aviso(''); return origNuevo.apply(this, arguments); };
  // Un pedido lo lleva UNA sola persona (Abel o Rafa), nunca las dos a la vez: al marcar una se desmarca la otra
  document.addEventListener('change', e => {
    if (!e.target || !/^dest-(abel|rafa)$/.test(e.target.id)) return;
    aviso('');
    if (e.target.checked) {
      const otro = document.getElementById(e.target.id === 'dest-abel' ? 'dest-rafa' : 'dest-abel');
      if (otro) otro.checked = false;
    }
  });

  // ── los datos del cambio viajan con el pedido (el servidor vuelve a comprobarlos con lo que tiene guardado) ──
  const origRecoger = window.recogerDatos;
  if (typeof origRecoger === 'function') window.recogerDatos = function () {
    const d = origRecoger.apply(this, arguments);
    if (window.__cambioResp) d.cambioResponsable = window.__cambioResp;
    return d;
  };

  // ── ventana de confirmación (propia: no usa los avisos del navegador) ──
  function confirmar({ titulo, mensaje, pedirMotivo }) {
    return new Promise(res => {
      const f = document.createElement('div'); f.id = 'cr-fondo';
      f.innerHTML = '<div class="cr-card" role="dialog" aria-modal="true"><h3></h3><p class="cr-msg"></p>' +
        (pedirMotivo ? '<label class="cr-lbl" for="cr-motivo">Motivo del cambio (obligatorio)</label><textarea id="cr-motivo" rows="3" placeholder="Por qué pasa a otra persona"></textarea><div class="cr-err" id="cr-err"></div>' : '') +
        '<div class="cr-bt"><button type="button" class="cr-no">Cancelar</button><button type="button" class="cr-si">Sí, estoy seguro</button></div></div>';
      f.querySelector('h3').textContent = titulo; f.querySelector('.cr-msg').textContent = mensaje;
      document.body.appendChild(f);
      const cerrar = v => { f.remove(); res(v); };
      f.querySelector('.cr-no').onclick = () => cerrar(null);
      f.querySelector('.cr-si').onclick = () => {
        if (pedirMotivo) {
          const m = f.querySelector('#cr-motivo').value.trim();
          if (m.length < 5) { f.querySelector('#cr-err').textContent = 'Escribe el motivo (mínimo 5 letras).'; return; }
          cerrar(m);
        } else cerrar('');
      };
      (f.querySelector('#cr-motivo') || f.querySelector('.cr-si')).focus();
    });
  }

  // ── «Cambiar de responsable» desde «Mis pedidos» (SIN editar el pedido) ──
  // Pregunta quién lo lleva ahora, pide el motivo y «¿Seguro?»; el servidor cambia el pedido guardado y avisa por correo
  // a quien lo recibe, a quien lo deja y a Adrián.
  window.cambiarResponsableDesde = async function (p, btn) {
    // El menú se abre al instante; mientras se lee el pedido (y se prepara su ficha) los botones esperan
    let actuales = ['abel'], fichaPdf = '';
    const f = document.createElement('div'); f.id = 'cr-fondo';
    f.innerHTML = '<div class="cr-card" role="dialog" aria-modal="true"><h3>Cambiar de responsable</h3><p class="cr-msg">Cargando el pedido…</p>' +
      '<div id="cr-opciones"></div>' +
      '<label class="cr-lbl" for="cr-motivo">Motivo</label><textarea id="cr-motivo" rows="2" placeholder="Por qué cambia"></textarea>' +
      '<div class="cr-err" id="cr-err"></div><div class="cr-bt"><button type="button" class="cr-no">Cancelar</button><button type="button" class="cr-si" disabled>Cambiar</button></div></div>';
    document.body.appendChild(f);
    const err = f.querySelector('#cr-err'), si = f.querySelector('.cr-si');
    f.querySelector('.cr-no').onclick = () => f.remove();
    try {
      const r = await (await fetch(APPS_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: 'detallePedido', codigo: codigoActual || leerCodigo(), id: p.id }) })).json();
      if (!r.ok) throw new Error(r.error || 'No se encontró el pedido.');
      const d = (r.pedido && r.pedido.datos) || {};
      if (d.destinos && d.destinos.length) actuales = d.destinos.slice();
      // La ficha técnica en PDF viaja con el cambio para que el servidor la adjunte al correo de quien lo recibe
      try { d.fechaPedido = r.pedido.fecha; fichaPdf = generarFichaPDF(d, r.pedido.id, true).output('datauristring').split(',')[1]; }
      catch (ef) { console.error('Ficha para el aviso:', ef); }
    } catch (e) {
      f.querySelector('.cr-msg').textContent = 'No se pudo leer el pedido: ' + e.message;
      return;
    }
    f.querySelector('.cr-msg').textContent = 'Pedido ' + p.id + ' · ' + (p.cliente || '') + '. Ahora lo lleva ' + texto(actuales) + '.';
    // Solo se ofrecen las opciones distintas de la actual: «Pasar a …»
    const OPC = [[['abel'], 'Pasar a Abel (ofitec)'], [['rafa'], 'Pasar a Rafa (comercial)']].filter(o => !igual(o[0], actuales));
    f.querySelector('#cr-opciones').innerHTML = OPC.map((o, i) => '<label class="cr-op"><input type="radio" name="cr-quien" value="' + o[0].join(',') + '"' + (OPC.length === 1 ? ' checked' : '') + '> ' + o[1] + '</label>').join('');
    si.disabled = false;
    const boxes = Array.from(f.querySelectorAll('input[type=radio]'));
    const elegidos = () => boxes.filter(b => b.checked).flatMap(b => b.value.split(','));
    let paso = 0;      // 0 = pide los datos, 1 = «¿Seguro?», 2 = enviando
    si.onclick = async () => {
      if (paso === 2) return;
      const sel = elegidos(), motivo = f.querySelector('#cr-motivo').value.trim();
      if (!sel.length) { err.textContent = 'Elige a quién pasa el pedido.'; return; }
      if (igual(sel, actuales)) { err.textContent = 'Ese pedido ya lo lleva ' + texto(actuales) + '.'; return; }
      if (motivo.length < 5) { err.textContent = 'Escribe el motivo (mínimo 5 letras).'; return; }
      if (paso === 0) {
        paso = 1;
        f.querySelector('h3').textContent = '¿Seguro?';
        f.querySelector('.cr-msg').textContent = 'El pedido ' + p.id + ' pasa de ' + texto(actuales) + ' a ' + texto(sel) + '. Se avisará por correo a ' + texto(sel) + ', a ' +
          (actuales.filter(k => !sel.includes(k)).length ? texto(actuales.filter(k => !sel.includes(k))) : 'quien ya lo llevaba') + ' y a Adrián.';
        si.textContent = 'Sí, estoy seguro'; err.textContent = '';
        boxes.forEach(b => b.disabled = true); f.querySelector('#cr-motivo').disabled = true;
        return;
      }
      paso = 2; si.disabled = true; si.textContent = 'Guardando...'; err.textContent = '';
      try {
        const r = await (await fetch(APPS_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: 'cambiarResponsable', codigo: codigoActual || leerCodigo(), id: p.id, destinos: sel, motivo: motivo, fichaPdf: fichaPdf }) })).json();
        if (!r.ok) throw new Error(r.error || 'No se pudo cambiar.');
        f.querySelector('h3').textContent = 'Hecho';
        f.querySelector('.cr-msg').textContent = 'Ahora lo lleva ' + texto(sel) + '.' + (r.avisado ? ' Se ha avisado por correo.' : ' OJO: el cambio está guardado pero no se pudo enviar el aviso; avisa tú a Abel, Rafa y Adrián.');
        f.querySelectorAll('.cr-lbl, .cr-op, textarea, .cr-no').forEach(x => x.remove());
        si.disabled = false; si.textContent = 'Cerrar'; si.onclick = () => f.remove();
      } catch (e) {
        paso = 1; si.disabled = false; si.textContent = 'Sí, estoy seguro'; err.textContent = e.message;
      }
    };
  };

  // ── antes de enviar ──
  const origSubmit = window.submitForm;
  if (typeof origSubmit === 'function') window.submitForm = async function () {
    window.__cambioResp = null;
    const sel = marcados();
    if (!sel.length) { aviso('Elige quién lleva el pedido: Abel, Rafa o los dos.'); document.getElementById('dest-abel').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const enModo = typeof modoPedido !== 'undefined' && modoPedido;
    const base = enModo ? (destinoOriginal || POR_DEFECTO) : POR_DEFECTO;
    if (!igual(sel, base)) {
      const editando = enModo && modoPedido.tipo === 'editar';
      const motivo = await confirmar(editando
        ? { titulo: 'Cambias quién lleva el pedido', pedirMotivo: true,
            mensaje: 'Este pedido lo llevaba ' + texto(base) + ' y pasará a ' + texto(sel) + '. Se enviará un correo a ' + texto(sel) + ', a ' + texto(base.filter(k => !sel.includes(k))) + ' y a Adrián dejando constancia. ¿Estás seguro?' }
        : { titulo: '¿Seguro que lo envías a ' + texto(sel) + '?', pedirMotivo: false,
            mensaje: enModo ? 'El pedido anterior lo llevaba ' + texto(base) + '. Este lo llevará ' + texto(sel) + '.' : 'Lo normal es que lo lleve ' + texto(base) + '. Si sigues, lo llevará ' + texto(sel) + ' (y Adrián lo recibe siempre).' });
      if (motivo === null) return;
      if (editando) window.__cambioResp = { de: base, a: sel, motivo: motivo };
    }
    return origSubmit.apply(this, arguments);
  };
})();
