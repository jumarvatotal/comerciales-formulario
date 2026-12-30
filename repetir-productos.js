/* Repetir: se eligen las cajas ANTES de entrar en el presupuesto, de uno o de varios pedidos del cliente.
   Lo elegido se presenta al formulario como si fuera un pedido anterior, así que el resumen, la revisión y el envío no cambian. */
(function () {
  const $ = id => document.getElementById(id);
  const copia = x => JSON.parse(JSON.stringify(x));
  const el = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto !== undefined) e.textContent = texto; return e; };

  // Una tapa y la base que va justo detrás se eligen juntas
  function agrupar(productos) {
    const grupos = [];
    for (let i = 0; i < productos.length; i++) {
      const p = productos[i], s = productos[i + 1];
      const pareja = p.baseElegida && p.baseElegida !== 'Sin base' && s && s.pieza === 'Base' && s.formato === p.formato;
      grupos.push(pareja ? [p, s] : [p]);
      if (pareja) i++;
    }
    return grupos;
  }

  const nombre = grupo => grupo.map(p => {
    const medidas = [p.largo, p.ancho, p.alto].filter(Boolean).join(' × ');
    return [FORMATO_LABEL[p.formato] || p.formato, p.modelo, p.pieza].filter(Boolean).join(' · ')
      + (medidas ? ` — ${medidas} mm` : '') + (p.cantidad ? ` · ${p.cantidad} uds.` : '');
  }).join('  +  ');

  // La misma caja = todo igual (también observaciones, empaquetado y campaña). Solo puede variar la cantidad.
  const huella = grupo => JSON.stringify(grupo.map(p => Object.keys({ campana: '', ...p }).filter(k => k !== 'cantidad').sort()
    .map(k => [k, String(k === 'campana' ? p[k] || 'No' : JSON.stringify(p[k] ?? '')).trim().toLowerCase()])
    .filter(([, v]) => v !== '""' && v !== '[]')));

  // Los pedidos llegan del más reciente al más antiguo: de cada caja se queda la primera que aparece.
  // Dos cajas iguales dentro de un mismo pedido se respetan: pueden ser dos diseños distintos.
  function sinRepetir(pedidos) {
    const vistas = new Set(), res = [];
    pedidos.forEach(pedido => {
      const enEste = {};
      agrupar(pedido.datos.productos || []).forEach(grupo => {
        const h = huella(grupo), clave = h + '#' + (enEste[h] = (enEste[h] || 0) + 1);
        if (!vistas.has(clave)) { vistas.add(clave); res.push({ pedido, grupo }); }
      });
    });
    return res;
  }

  // Una casilla por caja, todas sin marcar
  function casillas(pedidos, alCambiar) {
    const caja = el('div', 'rs-cajas');
    sinRepetir(pedidos).forEach(({ pedido, grupo }) => {
      const fila = el('label', 'rs-fila'), c = el('input'), texto = el('span');
      c.type = 'checkbox'; c.onchange = alCambiar;
      c.rs = { pedido, grupo };
      texto.append(el('b', null, nombre(grupo) + (grupo.some(p => p.campana && p.campana !== 'No') ? '  ·  CAMPAÑA' : '')));
      const notas = grupo.map(p => p.observaciones).filter(Boolean).join(' · ');
      if (notas) texto.append(el('small', null, notas));
      texto.append(el('small', null, (pedido.fecha ? 'Última vez: ' + pedido.fecha + ' · ' : '') + 'pedido ' + pedido.id));
      fila.append(c, texto);
      caja.append(fila);
    });
    return caja;
  }

  const elegidas = raiz => Array.from(raiz.querySelectorAll('.rs-fila input:checked')).map(c => c.rs);
  function rotular(boton, raiz) {
    const n = elegidas(raiz).length;
    boton.disabled = !n;
    boton.textContent = !n ? 'Marca las cajas que quieres repetir' : n === 1 ? 'Repetir 1 caja seleccionada' : `Repetir ${n} cajas seleccionadas`;
  }

  // Un solo «pedido anterior» con lo elegido; los datos de entrega salen del primero
  function juntar(eleccion) {
    const ids = [...new Set(eleccion.map(x => x.pedido.id))];
    return { id: ids.join(' + '), version: 1, datos: { ...copia(eleccion[0].pedido.datos), productos: copia(eleccion.flatMap(x => x.grupo)).map(({ campana, ...p }) => p) } };
  }

  // ───────── 1) En «Nuevo pedido» → «Repetición» ─────────
  function repetirElegidas() {
    const lista = $('lista-repeticion'), eleccion = elegidas(lista);
    if (!eleccion.length) return;
    const i = pedidosPrevios.push(juntar(eleccion)) - 1;
    const confirmar = window.confirm; window.confirm = () => true;   // ya se ha elegido caja por caja
    try { rellenarDesdePedido(i); } finally { window.confirm = confirmar; pedidosPrevios.splice(i, 1); }
  }

  function prepararLista() {
    const lista = $('lista-repeticion'), panel = $('panel-repeticion');
    let boton = $('rs-boton');
    const tarjetasPedido = Array.from(lista.children).filter(c => c.querySelector('button'));
    if (lista.querySelector('.rs-cajas')) return;
    if (!tarjetasPedido.length || tarjetasPedido.length !== pedidosPrevios.length) { boton?.remove(); return; }
    if (!boton) {
      boton = el('button', 'rs-repetir'); boton.id = 'rs-boton'; boton.type = 'button';
      boton.onclick = repetirElegidas;
      panel.append(boton);
    }
    const fichas = el('details', 'rs-fichas');
    fichas.append(el('summary', null, 'Descargar la ficha de un pedido anterior'));
    pedidosPrevios.forEach((p, i) => {
      const b = el('button', 'rs-ficha', `${p.id} · ${p.fecha}`);
      b.type = 'button'; b.onclick = () => descargarFichaPedido(i);
      fichas.append(b);
    });
    lista.textContent = '';
    lista.append(casillas(pedidosPrevios, () => rotular(boton, lista)), fichas);
    panel.querySelector('.field-hint').textContent = 'Marca las cajas que quieres repetir. Pueden ser de pedidos distintos.';
    rotular(boton, lista);
  }

  const cargarOriginal = window.cargarPedidosPrevios;
  window.cargarPedidosPrevios = async function () {
    $('rs-boton')?.remove();
    await cargarOriginal.apply(this, arguments);
    prepararLista();
  };

  // ───────── 2) En «Mis pedidos» → «Repetir» ─────────
  function ventana(pedidos) {
    return new Promise(resolver => {
      const fondo = el('div', 'rs-fondo'), hoja = el('div', 'rs-hoja'), lista = el('div'), fila = el('div', 'rs-botones');
      const si = el('button', 'rs-repetir'), no = el('button', 'rs-cancelar', 'Cancelar');
      si.type = no.type = 'button';
      const cerrar = valor => { fondo.remove(); resolver(valor); };
      lista.append(casillas(pedidos, () => rotular(si, lista)));
      si.onclick = () => cerrar(elegidas(lista));
      no.onclick = () => cerrar(null);
      fila.append(no, si);
      hoja.append(el('h3', null, '¿Qué cajas quieres repetir?'), el('p', null, 'Puedes marcar cajas de pedidos distintos de este cliente.'), lista, fila);
      fondo.append(hoja);
      document.body.append(fondo);
      rotular(si, lista);
    });
  }

  const abrirOriginal = window.abrirPedidoDesdeLista;
  window.abrirPedidoDesdeLista = async function (id, modo, btn) {
    if (modo !== 'repetir') return abrirOriginal.apply(this, arguments);
    const txt = btn.textContent;
    btn.disabled = true; btn.textContent = 'Cargando...';
    let pedidos;
    try {
      const r = await pedirDetalle(id);
      if (!r.ok) throw new Error(r.error || 'No se encontró el pedido.');
      const primero = { id: r.pedido.id, datos: r.pedido.datos || {} };
      pedidos = [primero];
      const num = String(primero.datos.numeroCliente || '').trim();
      if (num) {
        const otros = await (await fetch(APPS_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: 'pedidosCliente', codigo: codigoActual, numeroCliente: num }) })).json();
        if (otros.ok) {
          // En orden de fecha; el pulsado va al final si es más antiguo que los 10 que devuelve el sistema
          const recientes = (otros.pedidos || []).filter(p => p.datos);
          pedidos = recientes.some(p => p.id === primero.id) ? recientes : [...recientes, primero];
        }
      }
    } catch (e) {
      alert('No se pudieron cargar las cajas: ' + e.message);
      return;
    } finally {
      btn.disabled = false; btn.textContent = txt;
    }
    const eleccion = await ventana(pedidos);
    if (!eleccion) return;
    const detalleOriginal = window.pedirDetalle;
    window.pedirDetalle = async () => ({ ok: true, pedido: juntar(eleccion) });
    try { await abrirOriginal.call(this, id, modo, btn); } finally { window.pedirDetalle = detalleOriginal; }
  };
})();
