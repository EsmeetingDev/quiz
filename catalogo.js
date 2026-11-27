export const demo = {
  title: 'Ensayo | Una jornada profesional',
  questions: [
    {
      text: 'El aforo de la sala es de 160 personas. Hay 151 inscritos, 10 ponentes y 7 personas de organización. Todos estarán dentro en la apertura. ¿Qué haces?',
      options: ['Validar otro espacio o limitar el acceso antes de confirmar la apertura', 'Mantener el programa porque los inscritos caben', 'Añadir ocho sillas al fondo', 'Contar solo a quienes ocupan una silla'],
      correct: 0, seconds: 105,
      explanation: 'El supuesto suma 168 personas dentro. Confirma con la sede qué ocupación está autorizada y ajusta el plan antes de abrir.'
    },
    {
      text: 'La apertura se retrasa 15 minutos. El intérprete termina a la hora prevista y la ponencia siguiente necesita interpretación. ¿Qué verificas primero?',
      options: ['Si puedes alargar la pausa de después', 'Si sigue habiendo servicio y cómo reordenar la escaleta con sala, técnica e interpretación', 'Si hay otra sala disponible al acabar', 'Si puedes enviar la grabación al público'],
      correct: 1, seconds: 90,
      explanation: 'Confirma la disponibilidad que condiciona la ponencia. Después ajusta la escaleta y avisa a quienes ejecutan el cambio.'
    },
    {
      text: 'Has reservado 40 comidas a 24 € por persona. El proveedor confirma que hasta hoy puedes reducir la reserva a 34 sin penalización. Ya tienes 34 confirmaciones. ¿Qué decisión está respaldada?',
      options: ['Cancelar seis después del servicio si sobran', 'Mantener 40 y anotar un ahorro previsto de 144 €', 'Confirmar la reducción por escrito y actualizar el presupuesto en 144 €', 'Cambiar el precio por persona para conservar el total'],
      correct: 2, seconds: 120,
      explanation: 'Seis comidas a 24 € suman 144 €. El ahorro se puede imputar cuando la reducción quede confirmada según las condiciones.'
    },
    {
      text: 'Una persona muestra un correo de inscripción que no aparece en el lector. Hay cola. ¿Qué actuación conserva el flujo y permite resolver el caso?',
      options: ['Registrar otra alta directamente en el lector', 'Parar ambas colas mientras buscas el correo', 'Emitir una acreditación nueva y revisar al cierre', 'Pasar el caso a incidencias y mantener abierta la acreditación normal'],
      correct: 3, seconds: 90,
      explanation: 'Separa la gestión de excepciones de la acreditación normal. Comprueba la inscripción con la fuente autorizada antes de emitir una credencial.'
    },
    {
      text: 'La encuesta obtuvo 40 respuestas de 160 asistentes y una media de 4,5 sobre 5. ¿Cómo presentas el resultado?',
      options: ['La satisfacción de la jornada fue del 90 %', 'Entre 40 respuestas, la media fue 4,5 sobre 5. Respondió el 25 % de asistentes', 'El 75 % del público no quedó satisfecho', 'La media fue 4,5 y representa el resultado de todos'],
      correct: 1, seconds: 105,
      explanation: '40 de 160 es una tasa de respuesta del 25 %. La media describe las respuestas recibidas. No demuestra el grado de satisfacción de quienes no respondieron.'
    }
  ]
};

export function validated(raw) {
  function text(value, max) {
    if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error('Revisa el texto y la longitud del cuestionario.');
    return value.trim();
  }
  const packs = Array.isArray(raw) ? raw : [raw];
  if (!packs.length || packs.length > 40) throw new Error('Incluye entre 1 y 40 cuestionarios.');
  return packs.map(pack => {
    if (!pack || !Array.isArray(pack.questions) || !pack.questions.length || pack.questions.length > 40) throw new Error('Cada cuestionario necesita entre 1 y 40 preguntas.');
    const questions = pack.questions.map((question, i) => {
      if (!question || !Array.isArray(question.options) || question.options.length < 2 || question.options.length > 4 ||
          !Number.isInteger(question.correct) || question.correct < 0 || question.correct >= question.options.length) {
        throw new Error('La pregunta ' + (i + 1) + ' necesita de 2 a 4 opciones y una solución válida.');
      }
      const seconds = question.seconds ?? 90;
      if (!Number.isInteger(seconds) || seconds < 10 || seconds > 300) throw new Error('Usa tiempos de 10 a 300 segundos.');
      const options = question.options.map(option => text(option, 180));
      if (new Set(options.map(option => option.toLocaleLowerCase('es'))).size !== options.length) throw new Error('La pregunta ' + (i + 1) + ' tiene opciones repetidas.');
      return {
        text: text(question.text, 330), options, correct: question.correct, seconds,
        explanation: text(question.explanation, 460),
        ...(typeof question.source === 'string' && question.source.length <= 350 ? { source: question.source.trim() } : {})
      };
    });
    return { title: text(pack.title, 90), questions };
  });
}
