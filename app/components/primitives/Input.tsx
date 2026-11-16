"use client";

import type * as React from "react";
import { useId } from "react";
import {
  buildFieldControlClassName,
  type FieldControlSize,
  FieldFrame,
} from "./_FieldFrame";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  controlSize?: FieldControlSize;
  wrapperClassName?: string;
}

/** Accessible single-line input primitive backed by adaptive surface and focus tokens. */
export function Input({
  id,
  label,
  hint,
  error,
  controlSize = "md",
  wrapperClassName,
  className,
  ...props
}: InputProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <FieldFrame
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      className={wrapperClassName}
    >
      {(describedBy) => (
        <input
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={buildFieldControlClassName({
            hasError: Boolean(error),
            controlSize,
            className,
          })}
          {...props}
        />
      )}
    </FieldFrame>
  );
}
