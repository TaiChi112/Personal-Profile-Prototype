"use client";

import type * as React from "react";
import { useId } from "react";
import {
  buildFieldControlClassName,
  type FieldControlSize,
  FieldFrame,
} from "./_FieldFrame";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  controlSize?: FieldControlSize;
  wrapperClassName?: string;
}

/** Accessible multi-line textarea primitive backed by adaptive surface and focus tokens. */
export function Textarea({
  id,
  label,
  hint,
  error,
  controlSize = "md",
  wrapperClassName,
  className,
  ...props
}: TextareaProps) {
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
        <textarea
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
