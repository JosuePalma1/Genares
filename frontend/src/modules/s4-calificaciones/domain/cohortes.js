const GRACIA = 3;
const BASE_MINIMA = 8;
const BASE_MAXIMA = 9;
const TIPOS_EXCLUIDOS = new Set(['homologacion_externa', 'homologacion_interna', 'cambio_carrera']);

function indicePeriodo(periodo) {
  const partes = /^(20\d{2})-([12])$/.exec(periodo ?? '');
  return partes ? Number(partes[1]) * 2 + Number(partes[2]) - 1 : null;
}

function codigoPeriodo(indice) {
  return `${Math.floor(indice / 2)}-${indice % 2 + 1}`;
}

function evaluarMatricula(matriculas, ingreso, fin) {
  const episodios = [];
  let ausencias = 0;
  let semestresSinMatriculaConfirmada = 0;
  let episodioAbierto = null;
  let brechaSinDatos = false;
  let historialCompleto = true;
  let desercionNoDescartada = false;
  let estado = matriculas?.[codigoPeriodo(ingreso)] === true ? 'en_curso' : 'por_verificar';
  for (let indice = ingreso + 1; indice <= fin; indice += 1) {
    const periodo = codigoPeriodo(indice);
    const matriculado = matriculas?.[periodo];
    if (matriculado !== true) semestresSinMatriculaConfirmada += 1;
    if (semestresSinMatriculaConfirmada >= 3) desercionNoDescartada = true;
    if (matriculado === false) {
      ausencias += 1;
      if (ausencias === 3 && !episodioAbierto) {
        episodioAbierto = { periodoDesercion: periodo, periodoReingreso: null };
        episodios.push(episodioAbierto);
        brechaSinDatos = false;
      }
      estado = episodioAbierto && (!brechaSinDatos || ausencias >= 3) ? 'desercion' : 'por_verificar';
      continue;
    }
    ausencias = 0;
    if (matriculado !== true) {
      historialCompleto = false;
      brechaSinDatos = true;
      estado = 'por_verificar';
      continue;
    }
    if (episodioAbierto) {
      if (brechaSinDatos) episodioAbierto.matriculadoAlVolverAObservar = periodo;
      else episodioAbierto.periodoReingreso = periodo;
      episodioAbierto = null;
    }
    semestresSinMatriculaConfirmada = 0;
    estado = episodios.length ? 'permanencia' : desercionNoDescartada ? 'por_verificar' : 'en_curso';
  }
  return { estado, episodios, historialCompleto };
}

function calcularPlazo(semestres, base) {
  if (semestres === null) return 'sin_graduacion';
  if (semestres <= (base ?? BASE_MINIMA) + GRACIA) return 'dentro';
  if (semestres > (base ?? BASE_MAXIMA) + GRACIA) return 'fuera';
  return 'depende_de_malla';
}

function evaluarCorte(matriculado, observacion, inicio, corte, contarAusenciasIntermedias = false) {
  if (typeof matriculado !== 'boolean') return null;
  const ultimoValido = observacion !== null && observacion >= inicio && observacion <= corte;
  const brecha = ultimoValido ? corte - observacion : 0;
  if (brecha >= (matriculado && contarAusenciasIntermedias ? 4 : 3)) {
    const episodio = {
      periodoDesercion: matriculado && brecha === 3 ? null : codigoPeriodo(observacion + 3),
      periodoReingreso: null,
    };
    if (matriculado) episodio.matriculadoAlVolverAObservar = codigoPeriodo(corte);
    return { estado: matriculado ? 'permanencia' : 'desercion', episodios: [episodio] };
  }
  if (matriculado) return { estado: 'en_curso', episodios: [] };
  return null;
}

function basePorIngreso(ingreso) {
  if (ingreso === null || ingreso < indicePeriodo('2018-1')) return null;
  return ingreso < indicePeriodo('2022-1') ? BASE_MAXIMA : BASE_MINIMA;
}

function ultimaMatriculaAntesDelCorte(matriculas, ingreso, corte) {
  let ultimo = -1;
  for (const [periodo, matriculado] of Object.entries(matriculas)) {
    const indice = indicePeriodo(periodo);
    if (matriculado === true && indice !== null && indice >= ingreso && indice < corte) ultimo = Math.max(ultimo, indice);
  }
  return ultimo;
}

