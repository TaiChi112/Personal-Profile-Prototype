"use client";

import type * as React from "react";
import { useId } from "react";
import {
  buildFieldControlClassName,
  type FieldControlSize,
  FieldFrame,
} from "./_FieldFrame";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  options?: ReadonlyArray<SelectOption>;
  controlSize?: FieldControlSize;
  wrapperClassName?: string;
}

/** Accessible native select primitive backed by adaptive surface and focus tokens. */
export function Select({
  id,
  label,
  hint,
  error,
  options,
  controlSize = "md",
  wrapperClassName,
  className,
  children,
  ...props
}: SelectProps) {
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
        <select
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={buildFieldControlClassName({
            hasError: Boolean(error),
            controlSize,
            className,
          })}
          {...props}
        >
          {options
            ? options.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  disabled={opt.disabled}
                >
                  {opt.label}
                </option>
              ))
            : children}
        </select>
      )}
    </FieldFrame>
  );
}
