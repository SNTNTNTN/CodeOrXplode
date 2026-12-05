import { isValidElement, type ReactElement, type ReactNode } from 'react';

type ElementProps = Record<string, unknown> & { readonly children?: ReactNode };

export interface FoundElement {
  readonly type: string;
  readonly props: ElementProps;
}

function expand(node: ReactNode, found: FoundElement[]): void {
  if (Array.isArray(node)) {
    node.forEach((child) => expand(child, found));
    return;
  }
  if (!isValidElement(node)) {
    return;
  }
  const element = node as ReactElement<ElementProps>;
  if (typeof element.type === 'function') {
    expand((element.type as (props: ElementProps) => ReactNode)(element.props), found);
    return;
  }
  if (typeof element.type === 'string') {
    found.push({ type: element.type, props: element.props });
  }
  expand(element.props.children, found);
}

export function collectElements(node: ReactNode): readonly FoundElement[] {
  const found: FoundElement[] = [];
  expand(node, found);
  return found;
}

export function findByProp(node: ReactNode, prop: string, value?: unknown): readonly FoundElement[] {
  return collectElements(node).filter((element) => (value === undefined ? element.props[prop] !== undefined : element.props[prop] === value));
}

export function click(element: FoundElement | undefined): void {
  if (!element) {
    throw new Error('Element not found');
  }
  (element.props.onClick as () => void)();
}
