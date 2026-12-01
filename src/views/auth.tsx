import type { FieldErrors } from '../lib/validate';

type Field = { name: string; label: string; type: string; autocomplete: string };

export function FieldError({ name, errors }: { name: string; errors?: FieldErrors }) {
  return (
    <p id={`error-${name}`} class="error">
      {errors?.[name] ?? ''}
    </p>
  );
}

export function AuthForm(props: { action: string; submit: string; fields: Field[] }) {
  return (
    <form
      class="stack"
      data-on:submit={`@post('${props.action}', {contentType: 'form'})`}
      data-indicator="submitting"
    >
      {props.fields.map((f) => (
        <>
          <label for={f.name}>{f.label}</label>
          <input id={f.name} name={f.name} type={f.type} autocomplete={f.autocomplete} required />
          <FieldError name={f.name} />
        </>
      ))}
      <FieldError name="form" />
      <button class="primary" type="submit" data-attr:disabled="$submitting">
        {props.submit}
      </button>
    </form>
  );
}
