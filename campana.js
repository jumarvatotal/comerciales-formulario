/* «¿De qué campaña es?»: hay que elegir en cada caja (una campaña o «No es de campaña»), también al repetir un pedido. */
(function () {
  const el = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto !== undefined) e.textContent = texto; return e; };
  const tarjetas = () => Array.from(document.querySelectorAll('#productos-container .producto-card'));
  const sinCambios = () => modoPedido?.tipo === 'repetir' && !!modoPedido.datos && respuestaRepeticion() !== 'Con cambios';

  const NINGUNA = 'No';
  const CAMPANAS = ['Navidad', 'Reyes', 'San Valentín', 'Pascua', 'San Juan', 'Panellets'];

  function grupoCampana(valor, alElegir) {
    const g = el('div', 'sino-group cp-grupo');
    g.style.flexWrap = 'wrap';
    [...CAMPANAS, NINGUNA].forEach(v => {
      const b = el('button', 'sino-btn' + (valor === v ? ' active' : ''), v === NINGUNA ? 'No es de campaña' : v);
      b.type = 'button';
      b.dataset.valor = v;
      b.onclick = () => { marcar(g, v); alElegir?.(v); };
      g.append(b);
    });
    return g;
  }
  function marcar(g, valor) {
    g.querySelectorAll('.sino-btn').forEach(b => b.classList.toggle('active', b.dataset.valor === valor));
    g.classList.remove('error');
  }
  const respuesta = g => g?.querySelector('.sino-btn.active')?.dataset.valor || '';

  // ───────── En cada caja ─────────
  function ponerPregunta(card) {
    if (card.querySelector('.p-campana')) return;
    const campo = el('div', 'field p-campana');
    const titulo = el('label', null, '¿De qué campaña es la caja? ');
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
      const titulo = el('label', null, `Caja ${i + 1} (${p.largo} × ${p.ancho} × ${p.alto}): ¿de qué campaña es? `);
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
    faltan.forEach(g => g.classList.add('error'));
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
