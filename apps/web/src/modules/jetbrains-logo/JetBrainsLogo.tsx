import { PRODUCT_IMAGES, type ProductImageId } from './product-images.js';

export interface JetBrainsLogoProps {
  readonly product: ProductImageId;
  readonly size?: number;
  readonly fluid?: boolean;
}

export function JetBrainsLogo({ product, size = 64, fluid = false }: JetBrainsLogoProps) {
  return (
    <img
      src={PRODUCT_IMAGES[product]}
      alt=""
      aria-hidden="true"
      draggable={false}
      width={fluid ? undefined : size}
      height={fluid ? undefined : size}
      style={{ display: 'block', width: fluid ? '100%' : size, height: fluid ? 'auto' : size, objectFit: 'contain', pointerEvents: 'none', userSelect: 'none' }}
    />
  );
}
