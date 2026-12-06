import { PRODUCT_NAMES, type Product } from '../../../../../packages/game-engine/modules/whack-an-ide/rules.js';
import { JetBrainsLogo } from '../jetbrains-logo/JetBrainsLogo.js';

export function ProductLogo({ product, size = 64, fluid = false }: { readonly product: Product; readonly size?: number; readonly fluid?: boolean }) {
  return <JetBrainsLogo product={product} size={size} fluid={fluid} />;
}

export function ProductSticker({ product }: { readonly product: Product }) {
  return (
    <div
      role="img"
      aria-label={`Sticker: ${PRODUCT_NAMES[product]}`}
      data-sticker={product}
      style={{
        display: 'grid', justifyItems: 'center', gap: 6, padding: '10px 14px', borderRadius: 14,
        background: '#fdfdfd', border: '2px dashed #9e9e9e', boxShadow: '0 3px 8px rgba(0, 0, 0, 0.35)',
        transform: 'rotate(-4deg)', color: '#1b1b1b',
      }}
    >
      <ProductLogo product={product} size={72} />
      <span style={{ fontFamily: 'system-ui', fontSize: 14, fontWeight: 800 }}>{PRODUCT_NAMES[product]}</span>
    </div>
  );
}
