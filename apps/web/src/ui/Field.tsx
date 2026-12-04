// SPDX-License-Identifier: AGPL-3.0-only
import type { ReactNode } from 'react';
import {
  FieldError,
  Input,
  Label,
  Text,
  TextArea,
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
} from 'react-aria-components';

export interface TextFieldProps extends Omit<AriaTextFieldProps, 'children' | 'className'> {
  label: string;
  hint?: ReactNode;
  /** Errors from the server, shown under the field. */
  errors?: readonly string[];
  multiline?: boolean;
  placeholder?: string;
}

export function TextField({
  label,
  hint,
  errors = [],
  multiline,
  placeholder,
  ...props
}: TextFieldProps) {
  const invalid = errors.length > 0;
  return (
    <AriaTextField
      className="field"
      {...props}
      isInvalid={invalid || props.isInvalid === true}
      {...(invalid ? { validationBehavior: 'aria' as const } : {})}
    >
      <Label className="field__label">{label}</Label>
      {multiline ? (
        <TextArea
          className="field__input field__input--multiline"
          {...(placeholder === undefined ? {} : { placeholder })}
        />
      ) : (
        <Input className="field__input" {...(placeholder === undefined ? {} : { placeholder })} />
      )}
      {hint !== undefined && !invalid && (
        <Text slot="description" className="field__hint">
          {hint}
        </Text>
      )}
      <FieldError className="field__error">{invalid ? errors.join(' ') : undefined}</FieldError>
    </AriaTextField>
  );
}
