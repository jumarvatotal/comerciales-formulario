/* Ayuda para no equivocarse al hacer un pedido. Nunca cambia nada solo: avisa y el comercial decide.
   1) Medidas escritas en centímetros (o mezcladas): las pasa a milímetros y lo dice.
   2) «Repetición» con cambios en las observaciones: pasa a «Diseño existente».
   3) Pantalla «Revisa antes de enviar».
   Desde el 29/12: los centímetros se convierten solos y una repetición que pide cambios pasa sola a diseño existente.
   Los Pantone no se tocan. */
(function () {
  const $ = id => document.getElementById(id);
  const el = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto != null) e.textContent = texto; return e; };
  const boton = (texto, cls, alPulsar) => { const b = el('button', cls, texto); b.type = 'button'; b.onclick = alPulsar; return b; };
  const tarjetas = () => Array.from(document.querySelectorAll('.producto-card'));
  const oculta = card => !!card.closest('.rep-resumen') || card.classList.contains('base-vinculada');

  // ───────── 1) Centímetros ─────────
  const campos = card => ['.p-largo', '.p-ancho', '.p-alto'].map(s => card.querySelector(s));

  const propuestaMm = card => propuesta(campos(card).map(i => Number(i.value)), formatoDe(card), modeloDe(card), piezaDe(card));

  function propuesta(v, fmt, mod, pieza) {
    if (!v.every(x => x > 0)) return null;
    const lista = (MEDIDAS_MODELO[fmt + '|' + mod] || []).concat(propiasDelCliente(fmt)?.medidas || []);
    const esTapa = pieza === 'Tapa' || /^Tapa/.test(mod || '');
    if (lista.length && medidaEnLista(lista, v, esTapa)) return null;
    // ¿Multiplicando por 10 alguno de los números sale una caja con troquel?
    for (const mascara of [7, 3, 5, 6, 1, 2, 4]) {
      const w = v.map((x, i) => (mascara >> i) & 1 ? x * 10 : x);
      if (w.every((x, i) => x === v[i] || v[i] < 100) && lista.length && medidaEnLista(lista, w, esTapa)) return w;
    }
    // Ninguna caja mide menos de 7 cm de largo y de ancho: seguro que son centímetros
    if (v[0] < 70 && v[1] < 70) return v.map(x => x < 70 ? x * 10 : x);
    return null;
  }

  window.acPropuesta = propuesta;   // lo usan las pruebas

  const claveCm = card => [formatoDe(card), modeloDe(card), ...campos(card).map(i => i.value)].join('|');

  const texto = v => v.join(' × ');

  // Pasa a milímetros lo escrito en centímetros y lo dice. Solo al salir de las medidas, nunca mientras se escribe.
  function convertir(card) {
    if (oculta(card) || card.dataset.cmOk === claveCm(card)) return;
    const nuevo = propuestaMm(card);
    if (!nuevo) return;
    const antes = campos(card).map(i => i.value);
    const poner = v => campos(card).forEach((input, i) => { input.value = v[i]; input.classList.remove('error'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    poner(nuevo);
    actualizarAvisoMedidas(card);
    card.querySelector('.ac-cm')?.remove();
    const caja = el('div', 'ac-caja ac-info ac-cm');
    caja.dataset.puesto = texto(nuevo);
    caja.dataset.antes = texto(antes);
    caja.append(el('strong', null, 'Hemos cambiado las medidas'),
      el('p', null, `Cambio: ${texto(antes)} → ${texto(nuevo)} mm.`),
      el('p', null, 'Motivo: las medidas van en milímetros y lo escrito parecía estar en centímetros.'));
    const fila = el('div', 'ac-fila');
    fila.append(boton(`Deshacer: ${texto(antes)} eran milímetros`, 'ac-no', () => {
      poner(antes); card.dataset.cmOk = claveCm(card); caja.remove(); actualizarAvisoMedidas(card);
    }));
    caja.append(fila);
    const aviso = card.querySelector('.p-medidas-aviso');
    if (aviso) aviso.before(caja); else card.append(caja);
  }
  // Si cambia las medidas a mano, la nota deja de valer
  const limpiarNota = card => { const n = card.querySelector('.ac-cm'); if (n && n.dataset.puesto !== texto(campos(card).map(i => i.value))) n.remove(); };

  document.addEventListener('focusout', e => {
    const card = e.target.closest?.('.producto-card');
    if (card && e.target.matches('.p-largo, .p-ancho, .p-alto'))
      setTimeout(() => { if (!campos(card).includes(document.activeElement)) convertir(card); }, 0);
    else setTimeout(revisarRepeticion, 0);
  });

  // ───────── 2) Una «Repetición» que pide cambios deja de ser repetición ─────────
  const PALABRAS = /(añad|agreg|adapt|cambi|quit|modific|sustitu|actualiz|correg|diferent|distint|incluir|\bponer|\bpong|otro color|en vez de|en lugar de)/i;
  const NEGADO = /\b(sin|ning[uú]n|no hay|no tiene|no)\s+(hay que\s+)?(cambi|modific|quit|añad|adapt)\w*(\s+nada)?/gi;
  const pideCambio = t => PALABRAS.test(t.replace(NEGADO, ' '));
  const NO_DEJA = /(no me (deja|permite)|no (puedo|deja) enviar|no existe)/i;

  const observaciones = () => tarjetas().filter(c => !oculta(c))
    .map(c => (c.querySelector('.p-observaciones')?.value || '').split('\n').filter(l => !l.startsWith(MARCA_TROQUEL)).join(' ').trim()).filter(Boolean);
  const textosLibres = () => observaciones().concat($('entrega').value.trim()).filter(Boolean);
  // En «Entrega» solo cuenta si habla del diseño (un cambio de dirección no es un cambio de caja)
  const frasesDeCambio = () => observaciones().filter(pideCambio)
    .concat([$('entrega').value.trim()].filter(t => pideCambio(t) && /(diseño|logo|premio|impres|dibujo|texto)/i.test(t)));

  const repetirDeLista = () => modoPedido?.tipo === 'repetir';
  const esRepeticionSuelta = () => document.querySelector('.tipo-btn-sm.active .tipo-label-sm')?.textContent === 'Repetición'
    && !repetirDeLista() && !modoPedido?.repetidoDe;

  // ── Cada cosa en su campo: lo de diseño va a «Diseño»; en la caja solo medidas, cantidad y acabados ──
  const DISENO = /(diseñ|logo|texto|letra|dibujo|foto|imagen|premio|tel[eé]fono|direcci[oó]n|nombre|\bweb\b|color|pantone|adapt|impres|ilustr|eslogan|frase|sello|escudo)/i;
  const CAJA = /(medida|\balto\b|largo|ancho|cantidad|unidad|\buds\b|barniz|plastific|cart[oó]n|engom|ventana|empaquet|retractil|troquel|acabado|brillo|\bmate\b|contraencol|gramaje|espesor)/i;
  const EN_ENTREGA = /(diseñ|logo|premio|impres|dibujo)/i;
  const GENERICO = 'Cambios en la caja: ver sus observaciones.';
  const frasesDe = v => v.split(/\n|(?<=[.;])\s+/).map(x => x.trim()).filter(Boolean);
  let pasadoPorCambios = false, movidas = [];

  const campoDiseno = () => {
    if ($('seccion-5-briefing').style.display === 'none') return null;
    if ($('bloque-existente').style.display === 'block') return $('cambios-texto');
    if ($('bloque-nuevo').style.display === 'block') return document.querySelector('#bloque-nuevo textarea');
    return null;
  };

  function nota(tras, clave, mensaje) {
    let n = tras.parentElement.querySelector(`.ac-n-${clave}`);
    if (!mensaje) { n?.remove(); return; }
    if (!n) { n = el('div', `ac-caja ac-info ac-n-${clave}`); tras.after(n); }
    if (n.textContent !== mensaje) n.textContent = mensaje;
  }

  // Saca de observaciones y entrega las frases que son de diseño
  function separarDiseno() {
    const destino = campoDiseno();
    if (!destino) return;
    tarjetas().forEach((card, i) => {
      const campo = card.querySelector('.p-observaciones');
      if (!campo || oculta(card)) return;
      const antiguo = modoPedido?.base?.[i]?.observaciones || '';        // lo que ya venía del pedido repetido no se toca
      const fuera = frasesDe(campo.value).filter(x => !x.startsWith(MARCA_TROQUEL) && DISENO.test(x) && !CAJA.test(x) && !antiguo.includes(x));
      if (!fuera.length) return;
      campo.value = frasesDe(campo.value).filter(x => !fuera.includes(x)).join('\n');
      fuera.forEach(x => movidas.push({ texto: x, de: `las observaciones de la caja ${i + 1}`, campo }));
    });
    const entrega = $('entrega');
    const fuera = frasesDe(entrega.value).filter(x => EN_ENTREGA.test(x) && pideCambio(x));
    if (fuera.length) {
      entrega.value = frasesDe(entrega.value).filter(x => !fuera.includes(x)).join('\n');
      fuera.forEach(x => movidas.push({ texto: x, de: 'Entrega', campo: entrega }));
    }
  }

  // Lo movido tiene que estar en el campo de diseño que se esté viendo
  function ponerEnDiseno() {
    const destino = campoDiseno();
    if (!destino || !movidas.length) return;
    const faltan = movidas.filter(m => !destino.value.includes(m.texto)).map(m => m.texto);
    if (faltan.length) destino.value = [destino.value === GENERICO ? '' : destino.value, ...faltan].filter(Boolean).join('\n');
    if (destino.id === 'cambios-texto' && !document.querySelector('#cambios-tipo .chip.active')) marcarTipos(destino.value);
  }

  // Marca qué tipo de cambio es según lo escrito
  function marcarTipos(t) {
    const quiere = [];
    if (/adapt/i.test(t)) quiere.push('Adaptar diseño');
    if (/color|pantone|tinta/i.test(t)) quiere.push('Colores');
    if (/tel[eé]fono|direcci[oó]n|datos|nombre|\bweb\b|correo/i.test(t)) quiere.push('Datos nuevos');
    if (!quiere.length) quiere.push('Otro cambio');
    document.querySelectorAll('#cambios-tipo .chip').forEach(c => c.classList.toggle('active', quiere.includes(c.textContent.trim())));
    actualizarCajaOrigen();
    const sel = $('caja-origen');
    if (quiere.includes('Adaptar diseño') && sel && !sel.value) {
      const modelo = modeloDe(tarjetas()[0]);
      sel.value = Array.from(sel.options).some(o => o.value === modelo) ? modelo : 'No lo sé';
    }
  }

  function revisarRepeticion() {
    const hayCambio = () => frasesDeCambio().length > 0 || movidas.length > 0;
    const botones = document.querySelectorAll('.tipo-btn-sm');
    if (repetirDeLista()) {                    // pedido elegido de la lista: se marca «Con cambios» solo
      if (hayCambio() && respuestaRepeticion() === 'Sin cambios')
        Array.from(document.querySelectorAll('#bm-sino .sino-btn')).find(b => b.textContent.trim() === 'Con cambios')?.click();
      if (respuestaRepeticion() === 'Con cambios') { separarDiseno(); ponerEnDiseno(); }
      pintarNotas();
      return;
    }
    if (esRepeticionSuelta() && hayCambio()) {
      setMuestra(botones[1], 'nuevo');
      setTipo(document.querySelector('.tipo-btn'), 'existente');
      const ref = document.querySelector('#bloque-existente input[type=text]'), cliente = $('cliente').value.trim();
      if (ref && cliente) ref.value = 'Diseño anterior de ' + cliente;
      pasadoPorCambios = true;
    }
    separarDiseno();
    ponerEnDiseno();
    if (pasadoPorCambios) {
      const sigue = botones[1].classList.contains('active') && $('bloque-existente').style.display === 'block';
      const campo = $('cambios-texto');
      if (!sigue) pasadoPorCambios = false;
      else if (!frasesDeCambio().length && !movidas.length && (!campo.value.trim() || campo.value === GENERICO)) { pasadoPorCambios = false; setMuestra(botones[0], 'repeticion'); }
      else if (!campo.value.trim()) { campo.value = GENERICO; marcarTipos(''); }
    }
    pintarNotas();
  }

  function pintarNotas() {
    // 1) junto al tipo de pedido: qué ha cambiado el tipo
    const grupo = document.querySelector('.tipo-btn-sm')?.closest('.field');
    let n = $('ac-nota');
    if (!pasadoPorCambios) n?.remove();
    else if (!n && grupo) {
      n = el('div', 'ac-caja ac-info'); n.id = 'ac-nota';
      n.append(el('strong', null, 'Hemos cambiado el tipo de pedido'), el('p', null, 'Cambio: de «Repetición» a «Diseño existente».'), el('p', null, 'Motivo: este pedido trae cambios respecto a la última vez.'));
      grupo.after(n);
    }
    // 2) en cada campo, solo lo suyo
    const lista = campo => movidas.filter(m => m.campo === campo).map(m => `«${m.texto}»`).join(', ');
    tarjetas().forEach(card => {
      const campo = card.querySelector('.p-observaciones');
      if (!campo) return;
      nota(campo, 'movido', lista(campo) && 'Este apartado es para las especificaciones de la caja. Las modificaciones de diseño se gestionan en Diseño.');
      const mezcla = !!campoDiseno() && frasesDe(campo.value).some(x => DISENO.test(x) && CAJA.test(x) && !x.startsWith(MARCA_TROQUEL));
      nota(campo, 'mezcla', mezcla && 'En esta frase mezclas caja y diseño. Deja aquí lo de la caja y escribe lo del diseño en el apartado de Diseño.');
    });
    const entrega = $('entrega');
    nota(entrega, 'entrega', lista(entrega) && `Hemos quitado ${lista(entrega)} de Entrega y lo hemos puesto en Diseño. Aquí solo va dónde y cómo se entrega.`);
    const destino = campoDiseno();
    document.querySelectorAll('.ac-n-diseno').forEach(x => { if (!destino || x.previousElementSibling !== destino) x.remove(); });
    if (destino) nota(destino, 'diseno', movidas.length && 'Traído de ' + [...new Set(movidas.map(m => m.de))].join(' y de ') + '. Comprueba que se entiende.');
  }

  // Si borra o corrige a mano lo traído, deja de reponerse
  document.addEventListener('input', e => {
    if (e.target === campoDiseno()) movidas = movidas.filter(m => e.target.value.includes(m.texto));
  });
  function refrescar() { tarjetas().forEach(limpiarNota); }
  ['input', 'change'].forEach(t => document.addEventListener(t, () => setTimeout(refrescar, 0)));
  document.addEventListener('click', e => {
    if (e.target.closest?.('.tipo-btn-sm, .tipo-btn, #bm-sino')) setTimeout(revisarRepeticion, 0);
  });

  const validarOriginal = window.validarFormulario;
  window.validarFormulario = function () {
    tarjetas().forEach(convertir);
    revisarRepeticion();
    let ok = validarOriginal();
    const cf = $('cf-field');
    if (pasadoPorCambios && cf && cf.style.display !== 'none' && !window.clienteFinalActual?.()) {   // revendedor: sigue haciendo falta el cliente final
      ok = false; $('cf-final').classList.add('error'); cf.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return ok;
  };

  // Un diseño existente que venía de «Repetición» sigue generando la hoja de muestra, con los cambios
  const recogerOriginal = window.recogerDatos;
  window.recogerDatos = function () {
    const d = recogerOriginal();
    if (pasadoPorCambios && d.muestra !== 'Repetición' && d.tipoTrabajo === 'Diseño existente') {
      d.muestraAuto = true;
      d.repeticionCambios = d.queCambiar;
    }
    return d;
  };

  // Al repetir sin cambios un pedido antiguo que estaba en centímetros, también se pasa a milímetros
  function convertirPedidoAnterior() {
    if (!repetirDeLista() || respuestaRepeticion() !== 'Sin cambios' || !modoPedido.datos) return [];
    const hechos = [];
    modoPedido.datos.productos.forEach(p => {
      const antes = [p.largo, p.ancho, p.alto], nuevo = propuesta(antes.map(Number), p.formato, p.modelo, p.pieza);
      if (!nuevo) return;
      [p.largo, p.ancho, p.alto] = nuevo.map(String);
      hechos.push(`${texto(antes)} por ${texto(nuevo)} mm`);
    });
    return hechos;
  }
  // ───────── 3) Revisa antes de enviar ─────────
  function resumen(d, pasadas) {
    const caja = el('div', 'ac-hoja');
    caja.append(el('h3', null, 'Revisa antes de enviar'));
    const fila = (nombre, valor, cls) => { const f = el('div', 'ac-dato' + (cls ? ' ' + cls : '')); f.append(el('span', null, nombre), el('b', null, valor)); caja.append(f); };
    const sinCambios = repetirDeLista() && respuestaRepeticion() === 'Sin cambios';
    let tipo = repetirDeLista() ? (sinCambios ? 'Repetición, sin cambios' : 'Repetición CON CAMBIOS')
      : (d.tipoTrabajo ? d.tipoTrabajo + (d.queCambiar ? ': ' + d.queCambiar : '') : d.muestra);
    // Revendedor con cliente final: manda el cliente final y el revendedor va aparte
    if (d.clienteFinal && d.clienteFinal !== 'PEDIDO PROPIO') { fila('Cliente', d.clienteFinal); fila('Revendedor', d.cliente || '—'); }
    else fila('Cliente', (d.cliente || '—') + (d.clienteFinal === 'PEDIDO PROPIO' ? ' · pedido propio' : ''));
    fila('Tipo de pedido', tipo || '—');
    const productos = sinCambios && modoPedido.datos ? modoPedido.datos.productos : d.productos;
    (productos || []).forEach((p, i) => {
      const mm = [p.largo, p.ancho, p.alto];
      fila(`Caja ${i + 1}`, [FORMATO_LABEL[p.formato] || p.formato, p.modelo, p.pieza].filter(Boolean).join(' · '));
      fila('Medidas', `${mm.join(' × ')} mm  (${mm.map(x => String(Number(x) / 10).replace('.', ',')).join(' × ')} cm)`);
      fila('Cantidad', String(p.cantidad || '—'));
      if (p.observaciones) fila('Observaciones', p.observaciones, /TROQUEL NUEVO/.test(p.observaciones) ? 'ac-rojo' : '');
    });
    fila('Entrega', d.entrega || '—');
    const cambiadas = tarjetas().map(c => c.querySelector('.ac-cm')).filter(Boolean).map(n => `${n.dataset.antes} por ${n.dataset.puesto} mm`).concat(pasadas);
    if (cambiadas.length) caja.append(el('p', 'ac-rojo', 'Medidas pasadas a milímetros: ' + cambiadas.join(' ; ') + '.'));
    if (textosLibres().some(t => NO_DEJA.test(t))) caja.append(el('p', 'ac-rojo', 'Si algo no te ha dejado enviar, comprueba que las medidas están en milímetros.'));
    return caja;
  }

  const nuevoOriginal = window.nuevoPedido;
  window.nuevoPedido = function () {
    pasadoPorCambios = false; movidas = [];
    $('ac-nota')?.remove();
    document.querySelectorAll('[class*="ac-n-"]').forEach(x => x.remove());
    nuevoOriginal.apply(this, arguments);
  };

  const enviarOriginal = window.submitForm;
  let abierto = false;
  window.submitForm = async function () {
    if (abierto || !window.validarFormulario()) return;
    if (!$('dest-abel')?.checked && !$('dest-rafa')?.checked) return enviarOriginal();   // falta Abel o Rafa: lo avisa él
    const cf = $('cf-field');
    if (cf && cf.style.display !== 'none' && !window.clienteFinalActual?.()) return enviarOriginal();   // falta el cliente final: lo marca él
    const pasadas = convertirPedidoAnterior();
    const fondo = el('div', 'ac-fondo'), hoja = resumen(window.recogerDatos(), pasadas);
    const fila = el('div', 'ac-fila');
    const cerrar = () => { fondo.remove(); abierto = false; };
    fila.append(
      boton('Corregir', 'ac-no', cerrar),
      boton('Está todo bien, enviar', 'ac-si', () => { cerrar(); enviarOriginal(); }));
    hoja.append(fila);
    fondo.append(hoja);
    document.body.append(fondo);
    abierto = true;
  };
})();
