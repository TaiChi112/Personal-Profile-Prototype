import "bun:test";

declare module "bun:test" {
  interface Matchers<T> {
    toBeInTheDocument(): T;
    toHaveAttribute(attr: string, value?: string | RegExp): T;
    toHaveTextContent(text: string | RegExp): T;
    toHaveClass(...classNames: string[]): T;
    toBeVisible(): T;
    toBeDisabled(): T;
  }
}