function evaluarFila(registro, corte, cantidadPorCedula, opciones, revision) {
  const { graduacionesCompletas, fuenteExcel, matriculadosAlCorte } = opciones;
  const incidencias = registro.incidencias ?? [];
  const ingreso = indicePeriodo(registro.periodoIngreso);
  if (ingreso !== null && ingreso > corte) return null;
  const graduacionInformada = indicePeriodo(registro.periodoGraduacion);
  const graduacionValida = ingreso !== null && graduacionInformada !== null && graduacionInformada >= ingreso;
  const graduacion = graduacionValida && graduacionInformada <= corte ? graduacionInformada : null;
  const base = opciones.baseFija ?? ([BASE_MINIMA, BASE_MAXIMA].includes(registro.semestresBase) ? registro.semestresBase
    : fuenteExcel && !opciones.reglasSecretaria && !incidencias.includes('pensum_no_reconocido') ? basePorIngreso(ingreso) : null);
  const semestresHastaGraduacion = graduacion === null ? null : graduacion - ingreso + 1;
  let plazo = calcularPlazo(semestresHastaGraduacion, base);
  const seleccionado = Boolean(revision) && revision.fila === registro.fila;
  const duplicadoConciliado = Boolean(revision) && !seleccionado;
  const identidadConfirmada = seleccionado || (Boolean(registro.cedula)
    && cantidadPorCedula.get(registro.cedula) === 1 && !incidencias.includes('cedula_repetida'));
  const tipo = seleccionado ? revision.tipoIngreso : tipoIngresoCohorte(registro, opciones);
  const elegibilidad = duplicadoConciliado ? 'excluido'
    : !identidadConfirmada || ingreso === null ? 'por_verificar'
    : tipo === 'regular' ? 'regular'
    : TIPOS_EXCLUIDOS.has(tipo) ? 'excluido' : 'por_verificar';
  const observacion = indicePeriodo(registro.ultimoPeriodoObservado);
  const codigoCorte = codigoPeriodo(corte);
  const historial = { ...registro.matriculasAlCorte, ...registro.matriculas };
  if (matriculadosAlCorte instanceof Set) historial[codigoCorte] = matriculadosAlCorte.has(registro.cedula);
  if (opciones.reglasSecretaria && observacion === corte && historial[codigoCorte] === undefined) historial[codigoCorte] = true;
  const matricula = elegibilidad === 'regular'
    ? evaluarMatricula(historial, ingreso, graduacion === null ? corte : graduacion - 1)
    : { estado: 'por_verificar', episodios: [], historialCompleto: false };
  const usaCorte = fuenteExcel && elegibilidad === 'regular' && graduacion === null
    && !matricula.historialCompleto && !matricula.episodios.length;
  const ultimaMatricula = usaCorte ? Math.max(
    observacion !== null && observacion <= corte ? observacion : -1,
    ultimaMatriculaAntesDelCorte(historial, ingreso, corte),
  ) : null;
  const usarIngresoComoReferencia = !opciones.reglasSecretaria && ultimaMatricula === -1 && observacion === null
    && !incidencias.includes('observacion_invalida') && historial[codigoCorte] === false;
  const evaluacionCorte = usaCorte
    ? evaluarCorte(historial[codigoCorte], usarIngresoComoReferencia ? ingreso : ultimaMatricula, ingreso, corte, opciones.reglasSecretaria)
    : null;
  const episodios = evaluacionCorte?.episodios ?? matricula.episodios;
  const reingreso = episodios.some((episodio) => episodio.periodoReingreso || episodio.matriculadoAlVolverAObservar);
  const graduacionInconsistente = (!graduacionValida && Boolean(registro.periodoGraduacion))
    || incidencias.includes('periodo_graduacion_invalido')
    || incidencias.includes('graduacion_anterior_al_ingreso')
    || (!fuenteExcel && incidencias.includes('graduacion_y_observacion'));
  const ventanaVencida = ingreso !== null && corte - ingreso + 1 >= (base ?? BASE_MAXIMA) + GRACIA;
  const duracionBaseCumplida = ingreso !== null && corte - ingreso + 1 >= (base ?? BASE_MAXIMA);

  let cohorteBuena = 'por_verificar';
  if (elegibilidad === 'excluido') cohorteBuena = 'excluido';
  if (opciones.reglasSecretaria && reingreso) plazo = 'sin_graduacion';
  if (elegibilidad === 'regular' && !graduacionInconsistente) {
    if (reingreso || plazo === 'fuera') cohorteBuena = 'fuera';
    else if (plazo === 'dentro' && (fuenteExcel || matricula.historialCompleto)) cohorteBuena = 'dentro';
    else if (graduacion === null && ventanaVencida && graduacionesCompletas) cohorteBuena = 'sin_graduacion_informada';
  }

  return {
    fila: registro.fila,
    periodoIngreso: registro.periodoIngreso ?? null,
    tipoIngreso: tipo ?? null,
    periodoGraduacion: graduacion === null ? null : codigoPeriodo(graduacion),
    ultimoPeriodoObservado: observacion !== null && observacion <= corte ? codigoPeriodo(observacion) : null,
    semestresHastaGraduacion,
    plazo,
    tramo: cohorteBuena === 'dentro' && (base !== null || semestresHastaGraduacion <= BASE_MINIMA) ? Math.max(0, semestresHastaGraduacion - (base ?? BASE_MINIMA)) : null,
    elegibilidad,
    cohorteBuena,
    ventanaVencida,
    duracionBaseCumplida,
    duplicadoConciliado,
    estado: graduacionInconsistente ? 'por_verificar' : graduacion !== null ? 'graduado'
      : evaluacionCorte?.estado ?? matricula.estado,
    episodios,
  };
}

