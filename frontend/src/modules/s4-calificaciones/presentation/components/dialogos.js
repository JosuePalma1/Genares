import SweetAlert from 'sweetalert2';

export const CONFIGURACION_DIALOGOS = Object.freeze({
  buttonsStyling: false,
  returnFocus: true,
  didOpen: (popup) => {
    popup.querySelector('.swal2-icon')?.setAttribute('aria-hidden', 'true');
  },
  customClass: Object.freeze({
    popup: 'genares-dialog',
    title: 'genares-dialog-title',
    htmlContainer: 'genares-dialog-content',
    actions: 'genares-dialog-actions',
    confirmButton: 'button button-primary genares-dialog-confirm',
    cancelButton: 'button button-outline genares-dialog-cancel',
    denyButton: 'button button-danger genares-dialog-deny',
    input: 'genares-dialog-input',
  }),
});

// El mixin conserva el contrato y el resultado de Swal.fire; solamente centraliza
// la presentación visual y mantiene la restauración de foco de SweetAlert2.
export const DialogoGenares = SweetAlert.mixin(CONFIGURACION_DIALOGOS);

export function avisarCampoInvalido(evento) {
  evento.preventDefault();
  const campo = evento.currentTarget.querySelector('input:invalid, select:invalid, textarea:invalid');
  if (!campo || evento.target !== campo) return;

  const { valueMissing, rangeUnderflow, rangeOverflow, stepMismatch, badInput } = campo.validity;
  let texto = 'Revise el valor de este campo.';
  if (valueMissing) {
    if (campo.type === 'checkbox') texto = 'Marque esta casilla para continuar.';
    else if (campo.tagName === 'SELECT') texto = 'Seleccione una opción para continuar.';
    else texto = 'Complete este campo para continuar.';
  } else if (rangeUnderflow || rangeOverflow) {
    texto = `Ingrese un valor ${rangeUnderflow ? 'igual o posterior al mínimo' : 'igual o anterior al máximo'} (${rangeUnderflow ? campo.min : campo.max}).`;
    if (campo.type === 'number') {
      texto = `Ingrese un número ${rangeUnderflow ? 'mayor o igual a' : 'menor o igual a'} ${rangeUnderflow ? campo.min : campo.max}.`;
    }
  } else if ((stepMismatch || badInput) && campo.type === 'number') {
    texto = stepMismatch && campo.step === '1' ? 'Ingrese un número entero.' : 'Ingrese un número válido.';
  }

  void DialogoGenares.fire({ icon: 'warning', title: 'Revise los campos del formulario', text: texto })
    .then(() => campo.focus());
}
