import type { ReactNode } from 'react';

export interface ModuleContainerProps {
  children?: ReactNode;
}

// TODO: implement
export function ModuleContainer({ children }: ModuleContainerProps) {
  return <div>{children}</div>;
}