function resumirCohortes(estudiantes, { graduacionesCompletas, fuenteExcel }, sinPeriodoIngreso) {
  const grupos = new Map();
  for (const estudiante of estudiantes) {
    const { periodoIngreso } = estudiante;
    if (indicePeriodo(periodoIngreso) === null) continue;
    if (!grupos.has(periodoIngreso)) grupos.set(periodoIngreso, []);
    grupos.get(periodoIngreso).push(estudiante);
  }
  return [...grupos].sort(([a], [b]) => a.localeCompare(b)).map(([periodoIngreso, grupo]) => {
    const regulares = grupo.filter(({ elegibilidad }) => elegibilidad === 'regular');
    const excluidos = grupo.filter(({ elegibilidad }) => elegibilidad === 'excluido').length;
    const elegibilidadPendiente = grupo.length - regulares.length - excluidos;
    const graduacionesElegibles = regulares.filter(({ cohorteBuena }) => cohorteBuena === 'dentro').length;
    const resultadosPendientes = regulares.filter(({ cohorteBuena }) => cohorteBuena === 'por_verificar').length;
    const ventanaAbierta = regulares.some(({ ventanaVencida }) => !ventanaVencida);
    const enCurso = regulares.some(({ duracionBaseCumplida }) => !duracionBaseCumplida);
    const graduados = regulares.filter(({ estado }) => estado === 'graduado');
    const plazos = { dentro: 0, depende_de_malla: 0, fuera: 0 };
    for (const { plazo } of graduados) if (Object.hasOwn(plazos, plazo)) plazos[plazo] += 1;
    const estados = { graduado: 0, en_curso: 0, desercion: 0, permanencia: 0, por_verificar: 0 };
    for (const { estado } of regulares) estados[estado] += 1;
    const tasaCompleta = graduacionesCompletas && !sinPeriodoIngreso && !elegibilidadPendiente
      && !resultadosPendientes && !ventanaAbierta && regulares.length > 0;
    const tasaExcel = fuenteExcel && !enCurso && regulares.length > 0;
    return {
      periodoIngreso, ingresosRegulares: regulares.length, excluidos, elegibilidadPendiente,
      graduadosObservados: graduados.length, plazos, estados, graduacionesElegibles, resultadosPendientes,
      enCurso, ventanaAbierta, tasa: tasaCompleta || tasaExcel ? graduacionesElegibles / regulares.length : null,
    };
  });
}

function tipoIngresoCohorte(registro, opciones) {
  return opciones.reglasSecretaria && !registro.tipoIngreso && !registro.tipoOriginal?.trim()
    ? 'regular' : registro.tipoIngreso;
}

export function calcularCohortes(registros, opciones) {
  const { periodoCorte } = opciones;
  const corte = indicePeriodo(periodoCorte);
  if (corte === null) throw new Error('Selecciona un período de corte válido, por ejemplo 2026-1.');
  const cantidadPorCedula = new Map();
  const revisionesValidas = new Map();
  for (const { cedula, fila, periodoIngreso } of registros) {
    if (cedula) cantidadPorCedula.set(cedula, (cantidadPorCedula.get(cedula) ?? 0) + 1);
    const revision = opciones.revisiones?.get(cedula);
    if (cedula && revision && revision.fila === fila && indicePeriodo(periodoIngreso) !== null
      && (revision.tipoIngreso === 'regular' || TIPOS_EXCLUIDOS.has(revision.tipoIngreso))) {
      revisionesValidas.set(cedula, revision);
    }
  }
  if (opciones.reglasSecretaria) {
    const grupos = new Map();
    for (const registro of registros) {
      if (!grupos.has(registro.cedula)) grupos.set(registro.cedula, []);
      grupos.get(registro.cedula).push(registro);
    }
    for (const [cedula, grupo] of grupos) {
      if (!cedula || revisionesValidas.has(cedula) || grupo.length < 2) continue;
      const elegibles = grupo.filter((registro) => tipoIngresoCohorte(registro, opciones) === 'regular'
        && indicePeriodo(registro.periodoIngreso) !== null && indicePeriodo(registro.periodoIngreso) <= corte)
        .sort((a, b) => b.periodoIngreso.localeCompare(a.periodoIngreso));
      if (elegibles.length < 2 || elegibles[0].periodoIngreso === elegibles[1].periodoIngreso) continue;
      const fila = elegibles[0].fila;
      revisionesValidas.set(cedula, { fila, tipoIngreso: 'regular' });
    }
  }
  const estudiantes = registros.map((registro) =>
    evaluarFila(registro, corte, cantidadPorCedula, opciones, revisionesValidas.get(registro.cedula))).filter(Boolean);
  const sinPeriodoIngreso = estudiantes.filter(({ periodoIngreso }) => indicePeriodo(periodoIngreso) === null).length;
  return { periodoCorte, estudiantes, sinPeriodoIngreso, cohortes: resumirCohortes(estudiantes, opciones, sinPeriodoIngreso) };
}
