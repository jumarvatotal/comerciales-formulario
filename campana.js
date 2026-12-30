/* «¿Es una caja de campaña?»: Sí o No en cada caja (también al repetir); si es que sí, hay que elegir cuál. */
(function () {
  const el = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto !== undefined) e.textContent = texto; return e; };
  const tarjetas = () => Array.from(document.querySelectorAll('#productos-container .producto-card'));
  const sinCambios = () => modoPedido?.tipo === 'repetir' && !!modoPedido.datos && respuestaRepeticion() !== 'Con cambios';

  const NINGUNA = 'No';
  const CAMPANAS = ['Navidad', 'Reyes', 'San Valentín', 'Pascua', 'San Juan', 'Panellets'];

  // Primero Sí / No; las campañas solo salen al decir que sí
  function grupoCampana(valor, alElegir) {
    const g = el('div', 'cp-grupo');
    const sino = el('div', 'sino-group cp-sino'), lista = el('div', 'sino-group cp-lista');
    lista.style.flexWrap = 'wrap';
    lista.style.marginTop = '10px';
    const boton = (grupo, v, texto, alPulsar) => {
      const b = el('button', 'sino-btn', texto);
      b.type = 'button';
      b.dataset.valor = v;
      b.onclick = alPulsar;
      grupo.append(b);
    };
    boton(sino, 'Sí', 'Sí', () => { if (!CAMPANAS.includes(respuesta(g))) { marcar(g, 'Sí'); alElegir?.(''); } });
    boton(sino, NINGUNA, 'No', () => { marcar(g, NINGUNA); alElegir?.(NINGUNA); });
    CAMPANAS.forEach(v => boton(lista, v, v, () => { marcar(g, v); alElegir?.(v); }));
    g.append(sino, lista);
    marcar(g, valor);
    return g;
  }
  function marcar(g, valor) {
    const si = valor === 'Sí' || CAMPANAS.includes(valor);
    g.querySelectorAll('.cp-sino .sino-btn').forEach(b => b.classList.toggle('active', b.dataset.valor === (si ? 'Sí' : valor)));
    g.querySelectorAll('.cp-lista .sino-btn').forEach(b => b.classList.toggle('active', b.dataset.valor === valor));
    g.querySelector('.cp-lista').style.display = si ? '' : 'none';
    fallo(g, false);
  }
  const fallo = (g, hay) => [g, ...g.querySelectorAll('.sino-group')].forEach(x => x.classList.toggle('error', hay));
  // '' mientras falte algo: sin contestar, o «Sí» sin elegir campaña
  const respuesta = g => {
    if (g?.querySelector('.cp-sino .sino-btn.active')?.dataset.valor === NINGUNA) return NINGUNA;
    return g?.querySelector('.cp-lista .sino-btn.active')?.dataset.valor || '';
  };
  // ───────── En cada caja ─────────
  function ponerPregunta(card) {
    if (card.querySelector('.p-campana')) return;
    const campo = el('div', 'field p-campana');
    const titulo = el('label', null, '¿Es una caja de campaña? ');
    titulo.append(el('span', 'req', '*'));
    campo.append(titulo, grupoCampana(''));
    card.querySelector('.p-cantidad').closest('.field').before(campo);
  }
  const grupoDe = card => card.querySelector('.p-campana .cp-grupo');

  const crearOriginal = window.crearTarjetaProducto;
  window.crearTarjetaProducto = function () {
    const card = crearOriginal.apply(this, arguments);
    ponerPregunta(card);
    return card;
  };
  const rellenarOriginal = window.rellenarProducto;
  window.rellenarProducto = function (card, p) {
    rellenarOriginal.apply(this, arguments);
    ponerPregunta(card);
    if (p.campana) marcar(grupoDe(card), p.campana);
  };
  const recogerOriginal = window.recogerDatosProducto;
  window.recogerDatosProducto = function (card) {
    const d = recogerOriginal.apply(this, arguments);
    // La base que va unida a una tapa es de la misma campaña que la tapa
    const tapa = card.classList.contains('base-vinculada') && document.getElementById('producto-' + card.dataset.tapaId);
    d.campana = respuesta(grupoDe(tapa || card));
    return d;
  };

  // ───────── Al repetir sin cambios: las cajas no se ven, se pregunta debajo del resumen ─────────
  const bloqueoOriginal = window.aplicarBloqueo;
  window.aplicarBloqueo = function () {
    bloqueoOriginal.apply(this, arguments);
    const resumen = document.getElementById('rep-resumen');
    if (!resumen || !sinCambios()) return;
    const caja = el('div', 'cp-repetir');
    modoPedido.datos.productos.forEach((p, i) => {
      const fila = el('div', 'field');
      const titulo = el('label', null, `Caja ${i + 1} (${p.largo} × ${p.ancho} × ${p.alto}): ¿es de campaña? `);
      titulo.append(el('span', 'req', '*'));
      fila.append(titulo, grupoCampana(p.campana || '', v => { p.campana = v; const card = tarjetas()[i]; if (card) marcar(grupoDe(card), v); }));
      caja.append(fila);
    });
    resumen.append(caja);
  };

  // ───────── Sin contestar no se envía ─────────
  const validarOriginal = window.validarFormulario;
  window.validarFormulario = function () {
    const bien = validarOriginal.apply(this, arguments);
    let grupos = [];
    if (sinCambios()) grupos = Array.from(document.querySelectorAll('#rep-resumen .cp-grupo'));
    else grupos = tarjetas().filter(c => !c.classList.contains('base-vinculada')).map(grupoDe).filter(Boolean);
    const faltan = grupos.filter(g => !respuesta(g));
    faltan.forEach(g => fallo(g, true));
    if (bien && faltan.length) faltan[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    return bien && !faltan.length;
  };

  // ───────── Se ve en la revisión antes de enviar, ─────────
  const enviarOriginal = window.submitForm;
  window.submitForm = async function () {
    await enviarOriginal.apply(this, arguments);
    const hoja = document.querySelector('.ac-hoja');
    if (!hoja || hoja.querySelector('.cp-dato')) return;
    const productos = sinCambios() ? modoPedido.datos.productos : window.recogerDatos().productos;
    const medidas = Array.from(hoja.querySelectorAll('.ac-dato')).filter(f => f.querySelector('span').textContent === 'Cantidad');
    medidas.forEach((f, i) => {
      const fila = el('div', 'ac-dato cp-dato');
      const v = productos[i]?.campana;
      const dato = el('b', null, v === NINGUNA ? 'No es de campaña' : v || '—');
      fila.append(el('span', null, 'Campaña'), dato);
      f.after(fila);
    });
  };

  tarjetas().forEach(ponerPregunta);
})();
